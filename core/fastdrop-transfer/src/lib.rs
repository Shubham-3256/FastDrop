#![forbid(unsafe_code)]
#![doc = "`FastDrop` 2.0 unified HTTPS-over-TCP transfer server (Axum + Rustls) and streaming client (Reqwest + Rustls)."]

pub mod gateway;
pub use fastdrop_transport_quic::QuicTransportCapabilities;
pub use gateway::{BrowserGatewayServer, BrowserGatewayStatus, GatewaySharedFile};

use axum::body::Body;
use axum::extract::{ConnectInfo, DefaultBodyLimit, Path as AxumPath, Request, State};
use axum::http::{HeaderMap, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use bytes::Bytes;
use fastdrop_crypto::{
    build_pinned_client_tls_config, build_probe_client_tls_config, derive_sas_code,
    generate_secure_token, DeviceTlsIdentity, RateLimiter, SessionTokenManager,
};
use fastdrop_protocol::{
    ApiErrorBody, DeviceInfoDto, DeviceType, DiscoveryCapabilities, DuplicatePolicy, FailureCode,
    FileProgressDto, FileStatusKind, FileUploadAck, PairRequest, PairResponse,
    ResumeFileCheckpoint, ResumeRequest, ResumeResponse, TransferOfferRequest,
    TransferOfferResponse, TransferState, TransferStatusResponse, MAX_JSON_BODY_BYTES,
    PROTOCOL_VERSION,
};
use fastdrop_storage::{
    available_space_bytes, compute_file_sha256_async, ensure_no_symlink_escape, format_part_path,
    resolve_destination_path, sanitize_relative_path,
};
use futures_util::StreamExt;
use hyper_util::rt::{TokioExecutor, TokioIo};
use hyper_util::server::conn::auto::Builder as HyperAutoBuilder;
use hyper_util::service::TowerToHyperService;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncSeekExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::{broadcast, RwLock, Semaphore};
use tokio::task::JoinHandle;
use tokio_rustls::TlsAcceptor;
use tokio_util::io::ReaderStream;

pub const DEFAULT_STREAM_CHUNK_BYTES: usize = 256 * 1024;
const MAX_CONCURRENT_UPLOADS: usize = 8;

#[derive(Debug, Clone)]
pub enum TransferEvent {
    StateChanged {
        transfer_id: String,
        is_sender: bool,
        state: TransferState,
        peer_name: String,
        sas_code: Option<String>,
        error: Option<String>,
    },
    IncomingOffer {
        transfer_id: String,
        sender_device_id: String,
        sender_alias: String,
        sender_platform: DeviceType,
        sender_fingerprint: String,
        total_bytes: u64,
        file_count: usize,
        files: Vec<FileProgressDto>,
    },
    Progress {
        transfer_id: String,
        is_sender: bool,
        current_file: String,
        file_index: usize,
        total_files: usize,
        bytes_transferred: u64,
        total_bytes: u64,
        speed_bytes_per_sec: f64,
        eta_seconds: u64,
    },
    FileCompleted {
        transfer_id: String,
        is_sender: bool,
        file_id: String,
        relative_path: String,
        size_bytes: u64,
        sha256: String,
        saved_path: Option<String>,
    },
}

#[derive(Debug, Clone)]
pub struct ReceiverConfig {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub port: u16,
    pub download_dir: PathBuf,
    pub requires_approval: bool,
    pub duplicate_policy: DuplicatePolicy,
}

#[derive(Debug)]
struct IncomingTransferRecord {
    offer: TransferOfferRequest,
    state: TransferState,
    error_message: Option<String>,
    files: Vec<FileProgressDto>,
    part_paths: HashMap<String, PathBuf>,
    final_paths: HashMap<String, PathBuf>,
    bytes_received_per_file: HashMap<String, u64>,
    #[allow(dead_code)]
    created_at: Instant,
}

struct ServerSharedState {
    config: RwLock<ReceiverConfig>,
    identity: Arc<DeviceTlsIdentity>,
    trusted_fingerprints: RwLock<HashMap<String, String>>,
    token_manager: SessionTokenManager,
    rate_limiter: RateLimiter,
    transfers: RwLock<HashMap<String, IncomingTransferRecord>>,
    upload_semaphore: Semaphore,
    events_tx: broadcast::Sender<TransferEvent>,
}

pub struct TransferServer {
    shared: Arc<ServerSharedState>,
    accept_task: Mutex<Option<JoinHandle<()>>>,
    bound_addr: Mutex<Option<SocketAddr>>,
    last_error: Mutex<Option<String>>,
}

impl TransferServer {
    #[must_use]
    pub fn new(
        config: ReceiverConfig,
        identity: Arc<DeviceTlsIdentity>,
        events_tx: broadcast::Sender<TransferEvent>,
    ) -> Self {
        Self {
            shared: Arc::new(ServerSharedState {
                config: RwLock::new(config),
                identity,
                trusted_fingerprints: RwLock::new(HashMap::new()),
                token_manager: SessionTokenManager::new(),
                rate_limiter: RateLimiter::new(30, Duration::from_secs(60)),
                transfers: RwLock::new(HashMap::new()),
                upload_semaphore: Semaphore::new(MAX_CONCURRENT_UPLOADS),
                events_tx,
            }),
            accept_task: Mutex::new(None),
            bound_addr: Mutex::new(None),
            last_error: Mutex::new(None),
        }
    }

    pub async fn update_config(
        &self,
        alias: Option<String>,
        download_dir: Option<PathBuf>,
        requires_approval: Option<bool>,
        duplicate_policy: Option<DuplicatePolicy>,
    ) {
        let mut cfg = self.shared.config.write().await;
        if let Some(a) = alias {
            cfg.alias = a;
        }
        if let Some(d) = download_dir {
            cfg.download_dir = d;
        }
        if let Some(r) = requires_approval {
            cfg.requires_approval = r;
        }
        if let Some(dp) = duplicate_policy {
            cfg.duplicate_policy = dp;
        }
    }

    pub async fn set_trusted_peers(&self, trusted: HashMap<String, String>) {
        let mut guard = self.shared.trusted_fingerprints.write().await;
        *guard = trusted;
    }

    /// Start the HTTPS-over-TCP Axum server on `0.0.0.0:<port>`.
    ///
    /// # Errors
    ///
    /// Returns an error string if TLS config or TCP socket binding fails.
    pub async fn start(&self) -> Result<SocketAddr, String> {
        if let Ok(Some(addr)) = self.bound_addr.lock().map(|g| *g) {
            return Ok(addr);
        }

        let port = self.shared.config.read().await.port;
        let bind_addr = format!("0.0.0.0:{port}");

        let tls_cfg = self
            .shared
            .identity
            .build_server_tls_config()
            .map_err(|e| format!("TLS config error: {e:?}"))?;
        let acceptor = TlsAcceptor::from(tls_cfg);

        let listener = TcpListener::bind(&bind_addr).await.map_err(|e| {
            let msg = format!("Failed to bind HTTPS transfer server on {bind_addr}: {e}");
            if let Ok(mut g) = self.last_error.lock() {
                *g = Some(msg.clone());
            }
            msg
        })?;

        let local_addr = listener
            .local_addr()
            .map_err(|e| format!("Failed to query bound addr: {e}"))?;
        if let Ok(mut g) = self.bound_addr.lock() {
            *g = Some(local_addr);
        }
        if let Ok(mut g) = self.last_error.lock() {
            *g = None;
        }

        let app = build_router(Arc::clone(&self.shared));

        let handle = tokio::spawn(async move {
            loop {
                let Ok((tcp_stream, remote_addr)) = listener.accept().await else {
                    break;
                };
                let _ = tcp_stream.set_nodelay(true);
                let acceptor = acceptor.clone();
                let router = app.clone();

                tokio::spawn(async move {
                    let Ok(tls_stream) = acceptor.accept(tcp_stream).await else {
                        return;
                    };
                    let io = TokioIo::new(tls_stream);
                    let hyper_service = TowerToHyperService::new(tower::service_fn(
                        move |mut req: hyper::Request<hyper::body::Incoming>| {
                            req.extensions_mut().insert(ConnectInfo(remote_addr));
                            let mut r = router.clone();
                            async move {
                                use tower::Service;
                                r.call(req).await
                            }
                        },
                    ));
                    let _ = HyperAutoBuilder::new(TokioExecutor::new())
                        .serve_connection(io, hyper_service)
                        .await;
                });
            }
        });

        if let Ok(mut g) = self.accept_task.lock() {
            *g = Some(handle);
        }
        Ok(local_addr)
    }

    pub fn stop(&self) {
        if let Ok(mut g) = self.accept_task.lock() {
            if let Some(h) = g.take() {
                h.abort();
            }
        }
        if let Ok(mut g) = self.bound_addr.lock() {
            *g = None;
        }
    }

    #[must_use]
    pub fn bound_addr(&self) -> Option<SocketAddr> {
        self.bound_addr.lock().ok().and_then(|g| *g)
    }

    #[must_use]
    pub fn last_error(&self) -> Option<String> {
        self.last_error.lock().ok().and_then(|g| g.clone())
    }

    /// Approve a pending incoming transfer offer.
    ///
    /// # Errors
    ///
    /// Returns error string if transfer is missing or not awaiting acceptance.
    pub async fn accept_offer(&self, transfer_id: &str) -> Result<(), String> {
        let mut transfers = self.shared.transfers.write().await;
        let rec = transfers
            .get_mut(transfer_id)
            .ok_or_else(|| format!("Transfer {transfer_id} not found"))?;
        if !rec.state.can_transition_to(TransferState::Transferring) {
            return Err(format!("Cannot accept transfer in state {:?}", rec.state));
        }
        rec.state = TransferState::Transferring;
        let _ = self.shared.events_tx.send(TransferEvent::StateChanged {
            transfer_id: transfer_id.to_string(),
            is_sender: false,
            state: TransferState::Transferring,
            peer_name: rec.offer.sender_alias.clone(),
            sas_code: None,
            error: None,
        });
        Ok(())
    }

    /// Reject a pending incoming transfer offer.
    ///
    /// # Errors
    ///
    /// Returns error string if transfer is not found.
    pub async fn reject_offer(&self, transfer_id: &str) -> Result<(), String> {
        let mut transfers = self.shared.transfers.write().await;
        let rec = transfers
            .get_mut(transfer_id)
            .ok_or_else(|| format!("Transfer {transfer_id} not found"))?;
        rec.state = TransferState::Rejected;
        rec.error_message = Some(String::from("Receiver declined transfer"));
        let _ = self.shared.events_tx.send(TransferEvent::StateChanged {
            transfer_id: transfer_id.to_string(),
            is_sender: false,
            state: TransferState::Rejected,
            peer_name: rec.offer.sender_alias.clone(),
            sas_code: None,
            error: rec.error_message.clone(),
        });
        Ok(())
    }

    /// Cancel an active incoming transfer and remove temporary `.part` files.
    pub async fn cancel_incoming(&self, transfer_id: &str) {
        let mut transfers = self.shared.transfers.write().await;
        if let Some(rec) = transfers.get_mut(transfer_id) {
            rec.state = TransferState::Cancelled;
            rec.error_message = Some(String::from("Cancelled"));
            for part_path in rec.part_paths.values() {
                let _ = tokio::fs::remove_file(part_path).await;
            }
            let _ = self.shared.events_tx.send(TransferEvent::StateChanged {
                transfer_id: transfer_id.to_string(),
                is_sender: false,
                state: TransferState::Cancelled,
                peer_name: rec.offer.sender_alias.clone(),
                sas_code: None,
                error: rec.error_message.clone(),
            });
        }
    }
}

fn build_router(shared: Arc<ServerSharedState>) -> Router {
    let public_routes = Router::new()
        .route("/v1/device/info", get(handle_device_info))
        .route("/v1/pair", post(handle_pair))
        .layer(DefaultBodyLimit::max(MAX_JSON_BODY_BYTES));

    let auth_json_routes = Router::new()
        .route("/v1/transfer/offer", post(handle_transfer_offer))
        .route("/v1/transfer/{id}/status", get(handle_transfer_status))
        .route("/v1/transfer/{id}/cancel", post(handle_transfer_cancel))
        .route("/v1/transfer/{id}/resume", post(handle_transfer_resume))
        .layer(DefaultBodyLimit::max(MAX_JSON_BODY_BYTES))
        .route_layer(middleware::from_fn_with_state(
            Arc::clone(&shared),
            require_bearer_middleware,
        ));

    let upload_route = Router::new()
        .route("/v1/transfer/{id}/file/{file_id}", put(handle_file_upload))
        .layer(DefaultBodyLimit::disable())
        .route_layer(middleware::from_fn_with_state(
            Arc::clone(&shared),
            require_bearer_middleware,
        ));

    public_routes
        .merge(auth_json_routes)
        .merge(upload_route)
        .with_state(shared)
}

async fn require_bearer_middleware(
    State(state): State<Arc<ServerSharedState>>,
    req: Request,
    next: Next,
) -> Response {
    let Some(token) = extract_bearer(req.headers()) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Missing bearer session token",
        );
    };
    if state.token_manager.verify(token).is_none() {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Invalid or expired session token",
        );
    }
    next.run(req).await
}

