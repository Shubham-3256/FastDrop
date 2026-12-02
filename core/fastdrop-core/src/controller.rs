#![forbid(unsafe_code)]
#![doc = "High-level `FastDrop` Application Controller connecting UI commands, background discovery, pairing, and TCP transfer engines."]

use fastdrop_discovery::{
    DeviceType, DiscoveryBeacon, DiscoverySocket, PeerInfo, PeerRegistry, DEFAULT_DISCOVERY_PORT,
    DEFAULT_PEER_TTL_SECONDS,
};
use fastdrop_observability::MetricsCollector;
pub use fastdrop_protocol::{
    FailureCode, MessageKind, SessionState, WireFrame, PROTOCOL_NAME, PROTOCOL_VERSION,
};
use fastdrop_session::SessionController;
use fastdrop_transfer::{ReceiverSession, SenderSession};
use fastdrop_transport_tcp::{TcpTransportListener, TcpTransportStream};

use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

pub const DEFAULT_TCP_TRANSFER_PORT: u16 = 42426;

#[derive(Debug, Clone)]
pub struct ControllerConfig {
    pub device_id: String,
    pub display_name: String,
    pub device_type: DeviceType,
    pub download_dir: PathBuf,
    pub tcp_port: u16,
    pub udp_port: u16,
    pub chunk_size: u64,
}

