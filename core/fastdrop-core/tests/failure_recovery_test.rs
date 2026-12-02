#![forbid(unsafe_code)]
#![allow(clippy::expect_used, clippy::unwrap_used)]

use fastdrop_core::{ControllerConfig, DeviceType, FastDropController, TransferState};
use fastdrop_protocol::{TransferOfferFile, TransferOfferRequest};
use fastdrop_storage::{compute_sha256, sanitize_relative_path, ChunkBitmap, StorageWriter};
use std::fs;
use std::net::SocketAddr;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

#[test]
fn test_storage_corruption_detection_on_hash_mismatch() {
    let temp_dir = std::env::temp_dir().join("fastdrop_corrupt_v2_test");
    let _ = fs::remove_dir_all(&temp_dir);
    fs::create_dir_all(&temp_dir).expect("create dir");

    let writer = StorageWriter::new(&temp_dir);
    let safe_path = sanitize_relative_path("docs/secret.pdf").expect("safe path");

    let original_data = b"Genuine original PDF document bytes";
    writer
        .write_chunk(&safe_path, 0, original_data)
        .expect("write original");
    writer
        .write_chunk(&safe_path, 0, b"Corrupted forged PDF document bytes!")
        .expect("write tampered");
    writer.finalize_file(&safe_path).expect("finalize");

    assert_ne!(
        compute_sha256(original_data),
        writer.compute_file_sha256(&safe_path).expect("hash")
    );
    let _ = fs::remove_dir_all(&temp_dir);
}

#[test]
fn test_offer_validation_rejects_mismatch_or_empty() {
    let bad = TransferOfferRequest {
        transfer_id: "tx-bad".to_string(),
        sender_device_id: "d1".to_string(),
        sender_alias: "PC".to_string(),
        sender_platform: DeviceType::Windows,
        sender_fingerprint: "sha256:1234".to_string(),
        total_bytes: 999,
        files: vec![TransferOfferFile {
            file_id: "f1".to_string(),
            relative_path: "file.bin".to_string(),
            size_bytes: 100,
            sha256: "a".repeat(64),
            mime_type: "application/octet-stream".to_string(),
        }],
    };
    assert!(bad.validate().is_err());
}

#[test]
fn test_chunk_bitmap_detects_missing_chunks() {
    let mut bitmap = ChunkBitmap::new(10);
    assert!(!bitmap.is_fully_completed());
    for i in 0..5 {
        bitmap.mark_completed(i);
    }
    for i in 6..10 {
        bitmap.mark_completed(i);
    }
    assert!(!bitmap.is_completed(5));
    bitmap.mark_completed(5);
    assert!(bitmap.is_fully_completed());
}

#[test]
fn test_controller_offer_rejection_flow() {
    let temp_root = std::env::temp_dir().join("fastdrop_reject_v2_test");
    let _ = fs::remove_dir_all(&temp_root);
    let rx_dl = temp_root.join("rx_dl");
    let tx_src = temp_root.join("tx_src");
    fs::create_dir_all(&rx_dl).expect("rx dl");
    fs::create_dir_all(&tx_src).expect("tx src");

    let file_to_send = tx_src.join("payload.txt");
    fs::write(&file_to_send, b"Transfer payload").expect("write payload");

    let mut rx_cfg = ControllerConfig::new(
        temp_root.join("rx_data"),
        &rx_dl,
        "Receiver".to_string(),
        DeviceType::Windows,
    );
    rx_cfg.transfer_port = 54717;
    rx_cfg.discovery_port = 54718;
    let rx_ctrl = Arc::new(FastDropController::new(rx_cfg).expect("rx ctrl"));
    rx_ctrl.start_services().expect("start rx");

    let rx_clone = Arc::clone(&rx_ctrl);
    let rejecter = thread::spawn(move || {
        for _ in 0..100 {
            let snap = rx_clone.progress_snapshot();
            if snap.state == TransferState::AwaitingAcceptance {
                if let Some(tid) = snap.transfer_id {
                    let _ = rx_clone.reject_offer(&tid);
                    break;
                }
            }
            thread::sleep(Duration::from_millis(25));
        }
    });

    let mut tx_cfg = ControllerConfig::new(
        temp_root.join("tx_data"),
        temp_root.join("tx_dl"),
        "Sender".to_string(),
        DeviceType::Windows,
    );
    tx_cfg.transfer_port = 54719;
    tx_cfg.discovery_port = 54720;
    let tx_ctrl = FastDropController::new(tx_cfg).expect("tx ctrl");

    let target: SocketAddr = "127.0.0.1:54717".parse().expect("addr");
    let res = tx_ctrl.send_files(
        target,
        None,
        None,
        &[(String::from("payload.txt"), file_to_send)],
    );
    assert!(res.is_err());

    rejecter.join().expect("join");
    assert_eq!(TransferState::Rejected, rx_ctrl.progress_snapshot().state);
    assert!(!rx_dl.join("payload.txt").exists());

    rx_ctrl.stop_services();
    let _ = fs::remove_dir_all(&temp_root);
}