fn api_error(status: StatusCode, code: FailureCode, message: impl Into<String>) -> Response {
    (
        status,
        Json(ApiErrorBody {
            code,
            message: message.into(),
        }),
    )
        .into_response()
}

fn extract_bearer(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
}

async fn handle_device_info(State(state): State<Arc<ServerSharedState>>) -> Json<DeviceInfoDto> {
    let cfg = state.config.read().await;
    Json(DeviceInfoDto {
        device_id: cfg.device_id.clone(),
        alias: cfg.alias.clone(),
        platform: cfg.platform,
        protocol_version: String::from(PROTOCOL_VERSION),
        fingerprint: state.identity.fingerprint.clone(),
        port: cfg.port,
        requires_approval: cfg.requires_approval,
        capabilities: DiscoveryCapabilities::default(),
    })
}

async fn handle_pair(
    State(state): State<Arc<ServerSharedState>>,
    ConnectInfo(remote_addr): ConnectInfo<SocketAddr>,
    Json(req): Json<PairRequest>,
) -> Response {
    if !state
        .rate_limiter
        .check_and_record(&remote_addr.ip().to_string())
    {
        return api_error(
            StatusCode::TOO_MANY_REQUESTS,
            FailureCode::RateLimited,
            "Too many pairing attempts",
        );
    }

    if req.sender_device_id.trim().is_empty() || !req.sender_fingerprint.starts_with("sha256:") {
        return api_error(
            StatusCode::BAD_REQUEST,
            FailureCode::InvalidRequest,
            "Invalid sender identity or fingerprint",
        );
    }

    let (token, expires_at_epoch_ms) = state.token_manager.issue(
        req.sender_device_id.clone(),
        req.sender_fingerprint.clone(),
        Duration::from_secs(900),
    );
    let sas_code = derive_sas_code(
        &state.identity.fingerprint,
        &req.sender_fingerprint,
        &req.nonce,
    );
    let cfg = state.config.read().await;

    (
        StatusCode::OK,
        Json(PairResponse {
            paired: true,
            session_token: token,
            expires_at_epoch_ms,
            sas_code,
            receiver_device_id: cfg.device_id.clone(),
            receiver_alias: cfg.alias.clone(),
            receiver_fingerprint: state.identity.fingerprint.clone(),
        }),
    )
        .into_response()
}

#[allow(clippy::too_many_lines)]
async fn handle_transfer_offer(
    State(state): State<Arc<ServerSharedState>>,
    headers: HeaderMap,
    Json(offer): Json<TransferOfferRequest>,
) -> Response {
    let Some(token) = extract_bearer(&headers) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Missing bearer session token",
        );
    };
    let Some(session_rec) = state.token_manager.verify(token) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Invalid or expired session token",
        );
    };
    if session_rec.peer_device_id != offer.sender_device_id
        || session_rec.peer_fingerprint != offer.sender_fingerprint
    {
        return api_error(
            StatusCode::FORBIDDEN,
            FailureCode::AuthFailed,
            "Token identity mismatch",
        );
    }
    if let Err(e) = offer.validate() {
        return api_error(
            StatusCode::BAD_REQUEST,
            FailureCode::InvalidRequest,
            format!("Invalid transfer offer: {e:?}"),
        );
    }

    let cfg = state.config.read().await.clone();

    // Verify storage availability
    match available_space_bytes(&cfg.download_dir) {
        Ok(avail) if avail < offer.total_bytes => {
            return api_error(
                StatusCode::INSUFFICIENT_STORAGE,
                FailureCode::InsufficientStorage,
                format!(
                    "Insufficient storage: need {} bytes, available {} bytes",
                    offer.total_bytes, avail
                ),
            );
        }
        Err(e) => {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Storage inspection failed: {e:?}"),
            );
        }
        _ => {}
    }

    let mut accepted_files = Vec::new();
    let mut skipped_files = Vec::new();
    let mut file_dtos = Vec::new();
    let mut part_paths = HashMap::new();
    let mut final_paths = HashMap::new();
    let mut bytes_received_per_file = HashMap::new();

    for f in &offer.files {
        let safe_rel = match sanitize_relative_path(&f.relative_path) {
            Ok(p) => p,
            Err(e) => {
                return api_error(
                    StatusCode::BAD_REQUEST,
                    FailureCode::PathSafetyViolation,
                    format!("Unsafe relative path '{}': {e:?}", f.relative_path),
                );
            }
        };

        let resolved =
            match resolve_destination_path(&cfg.download_dir, &safe_rel, cfg.duplicate_policy) {
                Ok(Some(path)) => Some(path),
                Ok(None) => None,
                Err(e) => {
                    return api_error(
                        StatusCode::BAD_REQUEST,
                        FailureCode::PathSafetyViolation,
                        format!("Path validation failed: {e:?}"),
                    );
                }
            };

        if let Some(target_path) = resolved {
            let part_path = format_part_path(&target_path);
            part_paths.insert(f.file_id.clone(), part_path);
            final_paths.insert(f.file_id.clone(), target_path);
            bytes_received_per_file.insert(f.file_id.clone(), 0);
            accepted_files.push(f.file_id.clone());
            file_dtos.push(FileProgressDto {
                file_id: f.file_id.clone(),
                relative_path: safe_rel.display_path(),
                size_bytes: f.size_bytes,
                bytes_transferred: 0,
                status: FileStatusKind::Pending,
                sha256: f.sha256.clone(),
                saved_path: None,
            });
        } else {
            skipped_files.push(f.file_id.clone());
            file_dtos.push(FileProgressDto {
                file_id: f.file_id.clone(),
                relative_path: safe_rel.display_path(),
                size_bytes: f.size_bytes,
                bytes_transferred: f.size_bytes,
                status: FileStatusKind::Skipped,
                sha256: f.sha256.clone(),
                saved_path: None,
            });
        }
    }

    let is_trusted = state
        .trusted_fingerprints
        .read()
        .await
        .get(&offer.sender_device_id)
        .is_some_and(|fp| fp == &offer.sender_fingerprint);

    let initial_state = if !cfg.requires_approval || is_trusted {
        TransferState::Transferring
    } else {
        TransferState::AwaitingAcceptance
    };

    state.token_manager.bind_transfer(token, &offer.transfer_id);

    let transfer_id = offer.transfer_id.clone();
    let offer_files_len = offer.files.len();
    let total_bytes = offer.total_bytes;
    let sender_device_id = offer.sender_device_id.clone();
    let sender_alias = offer.sender_alias.clone();
    let sender_platform = offer.sender_platform;
    let sender_fingerprint = offer.sender_fingerprint.clone();

    let rec = IncomingTransferRecord {
        offer,
        state: initial_state,
        error_message: None,
        files: file_dtos.clone(),
        part_paths,
        final_paths,
        bytes_received_per_file,
        created_at: Instant::now(),
    };

    state
        .transfers
        .write()
        .await
        .insert(transfer_id.clone(), rec);

    if initial_state == TransferState::AwaitingAcceptance {
        let _ = state.events_tx.send(TransferEvent::IncomingOffer {
            transfer_id: transfer_id.clone(),
            sender_device_id,
            sender_alias,
            sender_platform,
            sender_fingerprint,
            total_bytes,
            file_count: offer_files_len,
            files: file_dtos,
        });
    } else {
        let _ = state.events_tx.send(TransferEvent::StateChanged {
            transfer_id: transfer_id.clone(),
            is_sender: false,
            state: TransferState::Transferring,
            peer_name: sender_alias,
            sas_code: None,
            error: None,
        });
    }

    (
        StatusCode::OK,
        Json(TransferOfferResponse {
            transfer_id,
            state: initial_state,
            accepted_files,
            skipped_files,
        }),
    )
        .into_response()
}

