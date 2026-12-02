#![forbid(unsafe_code)]
#![allow(clippy::expect_used, clippy::unwrap_used)]

use fastdrop_core::{DeviceType, EngineConfig, FastDropEngine, PeerInfo, SessionState};
use fastdrop_observability::{LogLevel, MetricsCollector};
use fastdrop_protocol::MessageKind;
use fastdrop_storage::{compute_sha256, sanitize_relative_path, StorageWriter};
use std::fs;
use std::io::Cursor;

#[test]
fn full_system_end_to_end_transfer_integration_test() {
    let temp_dir = std::env::temp_dir().join("fastdrop_e2e_integration_test");
    let _ = fs::remove_dir_all(&temp_dir);

    // 1. Config & Engine Setup
    let sender_config = EngineConfig::new(
        String::from("host-macbook"),
        String::from("Alice's Mac"),
        DeviceType::Desktop,
        &temp_dir,
    );
    let sender_engine = FastDropEngine::new(sender_config, [11_u8; 32]);

    let receiver_config = EngineConfig::new(
        String::from("rx-pixel"),
        String::from("Bob's Pixel"),
        DeviceType::Android,
        temp_dir.join("received"),
    );
    let receiver_engine = FastDropEngine::new(receiver_config, [22_u8; 32]);

    // 2. Discovery Phase
    let rx_peer = PeerInfo::new(
        String::from("rx-pixel"),
        String::from("Bob's Pixel"),
        DeviceType::Android,
    );
    sender_engine.register_peer(rx_peer);
    let active_peers = sender_engine.active_peers(std::time::Duration::from_secs(10));
    assert_eq!(1, active_peers.len());
    assert_eq!("rx-pixel", active_peers[0].peer_id.as_str());

    // 3. Pairing Phase & Visual SAS Code Match
    let mut sender_session = sender_engine.create_session_controller(
        String::from("sess-e2e"),
        String::from("rx-pixel"),
        true,
    );
    let mut receiver_session = receiver_engine.create_session_controller(
        String::from("sess-e2e"),
        String::from("host-macbook"),
        false,
    );

    let sender_pk = sender_session.initiate_pairing().expect("init sender");
    let receiver_pk = receiver_session.initiate_pairing().expect("init receiver");

    let sas_at_sender = sender_session
        .receive_remote_public_key(receiver_pk)
        .expect("sender recv pk");
    let sas_at_receiver = receiver_session
        .receive_remote_public_key(sender_pk)
        .expect("receiver recv pk");

    assert_eq!(sas_at_sender, sas_at_receiver);
    assert_eq!(6, sas_at_sender.len());

    sender_session
        .confirm_sas_match()
        .expect("confirm sender sas");
    receiver_session
        .confirm_sas_match()
        .expect("confirm receiver sas");

    assert_eq!(SessionState::Ready, sender_session.state);
    assert_eq!(SessionState::Ready, receiver_session.state);

    // 4. File Streaming & Wire Encoding
    let mut sender_tx = fastdrop_transfer::SenderSession::new(
        String::from("tx-e2e"),
        String::from("root"),
        1024, // 1 KB chunk size
    );

    let test_file_payload = vec![b'X'; 4500]; // 5 chunks
    sender_tx
        .add_file("movies/holiday.mp4", test_file_payload.clone())
        .expect("add movie");

    let mut wire_buffer = Vec::new();
    sender_tx
        .send_manifest(&mut wire_buffer)
        .expect("send manifest");
    sender_tx
        .send_all_chunks(&mut wire_buffer)
        .expect("send chunks");

    // 5. Receiver Session Processing & Metrics Collection
    let metrics = MetricsCollector::new();
    metrics.log_event(LogLevel::Info, "E2E", "Transfer wire stream initiated");

    let mut receiver_rx = fastdrop_transfer::ReceiverSession::new(temp_dir.join("received"));
    let mut cursor = Cursor::new(wire_buffer);

    let manifest_kind = receiver_rx
        .receive_frame(&mut cursor)
        .expect("receive manifest frame");
    assert_eq!(MessageKind::Manifest, manifest_kind);

    for _chunk_idx in 0..5 {
        let chunk_kind = receiver_rx
            .receive_frame(&mut cursor)
            .expect("receive chunk frame");
        assert_eq!(MessageKind::Transfer, chunk_kind);
        metrics.record_bytes_received(1024);
    }

    // 6. Final Integrity Verification
    let safe_path = sanitize_relative_path("movies/holiday.mp4").expect("sanitize relative path");
    let writer = StorageWriter::new(temp_dir.join("received"));
    let readback_content = writer.read_file(&safe_path).expect("read finalized file");

    assert_eq!(test_file_payload, readback_content);
    assert_eq!(
        compute_sha256(&test_file_payload),
        compute_sha256(&readback_content)
    );

    let (snapshot, _duration) = metrics.snapshot();
    assert_eq!(5120, snapshot.bytes_received);

    let _ = fs::remove_dir_all(&temp_dir);
}