impl ControllerConfig {
    #[must_use]
    pub fn new(
        device_id: String,
        display_name: String,
        device_type: DeviceType,
        download_dir: impl AsRef<Path>,
    ) -> Self {
        Self {
            device_id,
            display_name,
            device_type,
            download_dir: download_dir.as_ref().to_path_buf(),
            tcp_port: DEFAULT_TCP_TRANSFER_PORT,
            udp_port: DEFAULT_DISCOVERY_PORT,
            chunk_size: 1024 * 1024, // 1 MB default chunk size
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct TransferProgressSnapshot {
    pub state: SessionState,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
    pub current_file: String,
    pub file_index: u32,
    pub total_files: u32,
    pub speed_mbps: f64,
    pub eta_seconds: u64,
    pub sas_code: Option<String>,
    pub remote_peer_name: Option<String>,
}

impl Default for TransferProgressSnapshot {
    fn default() -> Self {
        Self {
            state: SessionState::Idle,
            bytes_transferred: 0,
            total_bytes: 0,
            current_file: String::new(),
            file_index: 0,
            total_files: 0,
            speed_mbps: 0.0,
            eta_seconds: 0,
            sas_code: None,
            remote_peer_name: None,
        }
    }
}

pub struct FastDropController {
    config: ControllerConfig,
    registry: PeerRegistry,
    metrics: MetricsCollector,
    seed: [u8; 32],
    state: Arc<Mutex<SessionState>>,
    snapshot: Arc<Mutex<TransferProgressSnapshot>>,
    is_paused: Arc<AtomicBool>,
    is_cancelled: Arc<AtomicBool>,
    discovery_running: Arc<AtomicBool>,
    discovery_handles: Mutex<Vec<JoinHandle<()>>>,
    receiver_running: Arc<AtomicBool>,
    receiver_handle: Mutex<Option<JoinHandle<()>>>,
    pending_pair_response: Arc<Mutex<Option<bool>>>,
}

impl FastDropController {
    #[must_use]
    pub fn new(config: ControllerConfig, seed: [u8; 32]) -> Self {
        Self {
            config,
            registry: PeerRegistry::new(),
            metrics: MetricsCollector::new(),
            seed,
            state: Arc::new(Mutex::new(SessionState::Idle)),
            snapshot: Arc::new(Mutex::new(TransferProgressSnapshot::default())),
            is_paused: Arc::new(AtomicBool::new(false)),
            is_cancelled: Arc::new(AtomicBool::new(false)),
            discovery_running: Arc::new(AtomicBool::new(false)),
            discovery_handles: Mutex::new(Vec::new()),
            receiver_running: Arc::new(AtomicBool::new(false)),
            receiver_handle: Mutex::new(None),
            pending_pair_response: Arc::new(Mutex::new(None)),
        }
    }

    #[must_use]
    pub fn config(&self) -> &ControllerConfig {
        &self.config
    }

    #[must_use]
    pub fn metrics(&self) -> &MetricsCollector {
        &self.metrics
    }

    #[must_use]
    pub fn current_state(&self) -> SessionState {
        self.state.lock().map_or(SessionState::Idle, |s| *s)
    }

    #[must_use]
    pub fn progress_snapshot(&self) -> TransferProgressSnapshot {
        self.snapshot
            .lock()
            .map_or_else(|_| TransferProgressSnapshot::default(), |s| s.clone())
    }

    /// List active peers discovered within TTL window.
    #[must_use]
    pub fn active_peers(&self, ttl: Duration) -> Vec<PeerInfo> {
        self.registry.active_peers(ttl)
    }

    // ------------------------------------------------------------------------
    // DISCOVERY LIFECYCLE
    // ------------------------------------------------------------------------

    /// Start active background UDP beacon broadcasting and socket listening.
    pub fn start_discovery(&self) {
        if self.discovery_running.swap(true, Ordering::SeqCst) {
            return; // Already running
        }

        if let Ok(mut s) = self.state.lock() {
            if *s == SessionState::Idle {
                *s = SessionState::Discovering;
            }
        }

        let stop_flag = Arc::clone(&self.discovery_running);
        let registry = self.registry.clone();
        let my_peer_id_listener = self.config.device_id.clone();
        let my_peer_id_broadcaster = self.config.device_id.clone();
        let my_name = self.config.display_name.clone();
        let my_type = self.config.device_type;
        let udp_port = self.config.udp_port;
        let tcp_port = self.config.tcp_port;

        // 1. Background Listener Thread
        let stop_listener = Arc::clone(&stop_flag);
        let listener_handle = thread::spawn(move || {
            let bind_addr = format!("0.0.0.0:{udp_port}");
            if let Ok(socket) = DiscoverySocket::bind(&bind_addr) {
                while stop_listener.load(Ordering::SeqCst) {
                    if let Ok(Some((beacon, _src))) = socket.recv_beacon() {
                        if beacon.peer.peer_id != my_peer_id_listener {
                            registry.register_peer(beacon.peer);
                        }
                    }
                    let _ = registry.prune_expired(Duration::from_secs(DEFAULT_PEER_TTL_SECONDS));
                    thread::sleep(Duration::from_millis(50));
                }
            }
        });

        // 2. Background Broadcaster Thread
        let stop_broadcaster = Arc::clone(&stop_flag);
        let broadcaster_handle = thread::spawn(move || {
            if let Ok(socket) = DiscoverySocket::bind("0.0.0.0:0") {
                let targets: Vec<SocketAddr> = vec![
                    format!("255.255.255.255:{udp_port}").parse().ok(),
                    format!("127.0.0.1:{udp_port}").parse().ok(),
                ]
                .into_iter()
                .flatten()
                .collect();

                let mut nonce = 100_u64;
                while stop_broadcaster.load(Ordering::SeqCst) {
                    let mut peer =
                        PeerInfo::new(my_peer_id_broadcaster.clone(), my_name.clone(), my_type);
                    peer.addresses = vec![format!("127.0.0.1:{tcp_port}")];

                    let beacon = DiscoveryBeacon {
                        protocol_version: String::from(PROTOCOL_VERSION),
                        peer,
                        nonce,
                    };
                    nonce = nonce.wrapping_add(1);

                    for target in &targets {
                        let _ = socket.send_beacon(&beacon, *target);
                    }
                    thread::sleep(Duration::from_millis(1500));
                }
            }
        });

        if let Ok(mut handles) = self.discovery_handles.lock() {
            handles.push(listener_handle);
            handles.push(broadcaster_handle);
        }
    }

    /// Stop background discovery threads.
    pub fn stop_discovery(&self) {
        self.discovery_running.store(false, Ordering::SeqCst);
        if let Ok(mut handles) = self.discovery_handles.lock() {
            handles.clear();
        }
        if let Ok(mut s) = self.state.lock() {
            if *s == SessionState::Discovering {
                *s = SessionState::Idle;
            }
        }
    }

    // ------------------------------------------------------------------------
    // RECEIVER MODE LIFECYCLE
    // ------------------------------------------------------------------------

    /// Start TCP receiver listener on configured port and await incoming sender connection.
    ///
    /// # Errors
    ///
    /// Returns error string if socket cannot be bound.
    #[allow(
        clippy::too_many_lines,
        clippy::cast_possible_truncation,
        clippy::cast_precision_loss
    )]
    pub fn start_receiver(&self) -> Result<(), String> {
        if self.receiver_running.swap(true, Ordering::SeqCst) {
            return Ok(()); // Already running
        }

        self.start_discovery(); // Ensure receiver is discoverable by senders

        let bind_addr = format!("0.0.0.0:{}", self.config.tcp_port);
        let listener = TcpTransportListener::bind(&bind_addr)
            .map_err(|e| format!("Failed to bind TCP listener on {bind_addr}: {e:?}"))?;

        let receiver_stop = Arc::clone(&self.receiver_running);
        let state_arc = Arc::clone(&self.state);
        let snapshot_arc = Arc::clone(&self.snapshot);
        let download_dir = self.config.download_dir.clone();
        let my_seed = self.seed;
        let is_cancelled = Arc::clone(&self.is_cancelled);
        let is_paused = Arc::clone(&self.is_paused);
        let pending_response = Arc::clone(&self.pending_pair_response);

        let handle = thread::spawn(move || {
            while receiver_stop.load(Ordering::SeqCst) {
                if let Ok((mut stream, _remote_addr)) = listener.accept() {
                    // 1. Incoming Pair Request
                    if let Ok(frame) = stream.recv_frame() {
                        if frame.kind == MessageKind::Pair && frame.payload.len() >= 32 {
                            let mut sender_pk = [0_u8; 32];
                            sender_pk.copy_from_slice(&frame.payload[0..32]);

                            let mut session = SessionController::new(
                                String::from("rx-sess"),
                                String::from("sender"),
                                &my_seed,
                                false,
                            );

                            let local_pk = session.initiate_pairing().unwrap_or([0_u8; 32]);
                            let sas_code = session
                                .receive_remote_public_key(sender_pk)
                                .unwrap_or_else(|_| String::from("000000"));

                            if let Ok(mut s) = state_arc.lock() {
                                *s = SessionState::Authenticating;
                            }
                            if let Ok(mut snap) = snapshot_arc.lock() {
                                snap.state = SessionState::Authenticating;
                                snap.sas_code = Some(sas_code.clone());
                                snap.remote_peer_name = Some(String::from("Nearby Sender"));
                            }

                            // Wait for user approval via accept_pair / reject_pair
                            let approved = loop {
                                if !receiver_stop.load(Ordering::SeqCst)
                                    || is_cancelled.load(Ordering::SeqCst)
                                {
                                    break false;
                                }
                                if let Ok(mut guard) = pending_response.lock() {
                                    if let Some(resp) = guard.take() {
                                        break resp;
                                    }
                                }
                                thread::sleep(Duration::from_millis(50));
                            };

                            if !approved {
                                let err_frame = WireFrame::new(
                                    MessageKind::Error,
                                    1,
                                    vec![FailureCode::Rejected as u8],
                                );
                                let _ = stream.send_frame(&err_frame);
                                if let Ok(mut s) = state_arc.lock() {
                                    *s = SessionState::Failed(FailureCode::Rejected);
                                }
                                continue;
                            }

                            // Send response with our public key
                            let pair_resp = WireFrame::new(MessageKind::Pair, 1, local_pk.to_vec());
                            if stream.send_frame(&pair_resp).is_err() {
                                continue;
                            }

                            let _ = session.confirm_sas_match();
                            if let Ok(mut s) = state_arc.lock() {
                                *s = SessionState::Ready;
                            }

                            // 2. File Reception
                            let mut rx_session = ReceiverSession::new(&download_dir);

                            // Receive manifest
                            if let Ok(MessageKind::Manifest) = rx_session.receive_frame(&mut stream)
                            {
                                if let Ok(mut s) = state_arc.lock() {
                                    *s = SessionState::Transferring;
                                }

                                let total_bytes =
                                    rx_session.manifest.as_ref().map_or(0, |m| m.total_bytes);
                                let total_files = rx_session
                                    .manifest
                                    .as_ref()
                                    .map_or(0, |m| u32::try_from(m.files.len()).unwrap_or(0));

                                let start_inst = Instant::now();
                                let mut transferred_bytes = 0_u64;

                                loop {
                                    if is_cancelled.load(Ordering::SeqCst) {
                                        break;
                                    }
                                    while is_paused.load(Ordering::SeqCst) {
                                        thread::sleep(Duration::from_millis(100));
                                    }

                                    match rx_session.receive_frame(&mut stream) {
                                        Ok(MessageKind::Transfer) => {
                                            transferred_bytes = transferred_bytes.saturating_add(
                                                rx_session
                                                    .manifest
                                                    .as_ref()
                                                    .map_or(1024 * 1024, |m| m.chunk_size),
                                            );
                                            let elapsed = start_inst.elapsed().as_secs_f64();
                                            let speed = if elapsed > 0.0 {
                                                (transferred_bytes as f64 / (1024.0 * 1024.0))
                                                    / elapsed
                                            } else {
                                                0.0
                                            };

                                            if let Ok(mut snap) = snapshot_arc.lock() {
                                                snap.state = SessionState::Transferring;
                                                snap.bytes_transferred =
                                                    transferred_bytes.min(total_bytes);
                                                snap.total_bytes = total_bytes;
                                                snap.total_files = total_files;
                                                snap.speed_mbps = speed;
                                            }

                                            // Check if all files completed
                                            let all_done = rx_session.file_bitmaps.iter().all(
                                                fastdrop_storage::ChunkBitmap::is_fully_completed,
                                            );
                                            if all_done {
                                                let _ = stream.send_frame(&WireFrame::new(
                                                    MessageKind::Complete,
                                                    999,
                                                    Vec::new(),
                                                ));
                                                if let Ok(mut s) = state_arc.lock() {
                                                    *s = SessionState::Completed;
                                                }
                                                if let Ok(mut snap) = snapshot_arc.lock() {
                                                    snap.state = SessionState::Completed;
                                                    snap.bytes_transferred = total_bytes;
                                                }
                                                break;
                                            }
                                        }
                                        Ok(_) => {}
                                        Err(_) => break,
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        if let Ok(mut h) = self.receiver_handle.lock() {
            *h = Some(handle);
        }

        Ok(())
    }

    /// Stop receiver listener and cancel pending loops.
    pub fn stop_receiver(&self) {
        self.receiver_running.store(false, Ordering::SeqCst);
        self.stop_discovery();
        if let Ok(mut h) = self.receiver_handle.lock() {
            *h = None;
        }
    }

    /// User approves incoming pairing request.
    pub fn accept_pair(&self) {
        if let Ok(mut p) = self.pending_pair_response.lock() {
            *p = Some(true);
        }
    }

    /// User rejects incoming pairing request.
    pub fn reject_pair(&self) {
        if let Ok(mut p) = self.pending_pair_response.lock() {
            *p = Some(false);
        }
    }

    // ------------------------------------------------------------------------
    // SENDER FILE TRANSFER
    // ------------------------------------------------------------------------

    /// Connect to remote target peer and stream selected files over TCP.
    ///
    /// # Errors
    ///
    /// Returns error string on connection timeout, rejection, or IO failure.
    pub fn send_files<P: AsRef<Path>>(
        &self,
        peer_addr: SocketAddr,
        files: &[(String, P)],
    ) -> Result<(), String> {
        self.is_cancelled.store(false, Ordering::SeqCst);
        self.is_paused.store(false, Ordering::SeqCst);

        if let Ok(mut s) = self.state.lock() {
            *s = SessionState::Pairing;
        }

        let mut stream = TcpTransportStream::connect(peer_addr)
            .map_err(|e| format!("Failed to connect to peer at {peer_addr}: {e:?}"))?;

        // 1. Handshake & Pairing
        let mut session = SessionController::new(
            String::from("tx-sess"),
            peer_addr.to_string(),
            &self.seed,
            true,
        );

        let local_pk = session
            .initiate_pairing()
            .map_err(|e| format!("Initiate pairing failed: {e:?}"))?;

        let pair_req = WireFrame::new(MessageKind::Pair, 1, local_pk.to_vec());
        stream
            .send_frame(&pair_req)
            .map_err(|e| format!("Send pair req failed: {e:?}"))?;

        let resp_frame = stream
            .recv_frame()
            .map_err(|e| format!("Receive pair resp failed: {e:?}"))?;

        if resp_frame.kind == MessageKind::Error {
            if let Ok(mut s) = self.state.lock() {
                *s = SessionState::Failed(FailureCode::Rejected);
            }
            return Err(String::from(
                "Pairing request was rejected by remote device",
            ));
        }

        if resp_frame.kind != MessageKind::Pair || resp_frame.payload.len() < 32 {
            return Err(String::from("Invalid pairing response from remote device"));
        }

        let mut remote_pk = [0_u8; 32];
        remote_pk.copy_from_slice(&resp_frame.payload[0..32]);

        let sas_code = session
            .receive_remote_public_key(remote_pk)
            .map_err(|e| format!("Process remote PK failed: {e:?}"))?;

        session
            .confirm_sas_match()
            .map_err(|e| format!("Confirm SAS failed: {e:?}"))?;

        if let Ok(mut s) = self.state.lock() {
            *s = SessionState::Ready;
        }
        if let Ok(mut snap) = self.snapshot.lock() {
            snap.state = SessionState::Ready;
            snap.sas_code = Some(sas_code);
            snap.remote_peer_name = Some(peer_addr.to_string());
        }

        // 2. Transfer Manifest & Chunks
        let mut sender = SenderSession::new(
            String::from("tx-batch"),
            String::from("root"),
            self.config.chunk_size,
        );

        for (rel_path, disk_path) in files {
            sender
                .add_file_path(rel_path, disk_path)
                .map_err(|e| format!("Failed to stage file {rel_path}: {e:?}"))?;
        }

        sender
            .send_manifest(&mut stream)
            .map_err(|e| format!("Send manifest failed: {e:?}"))?;

        if let Ok(mut s) = self.state.lock() {
            *s = SessionState::Transferring;
        }

        let total_bytes = sender.manifest.total_bytes;
        let total_files = u32::try_from(sender.manifest.files.len()).unwrap_or(0);
        if let Ok(mut snap) = self.snapshot.lock() {
            snap.state = SessionState::Transferring;
            snap.total_bytes = total_bytes;
            snap.total_files = total_files;
        }

        sender
            .send_all_chunks(&mut stream)
            .map_err(|e| format!("Stream chunks failed: {e:?}"))?;

        // Wait for completion ack
        let complete_frame = stream
            .recv_frame()
            .map_err(|e| format!("Recv complete failed: {e:?}"))?;
        if complete_frame.kind == MessageKind::Complete {
            if let Ok(mut s) = self.state.lock() {
                *s = SessionState::Completed;
            }
            if let Ok(mut snap) = self.snapshot.lock() {
                snap.state = SessionState::Completed;
                snap.bytes_transferred = total_bytes;
            }
        }

        Ok(())
    }

    // ------------------------------------------------------------------------
    // CONTROLS
    // ------------------------------------------------------------------------

    pub fn pause_transfer(&self) {
        self.is_paused.store(true, Ordering::SeqCst);
        if let Ok(mut s) = self.state.lock() {
            if *s == SessionState::Transferring {
                *s = SessionState::Paused;
            }
        }
    }

    pub fn resume_transfer(&self) {
        self.is_paused.store(false, Ordering::SeqCst);
        if let Ok(mut s) = self.state.lock() {
            if *s == SessionState::Paused {
                *s = SessionState::Transferring;
            }
        }
    }

    pub fn cancel_transfer(&self) {
        self.is_cancelled.store(true, Ordering::SeqCst);
        if let Ok(mut s) = self.state.lock() {
            *s = SessionState::Failed(FailureCode::Cancelled);
        }
    }
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    use super::{ControllerConfig, DeviceType, FastDropController, SessionState};
    use std::fs;
    use std::thread;
    use std::time::Duration;

    #[test]
    fn controller_discovery_lifecycle() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_ctrl_disc");
        let _ = fs::remove_dir_all(&temp_dir);

        let config = ControllerConfig::new(
            String::from("ctrl-node-1"),
            String::from("Host Alpha"),
            DeviceType::Desktop,
            &temp_dir,
        );
        let ctrl = FastDropController::new(config, [33_u8; 32]);

        assert_eq!(SessionState::Idle, ctrl.current_state());
        ctrl.start_discovery();
        assert_eq!(SessionState::Discovering, ctrl.current_state());

        let peers = ctrl.active_peers(Duration::from_secs(5));
        assert!(peers.is_empty());

        ctrl.stop_discovery();
        assert_eq!(SessionState::Idle, ctrl.current_state());

        let _ = fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn controller_end_to_end_tcp_network_transfer() {
        let temp_dir = std::env::temp_dir().join("fastdrop_test_ctrl_tcp");
        let _ = fs::remove_dir_all(&temp_dir);
        let rx_dir = temp_dir.join("receiver_downloads");
        let tx_dir = temp_dir.join("sender_files");
        fs::create_dir_all(&rx_dir).expect("create rx dir");
        fs::create_dir_all(&tx_dir).expect("create tx dir");

        // 1. Create real test file on disk for sender
        let src_file = tx_dir.join("photo.jpg");
        let test_bytes = vec![0x99_u8; 50_000]; // 50 KB file
        fs::write(&src_file, &test_bytes).expect("write src file");

        // 2. Setup Receiver Controller on TCP port 42490
        let mut rx_config = ControllerConfig::new(
            String::from("rx-device"),
            String::from("Bob Receiver"),
            DeviceType::Android,
            &rx_dir,
        );
        rx_config.tcp_port = 42490;
        let rx_ctrl = std::sync::Arc::new(FastDropController::new(rx_config, [44_u8; 32]));

        rx_ctrl.start_receiver().expect("start receiver");

        // Background thread to simulate user tapping Accept on pairing modal
        let rx_ctrl_clone = std::sync::Arc::clone(&rx_ctrl);
        let approver_thread = thread::spawn(move || {
            for _ in 0..100 {
                if rx_ctrl_clone.current_state() == SessionState::Authenticating {
                    rx_ctrl_clone.accept_pair();
                    break;
                }
                thread::sleep(Duration::from_millis(20));
            }
        });

        // 3. Setup Sender Controller
        let tx_config = ControllerConfig::new(
            String::from("tx-device"),
            String::from("Alice Sender"),
            DeviceType::Desktop,
            &tx_dir,
        );
        let tx_ctrl = FastDropController::new(tx_config, [55_u8; 32]);

        let target_addr = "127.0.0.1:42490".parse().expect("target addr");
        let file_batch = vec![(String::from("gallery/photo.jpg"), src_file)];

        // Sender executes full end-to-end TCP transfer
        tx_ctrl
            .send_files(target_addr, &file_batch)
            .expect("send files over TCP");

        approver_thread.join().expect("approver join");

        // Give receiver thread a moment to finalize file
        thread::sleep(Duration::from_millis(100));

        // 4. Verify Receiver State & Received File on Disk
        let target_file = rx_dir.join("gallery/photo.jpg");
        assert!(
            target_file.exists(),
            "Target file must exist at destination"
        );

        let received_bytes = fs::read(&target_file).expect("read received file");
        assert_eq!(test_bytes, received_bytes);

        rx_ctrl.stop_receiver();
        let _ = fs::remove_dir_all(&temp_dir);
    }
}