async fn handle_transfer_status(
    State(state): State<Arc<ServerSharedState>>,
    AxumPath(transfer_id): AxumPath<String>,
    headers: HeaderMap,
) -> Response {
    let Some(token) = extract_bearer(&headers) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Missing bearer token",
        );
    };
    let Some(sess) = state.token_manager.verify(token) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Expired or invalid bearer token",
        );
    };
    if sess.transfer_id.as_deref() != Some(&transfer_id) {
        return api_error(
            StatusCode::FORBIDDEN,
            FailureCode::Unauthorized,
            "Token not bound to this transfer",
        );
    }

    let transfers = state.transfers.read().await;
    let Some(rec) = transfers.get(&transfer_id) else {
        return api_error(
            StatusCode::NOT_FOUND,
            FailureCode::InvalidRequest,
            "Transfer not found",
        );
    };

    let bytes_transferred: u64 = rec.bytes_received_per_file.values().sum();
    (
        StatusCode::OK,
        Json(TransferStatusResponse {
            transfer_id,
            state: rec.state,
            bytes_transferred,
            total_bytes: rec.offer.total_bytes,
            error_message: rec.error_message.clone(),
            files: rec.files.clone(),
        }),
    )
        .into_response()
}

async fn handle_transfer_cancel(
    State(state): State<Arc<ServerSharedState>>,
    AxumPath(transfer_id): AxumPath<String>,
    headers: HeaderMap,
) -> Response {
    let Some(token) = extract_bearer(&headers) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Missing bearer token",
        );
    };
    let Some(sess) = state.token_manager.verify(token) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Expired or invalid bearer token",
        );
    };
    if sess.transfer_id.as_deref() != Some(&transfer_id) {
        return api_error(
            StatusCode::FORBIDDEN,
            FailureCode::Unauthorized,
            "Token not bound to this transfer",
        );
    }

    let mut transfers = state.transfers.write().await;
    if let Some(rec) = transfers.get_mut(&transfer_id) {
        rec.state = TransferState::Cancelled;
        rec.error_message = Some(String::from("Cancelled by sender"));
        for part_path in rec.part_paths.values() {
            let _ = tokio::fs::remove_file(part_path).await;
        }
        let _ = state.events_tx.send(TransferEvent::StateChanged {
            transfer_id: transfer_id.clone(),
            is_sender: false,
            state: TransferState::Cancelled,
            peer_name: rec.offer.sender_alias.clone(),
            sas_code: None,
            error: rec.error_message.clone(),
        });
        return StatusCode::OK.into_response();
    }

    api_error(
        StatusCode::NOT_FOUND,
        FailureCode::InvalidRequest,
        "Transfer not found",
    )
}

async fn handle_transfer_resume(
    State(state): State<Arc<ServerSharedState>>,
    AxumPath(transfer_id): AxumPath<String>,
    headers: HeaderMap,
    Json(req): Json<ResumeRequest>,
) -> Response {
    let Some(token) = extract_bearer(&headers) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Missing bearer token",
        );
    };
    let Some(sess) = state.token_manager.verify(token) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Invalid or expired bearer token",
        );
    };
    if sess.transfer_id.as_deref() != Some(&transfer_id) {
        return api_error(
            StatusCode::FORBIDDEN,
            FailureCode::Unauthorized,
            "Token not bound to this transfer",
        );
    }

    let mut transfers = state.transfers.write().await;
    let Some(rec) = transfers.get_mut(&transfer_id) else {
        return api_error(
            StatusCode::NOT_FOUND,
            FailureCode::InvalidRequest,
            "Transfer not found",
        );
    };

    if rec.state == TransferState::Cancelled || rec.state == TransferState::Rejected {
        return api_error(
            StatusCode::CONFLICT,
            FailureCode::Cancelled,
            "Cannot resume cancelled or rejected transfer",
        );
    }
    rec.state = TransferState::Transferring;

    let mut checkpoints = Vec::new();
    for f_req in req.files {
        let Some(offer_file) = rec.offer.files.iter().find(|f| f.file_id == f_req.file_id) else {
            continue;
        };
        if offer_file.size_bytes != f_req.size_bytes || offer_file.sha256 != f_req.sha256 {
            continue;
        }
        let completed = rec
            .files
            .iter()
            .find(|f| f.file_id == f_req.file_id)
            .is_some_and(|f| f.status == FileStatusKind::Completed);
        if completed {
            checkpoints.push(ResumeFileCheckpoint {
                file_id: f_req.file_id,
                verified_offset: offer_file.size_bytes,
                completed: true,
            });
            continue;
        }
        let part_len = match rec.part_paths.get(&f_req.file_id) {
            Some(part) => tokio::fs::metadata(part)
                .await
                .map_or(0, |m| m.len().min(offer_file.size_bytes)),
            None => 0,
        };
        checkpoints.push(ResumeFileCheckpoint {
            file_id: f_req.file_id,
            verified_offset: part_len,
            completed: false,
        });
    }

    (
        StatusCode::OK,
        Json(ResumeResponse {
            transfer_id,
            state: rec.state,
            checkpoints,
        }),
    )
        .into_response()
}

