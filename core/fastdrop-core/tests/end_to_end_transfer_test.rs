#![forbid(unsafe_code)]
#![allow(clippy::expect_used, clippy::unwrap_used)]

use fastdrop_core::{ControllerConfig, DeviceType, FastDropController, TransferState};
use fastdrop_observability::{LogLevel, MetricsCollector};
use fastdrop_storage::{compute_sha256, sanitize_relative_path};
use std::fs;
use std::net::SocketAddr;

#[test]
fn full_system_end_to_end_transfer_integration_test() {
    let temp_root = std::env::temp_dir().join("fastdrop_e2e_v2_test");
    let _ = fs::remove_dir_all(&temp_root);
    let rx_data = temp_root.join("rx_data");
    let rx_dl = temp_root.join("rx_dl");
    let tx_data = temp_root.join("tx_data");
    let tx_src = temp_root.join("tx_src");
    fs::create_dir_all(&tx_src).expect("tx src");

    let payload = vec![b'X'; 4500];
    let src_file = tx_src.join("holiday.mp4");
    fs::write(&src_file, &payload).expect("write src");

    let mut rx_cfg =
        ControllerConfig::new(&rx_data, &rx_dl, "Bob Phone".into(), DeviceType::Android);
    rx_cfg.transfer_port = 54617;
    rx_cfg.discovery_port = 54618;
    let rx_ctrl = FastDropController::new(rx_cfg).expect("rx ctrl");
    let mut s = rx_ctrl.settings();
    s.requires_approval = false;
    rx_ctrl.update_settings(s).expect("update rx settings");
    rx_ctrl.start_services().expect("start rx");

    let mut tx_cfg = ControllerConfig::new(
        &tx_data,
        temp_root.join("tx_dl"),
        "Alice PC".into(),
        DeviceType::Windows,
    );
    tx_cfg.transfer_port = 54619;
    tx_cfg.discovery_port = 54620;
    let tx_ctrl = FastDropController::new(tx_cfg).expect("tx ctrl");

    let metrics = MetricsCollector::new();
    metrics.log_event(LogLevel::Info, "E2E", "Starting TLS-pinned HTTPS transfer");

    let target: SocketAddr = "127.0.0.1:54617".parse().expect("addr");
    tx_ctrl
        .send_files(
            target,
            None,
            Some("Bob Phone"),
            &[(String::from("movies/holiday.mp4"), src_file)],
        )
        .expect("send files");

    let safe_path = sanitize_relative_path("movies/holiday.mp4").expect("safe");
    let final_path = safe_path.to_path_buf(&rx_dl);
    assert!(final_path.exists());
    let readback = fs::read(&final_path).expect("readback");
    assert_eq!(compute_sha256(&payload), compute_sha256(&readback));
    assert_eq!(TransferState::Completed, tx_ctrl.progress_snapshot().state);

    rx_ctrl.stop_services();
    let _ = fs::remove_dir_all(&temp_root);
}
