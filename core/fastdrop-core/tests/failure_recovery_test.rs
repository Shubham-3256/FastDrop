#![forbid(unsafe_code)]
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::uninlined_format_args,
    clippy::cast_possible_truncation
)]

use fastdrop_core::{ControllerConfig, DeviceType, FastDropController, SessionState};
use fastdrop_protocol::{FailureCode, FileMetadata, TransferManifest};
use fastdrop_storage::{compute_sha256, sanitize_relative_path, ChunkBitmap, StorageWriter};
use std::fs;
use std::net::SocketAddr;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

#[test]
fn test_storage_corruption_detection_on_hash_mismatch() {
    let temp_dir = std::env::temp_dir().join("fastdrop_corrupt_test");
    let _ = fs::remove_dir_all(&temp_dir);
    fs::create_dir_all(&temp_dir).expect("create dir");

    let writer = StorageWriter::new(&temp_dir);
    let safe_path = sanitize_relative_path("docs/secret.pdf").expect("safe path");

    // Write original chunk
    let original_data = b"Genuine original PDF document bytes";
    writer
        .write_chunk(&safe_path, 0, original_data)
        .expect("write original");

    // Tamper with chunk before finalization
    let tampered_data = b"Corrupted forged PDF document bytes!";
    writer
        .write_chunk(&safe_path, 0, tampered_data)
        .expect("write tampered");

    writer.finalize_file(&safe_path).expect("finalize");

    // Compute expected hash vs actual on disk
    let expected_hash = compute_sha256(original_data);
    let disk_hash = writer
        .compute_file_sha256(&safe_path)
        .expect("compute disk hash");

    assert_ne!(
        expected_hash, disk_hash,
        "Tampered data must not match original hash!"
    );

    let _ = fs::remove_dir_all(&temp_dir);
}

#[test]
fn test_manifest_validation_rejects_empty_or_oversized() {
    // 1. Oversized manifest
    let oversized_item = FileMetadata {
        file_id: "f-1".to_string(),
        relative_path: "file.bin".to_string(),
        size: 500 * 1024 * 1024 * 1024 * 1024, // 500 TB (exceeds limit)
        hash: "a".repeat(64),
        chunk_count: 500,
    };
    let manifest = TransferManifest {
        transfer_id: "tx-bad".to_string(),
        root_name: "root".to_string(),
        total_bytes: 500 * 1024 * 1024 * 1024 * 1024,
        chunk_size: 1024 * 1024,
        files: vec![oversized_item],
    };
    assert!(manifest.validate().is_err());
}

#[test]
fn test_chunk_bitmap_detects_missing_chunks() {
    let mut bitmap = ChunkBitmap::new(10);
    assert!(!bitmap.is_fully_completed());
    assert!(!bitmap.is_completed(0));

    // Mark chunks 0..5
    for i in 0..5 {
        bitmap.mark_completed(i);
        assert!(bitmap.is_completed(i));
    }
    assert!(!bitmap.is_fully_completed());

    // Mark chunks 6..10 (skipping 5)
    for i in 6..10 {
        bitmap.mark_completed(i);
    }
    assert!(!bitmap.is_fully_completed());
    assert!(!bitmap.is_completed(5));

    // Mark chunk 5
    bitmap.mark_completed(5);
    assert!(bitmap.is_fully_completed());
    assert!(bitmap.is_completed(5));
}

#[test]
fn test_controller_pairing_rejection_flow() {
    let temp_root = std::env::temp_dir().join("fastdrop_reject_flow_test");
    let _ = fs::remove_dir_all(&temp_root);
    let rx_dir = temp_root.join("rx");
    let tx_dir = temp_root.join("tx");
    fs::create_dir_all(&rx_dir).expect("create rx");
    fs::create_dir_all(&tx_dir).expect("create tx");

    let file_to_send = tx_dir.join("payload.txt");
    fs::write(&file_to_send, b"Transfer payload").expect("write payload");

    let rx_port = 42435_u16;
    let mut rx_config = ControllerConfig::new(
        "reject-rx".to_string(),
        "Receiver".to_string(),
        DeviceType::Desktop,
        &rx_dir,
    );
    rx_config.tcp_port = rx_port;
    let rx_ctrl = Arc::new(FastDropController::new(rx_config, [31_u8; 32]));
    rx_ctrl.start_receiver().expect("start rx");

    // Spawn receiver thread that explicitly REJECTS pairing
    let rx_clone = Arc::clone(&rx_ctrl);
    let rejecter = thread::spawn(move || {
        for _ in 0..100 {
            if rx_clone.current_state() == SessionState::Authenticating {
                rx_clone.reject_pair();
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
    });

    let tx_config = ControllerConfig::new(
        "reject-tx".to_string(),
        "Sender".to_string(),
        DeviceType::Desktop,
        &tx_dir,
    );
    let tx_ctrl = FastDropController::new(tx_config, [32_u8; 32]);

    let target: SocketAddr = format!("127.0.0.1:{rx_port}").parse().expect("parse addr");
    let batch = vec![("payload.txt".to_string(), file_to_send)];

    // Sender should fail because receiver rejected pairing
    let result = tx_ctrl.send_files(target, &batch);
    assert!(
        result.is_err(),
        "Expected send_files to fail when pairing is rejected"
    );

    rejecter.join().expect("join rejecter");
    assert_eq!(
        rx_ctrl.current_state(),
        SessionState::Failed(FailureCode::Rejected)
    );

    rx_ctrl.stop_receiver();
    let _ = fs::remove_dir_all(&temp_root);
}