#[allow(clippy::too_many_lines)]
async fn handle_file_upload(
    State(state): State<Arc<ServerSharedState>>,
    AxumPath((transfer_id, file_id)): AxumPath<(String, String)>,
    headers: HeaderMap,
    body: Body,
) -> Response {
    let Ok(_permit) = state.upload_semaphore.acquire().await else {
        return api_error(
            StatusCode::SERVICE_UNAVAILABLE,
            FailureCode::ResourceLimit,
            "Upload concurrency limit reached",
        );
    };

    let Some(token) = extract_bearer(&headers) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Missing bearer token",
        );
    };
    let Some(sess) = state.token_manager.verify(token) else {
        return api_error(
            StatusCode::UNAUTHORIZED,
            FailureCode::Unauthorized,
            "Invalid or expired bearer token",
        );
    };
    if sess.transfer_id.as_deref() != Some(&transfer_id) {
        return api_error(
            StatusCode::FORBIDDEN,
            FailureCode::Unauthorized,
            "Token not bound to this transfer",
        );
    }

    let offset: u64 = headers
        .get("x-offset")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);

    let (
        expected_size,
        expected_hash,
        relative_path,
        part_path,
        final_path,
        total_files,
        file_index,
        total_offer_bytes,
        prior_bytes,
    ) = {
        let mut transfers = state.transfers.write().await;
        let Some(rec) = transfers.get_mut(&transfer_id) else {
            return api_error(
                StatusCode::NOT_FOUND,
                FailureCode::InvalidRequest,
                "Transfer not found",
            );
        };
        if rec.state != TransferState::Transferring && rec.state != TransferState::Paused {
            return api_error(
                StatusCode::CONFLICT,
                FailureCode::Rejected,
                format!("Transfer not active (state={:?})", rec.state),
            );
        }
        rec.state = TransferState::Transferring;

        let Some(idx) = rec.offer.files.iter().position(|f| f.file_id == file_id) else {
            return api_error(
                StatusCode::NOT_FOUND,
                FailureCode::InvalidRequest,
                "File ID not in transfer offer",
            );
        };
        let offer_file = rec.offer.files[idx].clone();
        let Some(part) = rec.part_paths.get(&file_id).cloned() else {
            return api_error(
                StatusCode::CONFLICT,
                FailureCode::InvalidRequest,
                "File skipped by policy",
            );
        };
        let Some(fin) = rec.final_paths.get(&file_id).cloned() else {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                "Missing destination path",
            );
        };
        if let Some(f_dto) = rec.files.get_mut(idx) {
            f_dto.status = FileStatusKind::Transferring;
        }
        let prior: u64 = rec
            .bytes_received_per_file
            .iter()
            .filter(|(k, _)| *k != &file_id)
            .map(|(_, v)| *v)
            .sum();

        (
            offer_file.size_bytes,
            offer_file.sha256,
            offer_file.relative_path,
            part,
            fin,
            rec.offer.files.len(),
            idx,
            rec.offer.total_bytes,
            prior,
        )
    };

    if offset > expected_size {
        return api_error(
            StatusCode::BAD_REQUEST,
            FailureCode::InvalidRequest,
            "Resume offset exceeds file size",
        );
    }

    if let Some(parent) = part_path.parent() {
        if let Err(e) = tokio::fs::create_dir_all(parent).await {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Failed creating destination directories: {e}"),
            );
        }
    }

    let mut file = match tokio::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(offset == 0)
        .open(&part_path)
        .await
    {
        Ok(f) => f,
        Err(e) => {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Failed opening part file: {e}"),
            );
        }
    };

    if offset > 0 {
        let existing_len = file.metadata().await.map_or(0, |m| m.len());
        if existing_len < offset {
            return api_error(
                StatusCode::CONFLICT,
                FailureCode::InvalidRequest,
                format!("Partial file length {existing_len} < requested offset {offset}"),
            );
        }
        if let Err(e) = file.set_len(offset).await {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Failed truncating part file to offset: {e}"),
            );
        }
        if let Err(e) = file.seek(std::io::SeekFrom::Start(offset)).await {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Failed seeking part file: {e}"),
            );
        }
    }

    let mut written = offset;
    let mut stream_hasher = (offset == 0).then(Sha256::new);
    let start_inst = Instant::now();
    let mut last_emit = Instant::now();
    let mut stream = body.into_data_stream();

    while let Some(chunk_res) = stream.next().await {
        // Abort if cancelled mid-stream
        if state
            .transfers
            .read()
            .await
            .get(&transfer_id)
            .is_some_and(|r| r.state == TransferState::Cancelled)
        {
            drop(file);
            let _ = tokio::fs::remove_file(&part_path).await;
            return api_error(
                StatusCode::CONFLICT,
                FailureCode::Cancelled,
                "Transfer cancelled",
            );
        }

        let chunk: Bytes = match chunk_res {
            Ok(b) => b,
            Err(e) => {
                return api_error(
                    StatusCode::BAD_REQUEST,
                    FailureCode::NetworkError,
                    format!("Stream read error: {e}"),
                );
            }
        };

        let next_total = written.saturating_add(chunk.len() as u64);
        if next_total > expected_size {
            return api_error(
                StatusCode::PAYLOAD_TOO_LARGE,
                FailureCode::ProtocolError,
                "Received more bytes than declared in manifest",
            );
        }

        if let Err(e) = file.write_all(&chunk).await {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Disk write failed: {e}"),
            );
        }
        if let Some(hasher) = stream_hasher.as_mut() {
            hasher.update(&chunk);
        }
        written = next_total;

        if last_emit.elapsed() >= Duration::from_millis(80) || written >= expected_size {
            last_emit = Instant::now();
            let elapsed = start_inst.elapsed().as_secs_f64().max(0.001);
            let delta = written.saturating_sub(offset);
            #[allow(clippy::cast_precision_loss)]
            let speed_bps = delta as f64 / elapsed;
            let raw_done = prior_bytes.saturating_add(written);
            // Hold final 100% progress signal until SHA-256 verification and atomic rename finish.
            let total_done = if written >= expected_size && total_offer_bytes > 0 {
                raw_done.min(total_offer_bytes.saturating_sub(1))
            } else {
                raw_done
            };
            #[allow(
                clippy::cast_possible_truncation,
                clippy::cast_sign_loss,
                clippy::cast_precision_loss
            )]
            let eta_seconds = if speed_bps > 0.0 && total_offer_bytes > total_done {
                ((total_offer_bytes - total_done) as f64 / speed_bps) as u64
            } else {
                0
            };

            if let Some(rec) = state.transfers.write().await.get_mut(&transfer_id) {
                rec.bytes_received_per_file.insert(file_id.clone(), written);
                if let Some(dto) = rec.files.get_mut(file_index) {
                    dto.bytes_transferred = written;
                }
            }

            let _ = state.events_tx.send(TransferEvent::Progress {
                transfer_id: transfer_id.clone(),
                is_sender: false,
                current_file: relative_path.clone(),
                file_index,
                total_files,
                bytes_transferred: total_done,
                total_bytes: total_offer_bytes,
                speed_bytes_per_sec: speed_bps,
                eta_seconds,
            });
        }
    }

    if let Err(e) = file.flush().await {
        return api_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            FailureCode::StorageError,
            format!("File flush error: {e}"),
        );
    }
    drop(file);

    if written != expected_size {
        return api_error(
            StatusCode::BAD_REQUEST,
            FailureCode::Disconnected,
            format!("Incomplete upload: got {written} of {expected_size} bytes"),
        );
    }

    // Verify full-file SHA-256 (instant incremental digest for fresh uploads, async disk read on resume)
    let actual_hash = if let Some(hasher) = stream_hasher {
        hex::encode(hasher.finalize())
    } else {
        match compute_file_sha256_async(&part_path).await {
            Ok(h) => h,
            Err(e) => {
                return api_error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    FailureCode::StorageError,
                    format!("SHA-256 verification read error: {e}"),
                );
            }
        }
    };

    if actual_hash != expected_hash {
        let _ = tokio::fs::remove_file(&part_path).await;
        if let Some(rec) = state.transfers.write().await.get_mut(&transfer_id) {
            rec.state = TransferState::Failed;
            rec.error_message = Some(format!("Hash mismatch on {relative_path}"));
            if let Some(dto) = rec.files.get_mut(file_index) {
                dto.status = FileStatusKind::Failed;
            }
        }
        return api_error(
            StatusCode::UNPROCESSABLE_ENTITY,
            FailureCode::HashMismatch,
            format!("SHA-256 mismatch: expected {expected_hash}, got {actual_hash}"),
        );
    }

    // Re-check symlink safety and atomic finalize
    if let Ok(safe_rel) = sanitize_relative_path(&relative_path) {
        let dl_dir = state.config.read().await.download_dir.clone();
        if ensure_no_symlink_escape(&dl_dir, &safe_rel).is_err() {
            let _ = tokio::fs::remove_file(&part_path).await;
            return api_error(
                StatusCode::BAD_REQUEST,
                FailureCode::PathSafetyViolation,
                "Symlink escape detected",
            );
        }
    }

    if let Some(parent) = final_path.parent() {
        let _ = tokio::fs::create_dir_all(parent).await;
    }
    if tokio::fs::rename(&part_path, &final_path).await.is_err() {
        // On Windows if replacing existing file fails rename, remove target if Replace policy
        let _ = tokio::fs::remove_file(&final_path).await;
        if let Err(e) = tokio::fs::rename(&part_path, &final_path).await {
            return api_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                FailureCode::StorageError,
                format!("Failed finalizing file: {e}"),
            );
        }
    }

    let saved_path_str = final_path.display().to_string();
    let elapsed_final = start_inst.elapsed().as_secs_f64().max(0.001);
    let delta_final = written.saturating_sub(offset);
    #[allow(clippy::cast_precision_loss)]
    let final_speed_bps = delta_final as f64 / elapsed_final;
    let total_done_final = prior_bytes.saturating_add(written);
    let _ = state.events_tx.send(TransferEvent::Progress {
        transfer_id: transfer_id.clone(),
        is_sender: false,
        current_file: relative_path.clone(),
        file_index,
        total_files,
        bytes_transferred: total_done_final,
        total_bytes: total_offer_bytes,
        speed_bytes_per_sec: final_speed_bps,
        eta_seconds: 0,
    });
    let _ = state.events_tx.send(TransferEvent::FileCompleted {
        transfer_id: transfer_id.clone(),
        is_sender: false,
        file_id: file_id.clone(),
        relative_path: relative_path.clone(),
        size_bytes: written,
        sha256: actual_hash.clone(),
        saved_path: Some(saved_path_str.clone()),
    });

    {
        let mut transfers = state.transfers.write().await;
        if let Some(rec) = transfers.get_mut(&transfer_id) {
            rec.bytes_received_per_file.insert(file_id.clone(), written);
            if let Some(dto) = rec.files.get_mut(file_index) {
                dto.bytes_transferred = written;
                dto.status = FileStatusKind::Completed;
                dto.saved_path = Some(saved_path_str.clone());
            }
            let all_done = rec.files.iter().all(|f| {
                f.status == FileStatusKind::Completed || f.status == FileStatusKind::Skipped
            });
            if all_done {
                rec.state = TransferState::Completed;
                let _ = state.events_tx.send(TransferEvent::StateChanged {
                    transfer_id: transfer_id.clone(),
                    is_sender: false,
                    state: TransferState::Completed,
                    peer_name: rec.offer.sender_alias.clone(),
                    sas_code: None,
                    error: None,
                });
            }
        }
    }

    (
        StatusCode::OK,
        Json(FileUploadAck {
            transfer_id,
            file_id,
            bytes_received: written,
            sha256: actual_hash,
            verified: true,
            saved_path: saved_path_str,
        }),
    )
        .into_response()
}

// ============================================================================
// OUTBOUND HTTPS STREAMING CLIENT
// ============================================================================

#[derive(Debug, Clone)]
pub struct OutboundFileSpec {
    pub file_id: String,
    pub relative_path: String,
    pub disk_path: PathBuf,
    pub size_bytes: u64,
    pub sha256: String,
    pub mime_type: String,
}

#[derive(Debug, Clone)]
pub struct TransferClientIdentity {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub fingerprint: String,
}

/// Probe a peer over HTTPS `/v1/device/info` and verify its TLS certificate fingerprint matches.
///
/// # Errors
///
/// Returns error string if connection, TLS verification, or parsing fails.
pub async fn probe_peer_device(addr: SocketAddr) -> Result<DeviceInfoDto, String> {
    let observed = Arc::new(Mutex::new(None));
    let tls_cfg = build_probe_client_tls_config(Arc::clone(&observed));
    let client = reqwest::Client::builder()
        .use_preconfigured_tls(tls_cfg)
        .connect_timeout(Duration::from_secs(4))
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|e| format!("Failed building HTTPS probe client: {e}"))?;

    let url = format!("https://{addr}/v1/device/info");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Peer {addr} unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Peer {addr} returned HTTP {}", resp.status()));
    }

    let info: DeviceInfoDto = resp
        .json()
        .await
        .map_err(|e| format!("Invalid device info JSON from {addr}: {e}"))?;

    let tls_fp = observed
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| String::from("TLS certificate fingerprint unavailable"))?;

    if tls_fp != info.fingerprint {
        return Err(format!(
            "Security mismatch: TLS cert fingerprint {tls_fp} != advertised {}",
            info.fingerprint
        ));
    }

    Ok(info)
}

#[derive(Debug, Clone, Copy)]
pub struct TransferDispatchOptions {
    pub protocol: fastdrop_protocol::TransferProtocolMode,
    pub max_streams: usize,
}

impl Default for TransferDispatchOptions {
    fn default() -> Self {
        Self {
            protocol: fastdrop_protocol::TransferProtocolMode::Auto,
            max_streams: 4,
        }
    }
}

/// Execute an authenticated, TLS-pinned, resumable multi-file transfer to a remote peer.
///
/// # Errors
///
/// Returns error string if pairing, offer acceptance, streaming, or SHA-256 verification fails.
#[allow(clippy::too_many_lines, clippy::too_many_arguments)]
pub async fn send_files_to_peer(
    transfer_id: String,
    target_addr: SocketAddr,
    expected_fingerprint: String,
    peer_name: String,
    local_identity: TransferClientIdentity,
    files: Vec<OutboundFileSpec>,
    pause_flag: Arc<AtomicBool>,
    cancel_flag: Arc<AtomicBool>,
    events_tx: broadcast::Sender<TransferEvent>,
) -> Result<(), String> {
    send_files_with_options(
        transfer_id,
        target_addr,
        expected_fingerprint,
        peer_name,
        local_identity,
        files,
        pause_flag,
        cancel_flag,
        events_tx,
        TransferDispatchOptions::default(),
    )
    .await
}

/// Execute an authenticated, TLS-pinned, resumable multi-file transfer with explicit protocol & concurrency options.
///
/// # Errors
///
/// Returns error string if pairing, offer acceptance, streaming, or SHA-256 verification fails.
#[allow(clippy::too_many_lines, clippy::too_many_arguments)]
pub async fn send_files_with_options(
    transfer_id: String,
    target_addr: SocketAddr,
    expected_fingerprint: String,
    peer_name: String,
    local_identity: TransferClientIdentity,
    files: Vec<OutboundFileSpec>,
    pause_flag: Arc<AtomicBool>,
    cancel_flag: Arc<AtomicBool>,
    events_tx: broadcast::Sender<TransferEvent>,
    options: TransferDispatchOptions,
) -> Result<(), String> {
    let _ = (options.protocol, options.max_streams);
    let tls_cfg = build_pinned_client_tls_config(expected_fingerprint.clone());
    let client = reqwest::Client::builder()
        .use_preconfigured_tls(tls_cfg)
        .http1_only()
        .tcp_nodelay(true)
        .connect_timeout(Duration::from_secs(5))
        .tcp_keepalive(Duration::from_secs(10))
        .read_timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| format!("Failed creating pinned HTTPS client: {e}"))?;

    let base_url = format!("https://{target_addr}");
    let total_bytes: u64 = files.iter().map(|f| f.size_bytes).sum();
    let total_files = files.len();

    let emit_state = |state: TransferState, sas: Option<String>, err: Option<String>| {
        let _ = events_tx.send(TransferEvent::StateChanged {
            transfer_id: transfer_id.clone(),
            is_sender: true,
            state,
            peer_name: peer_name.clone(),
            sas_code: sas,
            error: err,
        });
    };

    emit_state(TransferState::Connecting, None, None);

    // 1. Pair and acquire session token + SAS code
    let nonce = generate_secure_token();
    let pair_req = PairRequest {
        sender_device_id: local_identity.device_id.clone(),
        sender_alias: local_identity.alias.clone(),
        sender_platform: local_identity.platform,
        sender_fingerprint: local_identity.fingerprint.clone(),
        nonce,
    };

    let pair_resp = client
        .post(format!("{base_url}/v1/pair"))
        .json(&pair_req)
        .send()
        .await
        .map_err(|e| format!("Pairing request failed: {e}"))?;

    if !pair_resp.status().is_success() {
        let err_txt = pair_resp.text().await.unwrap_or_default();
        emit_state(TransferState::Failed, None, Some(err_txt.clone()));
        return Err(format!("Pairing rejected: {err_txt}"));
    }

    let pair_data: PairResponse = pair_resp
        .json()
        .await
        .map_err(|e| format!("Invalid pair response: {e}"))?;

    emit_state(
        TransferState::Authenticating,
        Some(pair_data.sas_code.clone()),
        None,
    );

    // 2. Send transfer offer
    let offer_files: Vec<fastdrop_protocol::TransferOfferFile> = files
        .iter()
        .map(|f| fastdrop_protocol::TransferOfferFile {
            file_id: f.file_id.clone(),
            relative_path: f.relative_path.clone(),
            size_bytes: f.size_bytes,
            sha256: f.sha256.clone(),
            mime_type: f.mime_type.clone(),
        })
        .collect();

    let offer_req = TransferOfferRequest {
        transfer_id: transfer_id.clone(),
        sender_device_id: local_identity.device_id,
        sender_alias: local_identity.alias,
        sender_platform: local_identity.platform,
        sender_fingerprint: local_identity.fingerprint,
        total_bytes,
        files: offer_files,
    };

    let offer_resp = client
        .post(format!("{base_url}/v1/transfer/offer"))
        .bearer_auth(&pair_data.session_token)
        .json(&offer_req)
        .send()
        .await
        .map_err(|e| format!("Offer failed: {e}"))?;

    if !offer_resp.status().is_success() {
        let status = offer_resp.status();
        let err_txt = offer_resp.text().await.unwrap_or_default();
        emit_state(TransferState::Failed, None, Some(err_txt.clone()));
        return Err(format!("Offer failed ({status}): {err_txt}"));
    }

    let offer_data: TransferOfferResponse = offer_resp
        .json()
        .await
        .map_err(|e| format!("Invalid offer response: {e}"))?;

    // 3. Wait for receiver acceptance if AwaitingAcceptance
    if offer_data.state == TransferState::AwaitingAcceptance {
        emit_state(
            TransferState::AwaitingAcceptance,
            Some(pair_data.sas_code.clone()),
            None,
        );
        let wait_start = Instant::now();
        loop {
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = client
                    .post(format!("{base_url}/v1/transfer/{transfer_id}/cancel"))
                    .bearer_auth(&pair_data.session_token)
                    .send()
                    .await;
                emit_state(
                    TransferState::Cancelled,
                    None,
                    Some("Cancelled".to_string()),
                );
                return Err(String::from("Transfer cancelled while awaiting acceptance"));
            }
            if wait_start.elapsed() > Duration::from_secs(120) {
                emit_state(
                    TransferState::Failed,
                    None,
                    Some("Acceptance timed out".to_string()),
                );
                return Err(String::from("Receiver did not respond within 120 seconds"));
            }
            tokio::time::sleep(Duration::from_millis(250)).await;
            let st_resp = client
                .get(format!("{base_url}/v1/transfer/{transfer_id}/status"))
                .bearer_auth(&pair_data.session_token)
                .send()
                .await
                .map_err(|e| format!("Status poll error: {e}"))?;
            if st_resp.status().is_success() {
                if let Ok(st) = st_resp.json::<TransferStatusResponse>().await {
                    match st.state {
                        TransferState::Transferring => break,
                        TransferState::Rejected => {
                            emit_state(
                                TransferState::Rejected,
                                None,
                                Some("Receiver rejected transfer".to_string()),
                            );
                            return Err(String::from("Receiver rejected transfer"));
                        }
                        TransferState::Cancelled => {
                            emit_state(TransferState::Cancelled, None, None);
                            return Err(String::from("Transfer cancelled"));
                        }
                        TransferState::Failed => {
                            emit_state(TransferState::Failed, None, st.error_message.clone());
                            return Err(st.error_message.unwrap_or_else(|| "Failed".to_string()));
                        }
                        _ => {}
                    }
                }
            }
        }
    }

    emit_state(TransferState::Transferring, Some(pair_data.sas_code), None);

    // 4. Stream accepted files with real pause/resume/cancel
    let mut prior_bytes = 0_u64;
    let transfer_start = Instant::now();

    for (file_idx, file_spec) in files.iter().enumerate() {
        if !offer_data.accepted_files.contains(&file_spec.file_id) {
            prior_bytes = prior_bytes.saturating_add(file_spec.size_bytes);
            continue;
        }

        let mut current_offset = 0_u64;
        let mut retry_count = 0_u32;

        'file_attempt: loop {
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = client
                    .post(format!("{base_url}/v1/transfer/{transfer_id}/cancel"))
                    .bearer_auth(&pair_data.session_token)
                    .send()
                    .await;
                emit_state(
                    TransferState::Cancelled,
                    None,
                    Some("Cancelled".to_string()),
                );
                return Err(String::from("Transfer cancelled by user"));
            }

            if pause_flag.load(Ordering::SeqCst) {
                emit_state(TransferState::Paused, None, None);
                while pause_flag.load(Ordering::SeqCst) {
                    if cancel_flag.load(Ordering::SeqCst) {
                        let _ = client
                            .post(format!("{base_url}/v1/transfer/{transfer_id}/cancel"))
                            .bearer_auth(&pair_data.session_token)
                            .send()
                            .await;
                        emit_state(
                            TransferState::Cancelled,
                            None,
                            Some("Cancelled".to_string()),
                        );
                        return Err(String::from("Transfer cancelled while paused"));
                    }
                    tokio::time::sleep(Duration::from_millis(120)).await;
                }
                emit_state(TransferState::Transferring, None, None);

                // Query verified offset from receiver via /resume
                let resume_req = ResumeRequest {
                    files: vec![fastdrop_protocol::ResumeFileRequest {
                        file_id: file_spec.file_id.clone(),
                        size_bytes: file_spec.size_bytes,
                        sha256: file_spec.sha256.clone(),
                    }],
                };
                if let Ok(r_resp) = client
                    .post(format!("{base_url}/v1/transfer/{transfer_id}/resume"))
                    .bearer_auth(&pair_data.session_token)
                    .json(&resume_req)
                    .send()
                    .await
                {
                    if let Ok(r_data) = r_resp.json::<ResumeResponse>().await {
                        if let Some(cp) = r_data
                            .checkpoints
                            .iter()
                            .find(|c| c.file_id == file_spec.file_id)
                        {
                            if cp.completed {
                                prior_bytes = prior_bytes.saturating_add(file_spec.size_bytes);
                                break 'file_attempt;
                            }
                            current_offset = cp.verified_offset;
                        }
                    }
                }
            }

            let mut disk_file = tokio::fs::File::open(&file_spec.disk_path)
                .await
                .map_err(|e| format!("Failed opening {}: {e}", file_spec.disk_path.display()))?;
            if current_offset > 0 {
                disk_file
                    .seek(std::io::SeekFrom::Start(current_offset))
                    .await
                    .map_err(|e| {
                        format!("Failed seeking {}: {e}", file_spec.disk_path.display())
                    })?;
            }

            let remaining_len = file_spec.size_bytes.saturating_sub(current_offset);
            let sent_counter = Arc::new(std::sync::atomic::AtomicU64::new(current_offset));
            let sent_clone = Arc::clone(&sent_counter);
            let pause_clone = Arc::clone(&pause_flag);
            let cancel_clone = Arc::clone(&cancel_flag);
            let events_clone = events_tx.clone();
            let tid_clone = transfer_id.clone();
            let rel_clone = file_spec.relative_path.clone();
            let file_size_bytes = file_spec.size_bytes;

            let reader_stream = ReaderStream::with_capacity(disk_file, 1024 * 1024);
            let mut last_emit = Instant::now();

            let monitored_stream = reader_stream.map(move |chunk_res| {
                if cancel_clone.load(Ordering::SeqCst) {
                    return Err(std::io::Error::new(
                        std::io::ErrorKind::Interrupted,
                        "cancelled",
                    ));
                }
                if pause_clone.load(Ordering::SeqCst) {
                    return Err(std::io::Error::new(
                        std::io::ErrorKind::Interrupted,
                        "paused",
                    ));
                }
                let bytes = chunk_res?;
                let cur_file_sent = sent_clone
                    .fetch_add(bytes.len() as u64, Ordering::SeqCst)
                    .saturating_add(bytes.len() as u64);

                if last_emit.elapsed() >= Duration::from_millis(80)
                    || cur_file_sent >= file_size_bytes
                {
                    last_emit = Instant::now();
                    let raw_sent = prior_bytes.saturating_add(cur_file_sent);
                    // Cap reported progress just below 100% until receiver confirms SHA-256 & save ACK.
                    let overall_sent = if cur_file_sent >= file_size_bytes && total_bytes > 0 {
                        raw_sent.min(total_bytes.saturating_sub(1))
                    } else {
                        raw_sent
                    };
                    let elapsed = transfer_start.elapsed().as_secs_f64().max(0.001);
                    #[allow(clippy::cast_precision_loss)]
                    let speed_bps = overall_sent as f64 / elapsed;
                    #[allow(
                        clippy::cast_possible_truncation,
                        clippy::cast_sign_loss,
                        clippy::cast_precision_loss
                    )]
                    let eta_seconds = if speed_bps > 0.0 && total_bytes > overall_sent {
                        ((total_bytes - overall_sent) as f64 / speed_bps) as u64
                    } else {
                        0
                    };
                    let _ = events_clone.send(TransferEvent::Progress {
                        transfer_id: tid_clone.clone(),
                        is_sender: true,
                        current_file: rel_clone.clone(),
                        file_index: file_idx,
                        total_files,
                        bytes_transferred: overall_sent,
                        total_bytes,
                        speed_bytes_per_sec: speed_bps,
                        eta_seconds,
                    });
                }

                Ok::<Bytes, std::io::Error>(bytes)
            });

            let body = reqwest::Body::wrap_stream(monitored_stream);
            let put_url = format!(
                "{base_url}/v1/transfer/{transfer_id}/file/{}",
                file_spec.file_id
            );
            let put_res = client
                .put(put_url)
                .bearer_auth(&pair_data.session_token)
                .header("x-offset", current_offset.to_string())
                .header("content-length", remaining_len.to_string())
                .body(body)
                .send()
                .await;

            match put_res {
                Ok(resp) if resp.status().is_success() => {
                    let ack: FileUploadAck = resp
                        .json()
                        .await
                        .map_err(|e| format!("Invalid upload ack: {e}"))?;
                    if !ack.verified {
                        let msg = format!("Receiver failed to verify {}", file_spec.relative_path);
                        emit_state(TransferState::Failed, None, Some(msg.clone()));
                        return Err(msg);
                    }
                    prior_bytes = prior_bytes.saturating_add(file_spec.size_bytes);
                    let elapsed = transfer_start.elapsed().as_secs_f64().max(0.001);
                    #[allow(clippy::cast_precision_loss)]
                    let speed_bps = prior_bytes as f64 / elapsed;
                    let _ = events_tx.send(TransferEvent::Progress {
                        transfer_id: transfer_id.clone(),
                        is_sender: true,
                        current_file: file_spec.relative_path.clone(),
                        file_index: file_idx,
                        total_files,
                        bytes_transferred: prior_bytes,
                        total_bytes,
                        speed_bytes_per_sec: speed_bps,
                        eta_seconds: 0,
                    });
                    let _ = events_tx.send(TransferEvent::FileCompleted {
                        transfer_id: transfer_id.clone(),
                        is_sender: true,
                        file_id: file_spec.file_id.clone(),
                        relative_path: file_spec.relative_path.clone(),
                        size_bytes: file_spec.size_bytes,
                        sha256: file_spec.sha256.clone(),
                        saved_path: None,
                    });
                    break 'file_attempt;
                }
                Ok(resp) => {
                    let status = resp.status();
                    let err_txt = resp.text().await.unwrap_or_default();
                    emit_state(TransferState::Failed, None, Some(err_txt.clone()));
                    return Err(format!("Upload failed ({status}): {err_txt}"));
                }
                Err(e) => {
                    if pause_flag.load(Ordering::SeqCst) {
                        continue 'file_attempt;
                    }
                    if cancel_flag.load(Ordering::SeqCst) {
                        let _ = client
                            .post(format!("{base_url}/v1/transfer/{transfer_id}/cancel"))
                            .bearer_auth(&pair_data.session_token)
                            .send()
                            .await;
                        emit_state(
                            TransferState::Cancelled,
                            None,
                            Some("Cancelled".to_string()),
                        );
                        return Err(String::from("Transfer cancelled"));
                    }
                    if retry_count < 8 {
                        retry_count = retry_count.saturating_add(1);
                        let delay_secs = (1_u64 << retry_count.saturating_sub(1).min(4)).min(15);
                        emit_state(
                            TransferState::Connecting,
                            None,
                            Some(format!(
                                "Connection interrupted on {}. Reconnecting automatically ({retry_count}/8)...",
                                file_spec.relative_path
                            )),
                        );
                        for _ in 0..(delay_secs * 4) {
                            if cancel_flag.load(Ordering::SeqCst) {
                                break;
                            }
                            tokio::time::sleep(Duration::from_millis(250)).await;
                        }
                        if cancel_flag.load(Ordering::SeqCst) {
                            continue 'file_attempt;
                        }
                        let resume_req = ResumeRequest {
                            files: vec![fastdrop_protocol::ResumeFileRequest {
                                file_id: file_spec.file_id.clone(),
                                size_bytes: file_spec.size_bytes,
                                sha256: file_spec.sha256.clone(),
                            }],
                        };
                        if let Ok(r_resp) = client
                            .post(format!("{base_url}/v1/transfer/{transfer_id}/resume"))
                            .bearer_auth(&pair_data.session_token)
                            .json(&resume_req)
                            .send()
                            .await
                        {
                            if let Ok(r_data) = r_resp.json::<ResumeResponse>().await {
                                if let Some(cp) = r_data
                                    .checkpoints
                                    .iter()
                                    .find(|c| c.file_id == file_spec.file_id)
                                {
                                    if cp.completed {
                                        prior_bytes =
                                            prior_bytes.saturating_add(file_spec.size_bytes);
                                        break 'file_attempt;
                                    }
                                    current_offset = cp.verified_offset;
                                }
                            }
                        }
                        emit_state(TransferState::Transferring, None, None);
                        continue 'file_attempt;
                    }
                    let msg = format!("Network stream error on {}: {e}", file_spec.relative_path);
                    emit_state(TransferState::Failed, None, Some(msg.clone()));
                    return Err(msg);
                }
            }
        }
    }

    emit_state(TransferState::Completed, None, None);
    Ok(())
}

/// Compute SHA-256 of a local file asynchronously before sending an offer.
///
/// # Errors
///
/// Returns [`std::io::Error`] if file cannot be read.
pub async fn hash_outbound_file(path: &std::path::Path) -> Result<(u64, String), std::io::Error> {
    let meta = tokio::fs::metadata(path).await?;
    let mut file = tokio::fs::File::open(path).await?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0_u8; 1024 * 1024];
    loop {
        use tokio::io::AsyncReadExt;
        let n = file.read(&mut buf).await?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok((meta.len(), hex::encode(hasher.finalize())))
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::too_many_lines)]
mod tests {
    use super::{
        hash_outbound_file, probe_peer_device, send_files_to_peer, OutboundFileSpec,
        ReceiverConfig, TransferClientIdentity, TransferServer,
    };
    use fastdrop_crypto::DeviceTlsIdentity;
    use fastdrop_protocol::{DeviceType, DuplicatePolicy, TransferState};
    use std::fs;
    use std::sync::atomic::AtomicBool;
    use std::sync::Arc;
    use tokio::sync::broadcast;

    #[tokio::test]
    async fn https_tls_pinned_transfer_verifies_and_saves_files() {
        let temp_root = std::env::temp_dir().join("fastdrop_https_transfer_test");
        let _ = fs::remove_dir_all(&temp_root);
        let rx_dir = temp_root.join("rx");
        let tx_dir = temp_root.join("tx");
        fs::create_dir_all(&rx_dir).expect("rx dir");
        fs::create_dir_all(&tx_dir).expect("tx dir");

        let rx_id = Arc::new(DeviceTlsIdentity::generate("rx-1", "Receiver").expect("rx id"));
        let tx_id = DeviceTlsIdentity::generate("tx-1", "Sender").expect("tx id");

        let (ev_tx, _) = broadcast::channel(64);
        let rx_server = Arc::new(TransferServer::new(
            ReceiverConfig {
                device_id: "rx-1".to_string(),
                alias: "Receiver".to_string(),
                platform: DeviceType::Windows,
                port: 0, // ephemeral port
                download_dir: rx_dir.clone(),
                requires_approval: false,
                duplicate_policy: DuplicatePolicy::KeepBoth,
            },
            Arc::clone(&rx_id),
            ev_tx.clone(),
        ));

        let bound_port = rx_server.start().await.expect("start rx").port();
        let target_addr = format!("127.0.0.1:{bound_port}").parse().expect("addr");

        // Probe verifies TLS fingerprint
        let info = probe_peer_device(target_addr).await.expect("probe");
        assert_eq!("rx-1", info.device_id);
        assert_eq!(rx_id.fingerprint, info.fingerprint);

        // Create two test files including Unicode + subfolder
        let f1_path = tx_dir.join("hello.txt");
        let f2_path = tx_dir.join("日本語.bin");
        fs::write(&f1_path, b"Hello FastDrop 2.0 HTTPS!").expect("write f1");
        fs::write(&f2_path, vec![0x5A_u8; 300_000]).expect("write f2");

        let (s1, h1) = hash_outbound_file(&f1_path).await.expect("h1");
        let (s2, h2) = hash_outbound_file(&f2_path).await.expect("h2");

        let specs = vec![
            OutboundFileSpec {
                file_id: "f1".to_string(),
                relative_path: "hello.txt".to_string(),
                disk_path: f1_path,
                size_bytes: s1,
                sha256: h1,
                mime_type: "text/plain".to_string(),
            },
            OutboundFileSpec {
                file_id: "f2".to_string(),
                relative_path: "nested/日本語.bin".to_string(),
                disk_path: f2_path,
                size_bytes: s2,
                sha256: h2,
                mime_type: "application/octet-stream".to_string(),
            },
        ];

        let pause_flag = Arc::new(AtomicBool::new(false));
        let cancel_flag = Arc::new(AtomicBool::new(false));

        send_files_to_peer(
            "tx-test-1".to_string(),
            target_addr,
            info.fingerprint,
            "Receiver".to_string(),
            TransferClientIdentity {
                device_id: "tx-1".to_string(),
                alias: "Sender".to_string(),
                platform: DeviceType::Windows,
                fingerprint: tx_id.fingerprint,
            },
            specs,
            pause_flag,
            cancel_flag,
            ev_tx,
        )
        .await
        .expect("send files");

        assert!(rx_dir.join("hello.txt").exists());
        assert!(rx_dir.join("nested").join("日本語.bin").exists());
        assert_eq!(
            b"Hello FastDrop 2.0 HTTPS!".as_slice(),
            fs::read(rx_dir.join("hello.txt"))
                .expect("read f1")
                .as_slice()
        );
        assert_eq!(
            vec![0x5A_u8; 300_000],
            fs::read(rx_dir.join("nested").join("日本語.bin")).expect("read f2")
        );

        // Verify zero leftover .part files
        assert!(!rx_dir.join("hello.txt.fastdrop.part").exists());

        rx_server.stop();
        let _ = TransferState::Completed;
        let _ = fs::remove_dir_all(&temp_root);
    }

    #[tokio::test]
    async fn zero_byte_and_duplicate_policies_work() {
        let temp_root = std::env::temp_dir().join("fastdrop_zero_dup_test");
        let _ = fs::remove_dir_all(&temp_root);
        let rx_dir = temp_root.join("rx");
        let tx_dir = temp_root.join("tx");
        fs::create_dir_all(&rx_dir).expect("rx");
        fs::create_dir_all(&tx_dir).expect("tx");

        // Pre-populate existing file to test KeepBoth, then Replace, then Skip
        fs::write(rx_dir.join("dup.txt"), b"original-content").expect("pre-write");

        let rx_id = Arc::new(DeviceTlsIdentity::generate("rx-z", "RX").expect("rx"));
        let tx_id = DeviceTlsIdentity::generate("tx-z", "TX").expect("tx");
        let (ev_tx, _) = broadcast::channel(32);

        let rx_server = Arc::new(TransferServer::new(
            ReceiverConfig {
                device_id: "rx-z".to_string(),
                alias: "RX".to_string(),
                platform: DeviceType::Windows,
                port: 0,
                download_dir: rx_dir.clone(),
                requires_approval: false,
                duplicate_policy: DuplicatePolicy::KeepBoth,
            },
            Arc::clone(&rx_id),
            ev_tx.clone(),
        ));
        let port = rx_server.start().await.expect("start").port();
        let target: std::net::SocketAddr = format!("127.0.0.1:{port}").parse().expect("addr");

        let empty_path = tx_dir.join("empty.bin");
        let dup_path = tx_dir.join("dup.txt");
        fs::write(&empty_path, b"").expect("empty");
        fs::write(&dup_path, b"new-content").expect("dup");

        let (s0, h0) = hash_outbound_file(&empty_path).await.expect("h0");
        let (s1, h1) = hash_outbound_file(&dup_path).await.expect("h1");
        assert_eq!(0, s0);

        send_files_to_peer(
            "tx-zd-1".to_string(),
            target,
            rx_id.fingerprint.clone(),
            "RX".to_string(),
            TransferClientIdentity {
                device_id: "tx-z".to_string(),
                alias: "TX".to_string(),
                platform: DeviceType::Windows,
                fingerprint: tx_id.fingerprint.clone(),
            },
            vec![
                OutboundFileSpec {
                    file_id: "f0".to_string(),
                    relative_path: "empty.bin".to_string(),
                    disk_path: empty_path,
                    size_bytes: s0,
                    sha256: h0,
                    mime_type: "application/octet-stream".to_string(),
                },
                OutboundFileSpec {
                    file_id: "f1".to_string(),
                    relative_path: "dup.txt".to_string(),
                    disk_path: dup_path.clone(),
                    size_bytes: s1,
                    sha256: h1.clone(),
                    mime_type: "text/plain".to_string(),
                },
            ],
            Arc::new(AtomicBool::new(false)),
            Arc::new(AtomicBool::new(false)),
            ev_tx.clone(),
        )
        .await
        .expect("keepboth transfer");

        assert!(rx_dir.join("empty.bin").exists());
        assert_eq!(0, fs::metadata(rx_dir.join("empty.bin")).expect("m").len());
        assert_eq!(
            b"original-content".as_slice(),
            fs::read(rx_dir.join("dup.txt")).expect("orig").as_slice()
        );
        assert_eq!(
            b"new-content".as_slice(),
            fs::read(rx_dir.join("dup (1).txt"))
                .expect("kept both")
                .as_slice()
        );

        // Now test Skip policy
        rx_server
            .update_config(None, None, None, Some(DuplicatePolicy::Skip))
            .await;
        send_files_to_peer(
            "tx-zd-2".to_string(),
            target,
            rx_id.fingerprint.clone(),
            "RX".to_string(),
            TransferClientIdentity {
                device_id: "tx-z".to_string(),
                alias: "TX".to_string(),
                platform: DeviceType::Windows,
                fingerprint: tx_id.fingerprint.clone(),
            },
            vec![OutboundFileSpec {
                file_id: "f1".to_string(),
                relative_path: "dup.txt".to_string(),
                disk_path: dup_path.clone(),
                size_bytes: s1,
                sha256: h1.clone(),
                mime_type: "text/plain".to_string(),
            }],
            Arc::new(AtomicBool::new(false)),
            Arc::new(AtomicBool::new(false)),
            ev_tx.clone(),
        )
        .await
        .expect("skip transfer");
        assert_eq!(
            b"original-content".as_slice(),
            fs::read(rx_dir.join("dup.txt"))
                .expect("still original")
                .as_slice()
        );

        // Now test Replace policy
        rx_server
            .update_config(None, None, None, Some(DuplicatePolicy::Replace))
            .await;
        send_files_to_peer(
            "tx-zd-3".to_string(),
            target,
            rx_id.fingerprint.clone(),
            "RX".to_string(),
            TransferClientIdentity {
                device_id: "tx-z".to_string(),
                alias: "TX".to_string(),
                platform: DeviceType::Windows,
                fingerprint: tx_id.fingerprint,
            },
            vec![OutboundFileSpec {
                file_id: "f1".to_string(),
                relative_path: "dup.txt".to_string(),
                disk_path: dup_path,
                size_bytes: s1,
                sha256: h1,
                mime_type: "text/plain".to_string(),
            }],
            Arc::new(AtomicBool::new(false)),
            Arc::new(AtomicBool::new(false)),
            ev_tx,
        )
        .await
        .expect("replace transfer");
        assert_eq!(
            b"new-content".as_slice(),
            fs::read(rx_dir.join("dup.txt"))
                .expect("replaced")
                .as_slice()
        );

        rx_server.stop();
        let _ = fs::remove_dir_all(&temp_root);
    }

    #[tokio::test]
    async fn pause_and_resume_over_https_completes_with_verified_sha256() {
        let temp_root = std::env::temp_dir().join("fastdrop_pause_resume_test");
        let _ = fs::remove_dir_all(&temp_root);
        let rx_dir = temp_root.join("rx");
        let tx_dir = temp_root.join("tx");
        fs::create_dir_all(&rx_dir).expect("rx");
        fs::create_dir_all(&tx_dir).expect("tx");

        let rx_id = Arc::new(DeviceTlsIdentity::generate("rx-r", "RX").expect("rx"));
        let tx_id = DeviceTlsIdentity::generate("tx-r", "TX").expect("tx");
        let (ev_tx, _) = broadcast::channel(64);
        let rx_server = Arc::new(TransferServer::new(
            ReceiverConfig {
                device_id: "rx-r".to_string(),
                alias: "RX".to_string(),
                platform: DeviceType::Windows,
                port: 0,
                download_dir: rx_dir.clone(),
                requires_approval: false,
                duplicate_policy: DuplicatePolicy::Replace,
            },
            Arc::clone(&rx_id),
            ev_tx.clone(),
        ));
        let port = rx_server.start().await.expect("start").port();
        let target: std::net::SocketAddr = format!("127.0.0.1:{port}").parse().expect("addr");

        // 2 MiB deterministic buffer
        let data: Vec<u8> = (0..2_097_152_usize)
            .map(|i| u8::try_from(i % 251).unwrap_or(0))
            .collect();
        let file_path = tx_dir.join("large_resume.bin");
        fs::write(&file_path, &data).expect("write data");
        let (sz, sha) = hash_outbound_file(&file_path).await.expect("hash");

        let pause_flag = Arc::new(AtomicBool::new(false));
        let cancel_flag = Arc::new(AtomicBool::new(false));
        let pause_ctrl = Arc::clone(&pause_flag);

        let mut rx_events = ev_tx.subscribe();
        tokio::spawn(async move {
            let mut paused_once = false;
            while let Ok(ev) = rx_events.recv().await {
                if let super::TransferEvent::Progress {
                    is_sender: true,
                    bytes_transferred,
                    ..
                } = ev
                {
                    if !paused_once && bytes_transferred > 0 {
                        paused_once = true;
                        pause_ctrl.store(true, std::sync::atomic::Ordering::SeqCst);
                        tokio::time::sleep(std::time::Duration::from_millis(220)).await;
                        pause_ctrl.store(false, std::sync::atomic::Ordering::SeqCst);
                    }
                }
            }
        });

        send_files_to_peer(
            "tx-resume-1".to_string(),
            target,
            rx_id.fingerprint.clone(),
            "RX".to_string(),
            TransferClientIdentity {
                device_id: "tx-r".to_string(),
                alias: "TX".to_string(),
                platform: DeviceType::Windows,
                fingerprint: tx_id.fingerprint,
            },
            vec![OutboundFileSpec {
                file_id: "f0".to_string(),
                relative_path: "large_resume.bin".to_string(),
                disk_path: file_path,
                size_bytes: sz,
                sha256: sha.clone(),
                mime_type: "application/octet-stream".to_string(),
            }],
            pause_flag,
            cancel_flag,
            ev_tx,
        )
        .await
        .expect("paused & resumed transfer");

        let (_, received_sha) = hash_outbound_file(&rx_dir.join("large_resume.bin"))
            .await
            .expect("verify final");
        assert_eq!(sha, received_sha);
        assert!(!rx_dir.join("large_resume.bin.fastdrop.part").exists());

        rx_server.stop();
        let _ = fs::remove_dir_all(&temp_root);
    }

    #[tokio::test]
    async fn security_rejects_unauthorized_oversized_traversal_hash_mismatch_and_rate_limit() {
        use fastdrop_crypto::build_pinned_client_tls_config;
        use fastdrop_protocol::{
            PairRequest, PairResponse, TransferOfferFile, TransferOfferRequest,
        };

        let temp_root = std::env::temp_dir().join("fastdrop_sec_v2_test");
        let _ = fs::remove_dir_all(&temp_root);
        let rx_dir = temp_root.join("rx");
        fs::create_dir_all(&rx_dir).expect("rx");

        let rx_id = Arc::new(DeviceTlsIdentity::generate("rx-sec", "SecRX").expect("rx"));
        let tx_id = DeviceTlsIdentity::generate("tx-sec", "SecTX").expect("tx");
        let (ev_tx, _) = broadcast::channel(32);

        let rx_server = Arc::new(TransferServer::new(
            ReceiverConfig {
                device_id: "rx-sec".to_string(),
                alias: "SecRX".to_string(),
                platform: DeviceType::Windows,
                port: 0,
                download_dir: rx_dir.clone(),
                requires_approval: false,
                duplicate_policy: DuplicatePolicy::Replace,
            },
            Arc::clone(&rx_id),
            ev_tx,
        ));
        let port = rx_server.start().await.expect("start").port();
        let base_url = format!("https://127.0.0.1:{port}");

        let tls_cfg = build_pinned_client_tls_config(rx_id.fingerprint.clone());
        let client = reqwest::Client::builder()
            .use_preconfigured_tls(tls_cfg)
            .build()
            .expect("client");

        // 1. Unauthorized offer without bearer token -> 401
        let unauth_resp = client
            .post(format!("{base_url}/v1/transfer/offer"))
            .json(&serde_json::json!({"transferId":"t1"}))
            .send()
            .await
            .expect("req");
        assert_eq!(reqwest::StatusCode::UNAUTHORIZED, unauth_resp.status());

        // 2. Pair legitimately to get a token
        let pair_resp = client
            .post(format!("{base_url}/v1/pair"))
            .json(&PairRequest {
                sender_device_id: "tx-sec".to_string(),
                sender_alias: "SecTX".to_string(),
                sender_platform: DeviceType::Windows,
                sender_fingerprint: tx_id.fingerprint.clone(),
                nonce: "nonce123".to_string(),
            })
            .send()
            .await
            .expect("pair");
        assert!(pair_resp.status().is_success());
        let pair_data: PairResponse = pair_resp.json().await.expect("pair json");

        // 3. Path traversal in offer -> 400
        let trav_offer = TransferOfferRequest {
            transfer_id: "tx-trav".to_string(),
            sender_device_id: "tx-sec".to_string(),
            sender_alias: "SecTX".to_string(),
            sender_platform: DeviceType::Windows,
            sender_fingerprint: tx_id.fingerprint.clone(),
            total_bytes: 5,
            files: vec![TransferOfferFile {
                file_id: "f1".to_string(),
                relative_path: "../outside.txt".to_string(),
                size_bytes: 5,
                sha256: "0".repeat(64),
                mime_type: "text/plain".to_string(),
            }],
        };
        let trav_resp = client
            .post(format!("{base_url}/v1/transfer/offer"))
            .bearer_auth(&pair_data.session_token)
            .json(&trav_offer)
            .send()
            .await
            .expect("trav");
        assert_eq!(reqwest::StatusCode::BAD_REQUEST, trav_resp.status());

        // 4. Oversized JSON payload > 1 MiB -> 413 Payload Too Large
        let big_body = "x".repeat(fastdrop_protocol::MAX_JSON_BODY_BYTES + 1024);
        let big_resp = client
            .post(format!("{base_url}/v1/transfer/offer"))
            .bearer_auth(&pair_data.session_token)
            .header("content-type", "application/json")
            .body(big_body)
            .send()
            .await
            .expect("big");
        assert_eq!(reqwest::StatusCode::PAYLOAD_TOO_LARGE, big_resp.status());

        // 5. Hash mismatch -> 422 and .part removed
        let valid_offer = TransferOfferRequest {
            transfer_id: "tx-badhash".to_string(),
            sender_device_id: "tx-sec".to_string(),
            sender_alias: "SecTX".to_string(),
            sender_platform: DeviceType::Windows,
            sender_fingerprint: tx_id.fingerprint.clone(),
            total_bytes: 5,
            files: vec![TransferOfferFile {
                file_id: "f1".to_string(),
                relative_path: "corrupt.bin".to_string(),
                size_bytes: 5,
                sha256: "f".repeat(64),
                mime_type: "application/octet-stream".to_string(),
            }],
        };
        let ok_offer = client
            .post(format!("{base_url}/v1/transfer/offer"))
            .bearer_auth(&pair_data.session_token)
            .json(&valid_offer)
            .send()
            .await
            .expect("offer");
        assert!(ok_offer.status().is_success());

        let bad_put = client
            .put(format!("{base_url}/v1/transfer/tx-badhash/file/f1"))
            .bearer_auth(&pair_data.session_token)
            .body("hello")
            .send()
            .await
            .expect("put");
        assert_eq!(reqwest::StatusCode::UNPROCESSABLE_ENTITY, bad_put.status());
        assert!(!rx_dir.join("corrupt.bin").exists());
        assert!(!rx_dir.join("corrupt.bin.fastdrop.part").exists());

        // 6. Rate limiting on /v1/pair after >30 rapid attempts -> 429
        let mut saw_429 = false;
        for _ in 0..35 {
            let r = client
                .post(format!("{base_url}/v1/pair"))
                .json(&PairRequest {
                    sender_device_id: "tx-sec".to_string(),
                    sender_alias: "SecTX".to_string(),
                    sender_platform: DeviceType::Windows,
                    sender_fingerprint: tx_id.fingerprint.clone(),
                    nonce: "n".to_string(),
                })
                .send()
                .await
                .expect("pair rate");
            if r.status() == reqwest::StatusCode::TOO_MANY_REQUESTS {
                saw_429 = true;
                break;
            }
        }
        assert!(
            saw_429,
            "Rate limiter should reject excessive pair attempts"
        );

        rx_server.stop();
        let _ = fs::remove_dir_all(&temp_root);
    }

    #[tokio::test]
    async fn browser_gateway_enforces_token_uploads_safely_and_shares_staged_files() {
        let temp_root = std::env::temp_dir().join("fastdrop_gw_v2_test");
        let _ = fs::remove_dir_all(&temp_root);
        let rx_dir = temp_root.join("rx");
        let tx_dir = temp_root.join("tx");
        fs::create_dir_all(&rx_dir).expect("rx");
        fs::create_dir_all(&tx_dir).expect("tx");

        let shared_file = tx_dir.join("notes.txt");
        fs::write(&shared_file, b"Shared staged file bytes").expect("write");

        let gw = super::BrowserGatewayServer::new(
            "Desktop GW".to_string(),
            rx_dir.clone(),
            DuplicatePolicy::KeepBoth,
        );
        gw.set_shared_files(vec![super::GatewaySharedFile {
            file_id: "f0".to_string(),
            name: "notes.txt".to_string(),
            size_bytes: 24,
            disk_path: shared_file,
        }])
        .await;
        let addr = gw.start(0).await.expect("start gw");
        let tok = gw.token().await;
        let base = format!("http://127.0.0.1:{}", addr.port());

        let http = reqwest::Client::new();
        // Unauthenticated rejected
        let r_unauth = http
            .get(format!("{base}/api/info"))
            .send()
            .await
            .expect("get");
        assert_eq!(reqwest::StatusCode::UNAUTHORIZED, r_unauth.status());

        // Traversal rejected even with valid token
        let r_trav = http
            .post(format!("{base}/api/upload?token={tok}&filename=../bad.txt"))
            .body("evil")
            .send()
            .await
            .expect("upload trav");
        assert_eq!(reqwest::StatusCode::BAD_REQUEST, r_trav.status());

        // Valid upload saves safely to rx_dir
        let r_up = http
            .post(format!("{base}/api/upload?token={tok}&filename=photo.png"))
            .body("png-bytes")
            .send()
            .await
            .expect("upload ok");
        assert!(r_up.status().is_success());
        assert_eq!(
            b"png-bytes".as_slice(),
            fs::read(rx_dir.join("photo.png")).expect("read").as_slice()
        );

        // Staged file download succeeds with token
        let r_dl = http
            .get(format!("{base}/api/download/f0?token={tok}"))
            .send()
            .await
            .expect("dl");
        assert!(r_dl.status().is_success());
        assert_eq!(
            b"Shared staged file bytes".as_slice(),
            r_dl.bytes().await.expect("bytes").as_ref()
        );

        gw.stop();
        let _ = fs::remove_dir_all(&temp_root);
    }
}
