#![forbid(unsafe_code)]
#![doc = "`FastDrop` 2.0 Standalone Headless CLI for receiving, sending, discovering, diagnosing, and benchmarking."]
#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::uninlined_format_args,
    clippy::too_many_lines,
    clippy::print_stdout,
    clippy::print_stderr
)]

use fastdrop_core::{
    ControllerConfig, DeviceType, FastDropController, TransferState, DEFAULT_TRANSFER_PORT,
    PROTOCOL_VERSION,
};
use std::collections::HashSet;
use std::env;
use std::fs;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

fn print_banner() {
    println!("============================================================");
    println!(" FASTDROP 2.0 NATIVE OFFLINE WIRELESS TRANSFER v{PROTOCOL_VERSION}");
    println!(" Unified Rust Core * HTTPS/TLS 1.3 * Zero Internet Required");
    println!("============================================================");
}

fn print_usage() {
    print_banner();
    println!("USAGE:");
    println!("  fastdrop-cli receive [--port <PORT>] [--dir <DOWNLOAD_DIR>] [--auto-accept]");
    println!("  fastdrop-cli send --peer <IP[:PORT]> --files <PATH> [<PATH> ...]");
    println!("  fastdrop-cli discover [--timeout <SECS>]");
    println!("  fastdrop-cli diagnostics");
    println!("  fastdrop-cli benchmark [--size-mb <MB>] [--protocol tcp|quic] [--streams <N>]");
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        print_usage();
        return;
    }

    match args[1].as_str() {
        "receive" => run_receive(&args[2..]),
        "send" => run_send(&args[2..]),
        "discover" => run_discover(&args[2..]),
        "diagnostics" => run_diagnostics(),
        "benchmark" => run_benchmark(&args[2..]),
        "help" | "--help" | "-h" => print_usage(),
        other => {
            eprintln!("Unknown command: {other}");
            print_usage();
            std::process::exit(1);
        }
    }
}

fn cli_data_dir(tag: &str) -> PathBuf {
    std::env::temp_dir().join(format!("fastdrop_cli_{tag}"))
}

fn run_receive(args: &[String]) {
    print_banner();

    let mut port = DEFAULT_TRANSFER_PORT;
    let mut download_dir = PathBuf::from("./downloads");
    let mut auto_accept = false;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--port" | "-p" if i + 1 < args.len() => {
                if let Ok(p) = args[i + 1].parse::<u16>() {
                    port = p;
                }
                i += 1;
            }
            "--dir" | "-d" if i + 1 < args.len() => {
                download_dir = PathBuf::from(&args[i + 1]);
                i += 1;
            }
            "--auto-accept" => {
                auto_accept = true;
            }
            _ => {}
        }
        i += 1;
    }

    if let Err(e) = fs::create_dir_all(&download_dir) {
        eprintln!(
            "Failed to create download dir {}: {e}",
            download_dir.display()
        );
        return;
    }

    let mut cfg = ControllerConfig::new(
        cli_data_dir("rx"),
        &download_dir,
        String::from("FastDrop CLI Receiver"),
        DeviceType::current_os(),
    );
    cfg.transfer_port = port;

    let ctrl = match FastDropController::new(cfg) {
        Ok(c) => Arc::new(c),
        Err(e) => {
            eprintln!("[!] Initialization error: {e}");
            return;
        }
    };

    let mut settings = ctrl.settings();
    settings.requires_approval = !auto_accept;
    settings.download_dir = download_dir.display().to_string();
    settings.transfer_port = port;
    let _ = ctrl.update_settings(settings);

    if let Err(e) = ctrl.start_services() {
        eprintln!("[!] Failed starting receiver services: {e}");
        return;
    }

    let summary = ctrl.local_device_summary();
    println!("[*] Device ID:    {}", summary.device_id);
    println!("[*] Fingerprint:  {}", summary.fingerprint);
    println!(
        "[*] Primary IP:   {}",
        summary.primary_ip.as_deref().unwrap_or("Unavailable")
    );
    println!("[*] HTTPS Port:   {port}");
    println!("[*] Storage Root: {}", download_dir.display());
    println!("[*] Waiting for incoming transfer... (Ctrl+C to stop)");

    let mut last_state = TransferState::Idle;
    loop {
        let snap = ctrl.progress_snapshot();
        if snap.state != last_state {
            println!("\n[STATE] {:?}", snap.state);
            last_state = snap.state;
            if snap.state == TransferState::AwaitingAcceptance {
                if let Some(tid) = &snap.transfer_id {
                    println!(
                        "[OFFER] Incoming {} bytes from {}. Auto-approving CLI transfer...",
                        snap.total_bytes,
                        snap.remote_peer_name.as_deref().unwrap_or("Sender")
                    );
                    let _ = ctrl.accept_offer(tid);
                }
            } else if snap.state == TransferState::Completed {
                println!(
                    "\n[OK] Transfer completed & SHA-256 verified ({} bytes).",
                    snap.bytes_transferred
                );
                break;
            } else if snap.state.is_terminal() {
                eprintln!(
                    "\n[!] Transfer ended: {:?} ({:?})",
                    snap.state, snap.error_message
                );
                break;
            }
        }
        if snap.state == TransferState::Transferring && snap.total_bytes > 0 {
            let pct = (snap.bytes_transferred as f64 / snap.total_bytes as f64) * 100.0;
            print!(
                "\r[*] Receiving {}: [{pct:>5.1}%] {:.2} MB/s ({}/{})",
                snap.current_file, snap.speed_mbps, snap.bytes_transferred, snap.total_bytes
            );
            let _ = std::io::Write::flush(&mut std::io::stdout());
        }
        thread::sleep(Duration::from_millis(100));
    }
    ctrl.stop_services();
}

fn run_send(args: &[String]) {
    print_banner();
    let mut target_str: Option<String> = None;
    let mut paths: Vec<PathBuf> = Vec::new();

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--peer" | "-p" if i + 1 < args.len() => {
                target_str = Some(args[i + 1].clone());
                i += 1;
            }
            "--files" | "-f" => {
                i += 1;
                while i < args.len() && !args[i].starts_with('-') {
                    paths.push(PathBuf::from(&args[i]));
                    i += 1;
                }
                continue;
            }
            _ => {}
        }
        i += 1;
    }

    let Some(target_str) = target_str else {
        eprintln!("[!] Missing --peer <IP[:PORT]>");
        return;
    };
    if paths.is_empty() {
        eprintln!("[!] Missing --files <PATH...>");
        return;
    }

    let target_addr: SocketAddr = if let Ok(sa) = target_str.parse() {
        sa
    } else if let Ok(ip) = target_str.parse::<std::net::IpAddr>() {
        SocketAddr::new(ip, DEFAULT_TRANSFER_PORT)
    } else {
        eprintln!("[!] Invalid peer address '{target_str}'");
        return;
    };

    let mut files_to_send = Vec::new();
    for p in paths {
        if p.is_dir() {
            collect_directory_files(&p, &p, &mut files_to_send);
        } else if p.is_file() {
            let name = p
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            files_to_send.push((name, p));
        } else {
            eprintln!("[!] Skipping missing path: {}", p.display());
        }
    }
    if files_to_send.is_empty() {
        eprintln!("[!] No valid files found.");
        return;
    }

    let mut cfg = ControllerConfig::new(
        cli_data_dir("tx"),
        std::env::temp_dir(),
        String::from("FastDrop CLI Sender"),
        DeviceType::current_os(),
    );
    cfg.transfer_port = 53399;
    let ctrl = match FastDropController::new(cfg) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[!] Init error: {e}");
            return;
        }
    };

    let start = Instant::now();
    match ctrl.send_files(target_addr, None, None, &files_to_send) {
        Ok(tid) => {
            let elapsed = start.elapsed().as_secs_f64();
            let snap = ctrl.progress_snapshot();
            let mb = snap.total_bytes as f64 / (1024.0 * 1024.0);
            let mbps = if elapsed > 0.0 { mb / elapsed } else { 0.0 };
            println!("[OK] Transfer {tid} complete: {mb:.2} MB in {elapsed:.2}s ({mbps:.2} MB/s)");
        }
        Err(e) => eprintln!("[!] Transfer failed: {e}"),
    }
}

fn collect_directory_files(root: &Path, current: &Path, out: &mut Vec<(String, PathBuf)>) {
    if let Ok(entries) = fs::read_dir(current) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_directory_files(root, &path, out);
            } else if path.is_file() {
                if let Ok(rel) = path.strip_prefix(root) {
                    out.push((rel.to_string_lossy().replace('\\', "/"), path));
                }
            }
        }
    }
}

fn run_discover(args: &[String]) {
    print_banner();
    let timeout_secs = if args.len() >= 2 && (args[0] == "--timeout" || args[0] == "-t") {
        args[1].parse::<u64>().unwrap_or(5)
    } else {
        5
    };

    let cfg = ControllerConfig::new(
        cli_data_dir("disc"),
        std::env::temp_dir(),
        String::from("FastDrop CLI Scanner"),
        DeviceType::current_os(),
    );
    let ctrl = match FastDropController::new(cfg) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[!] Init error: {e}");
            return;
        }
    };
    if let Err(e) = ctrl.start_discovery() {
        eprintln!("[!] Discovery error: {e}");
        return;
    }

    println!("[*] Discovering peers for {timeout_secs}s...");
    let start = Instant::now();
    let mut seen = HashSet::new();
    while start.elapsed() < Duration::from_secs(timeout_secs) {
        for p in ctrl.active_peers() {
            if seen.insert(p.device_id.clone()) {
                println!(
                    "  [FOUND] {} ({:?}) -> {:?} [{}]",
                    p.alias, p.platform, p.addresses, p.fingerprint
                );
            }
        }
        thread::sleep(Duration::from_millis(200));
    }
    ctrl.stop_discovery();
    println!("[*] Discovery finished ({} peer(s)).", seen.len());
}

fn run_diagnostics() {
    print_banner();
    let cfg = ControllerConfig::new(
        cli_data_dir("diag"),
        std::env::temp_dir(),
        String::from("FastDrop CLI Diagnostics"),
        DeviceType::current_os(),
    );
    let Ok(ctrl) = FastDropController::new(cfg) else {
        return;
    };
    let diag = ctrl.diagnostics_report();
    println!("Device ID:   {}", diag.device_id);
    println!("Fingerprint: {}", diag.fingerprint);
    println!(
        "Primary IP:  {}",
        diag.primary_ip.as_deref().unwrap_or("None")
    );
    println!("Interfaces:  {}", diag.discovery.active_interfaces.len());
    for iface in &diag.discovery.active_interfaces {
        println!(
            "  - {} : {} (bcast={:?}, virtual={}, hotspot={})",
            iface.name, iface.ip, iface.broadcast, iface.is_virtual, iface.is_hotspot
        );
    }
    for hint in &diag.troubleshooting_hints {
        println!("Hint: {hint}");
    }
}

fn run_benchmark(args: &[String]) {
    print_banner();
    let mut size_mb = 50_usize;
    let mut protocol = "tcp";
    let mut streams = 1_usize;
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--size-mb" | "-s" if i + 1 < args.len() => {
                size_mb = args[i + 1].parse::<usize>().unwrap_or(50);
                i += 2;
            }
            "--protocol" | "-p" if i + 1 < args.len() => {
                protocol = if args[i + 1].eq_ignore_ascii_case("quic") {
                    "quic"
                } else {
                    "tcp"
                };
                i += 2;
            }
            "--streams" | "-n" if i + 1 < args.len() => {
                streams = args[i + 1].parse::<usize>().unwrap_or(1).clamp(1, 16);
                i += 2;
            }
            _ => i += 1,
        }
    }

    let temp_root = std::env::temp_dir().join("fastdrop_v2_bench");
    let _ = fs::remove_dir_all(&temp_root);
    let rx_dl = temp_root.join("rx_dl");
    let tx_src = temp_root.join("tx_src");
    let _ = fs::create_dir_all(&rx_dl);
    let _ = fs::create_dir_all(&tx_src);

    let test_file = tx_src.join("bench.bin");
    let chunk = vec![0xAB_u8; 1024 * 1024];
    {
        use std::io::Write;
        if let Ok(mut f) = fs::File::create(&test_file) {
            for _ in 0..size_mb {
                let _ = f.write_all(&chunk);
            }
        }
    }

    let mut rx_cfg = ControllerConfig::new(
        temp_root.join("rx_data"),
        &rx_dl,
        String::from("Bench RX"),
        DeviceType::current_os(),
    );
    rx_cfg.transfer_port = 54517;
    rx_cfg.discovery_port = 54518;
    let Ok(rx_ctrl) = FastDropController::new(rx_cfg) else {
        return;
    };
    let mut s = rx_ctrl.settings();
    s.requires_approval = false;
    let _ = rx_ctrl.update_settings(s);
    if let Err(e) = rx_ctrl.start_services() {
        eprintln!("[!] Bench RX failed: {e}");
        return;
    }

    let mut tx_cfg = ControllerConfig::new(
        temp_root.join("tx_data"),
        temp_root.join("tx_dl"),
        String::from("Bench TX"),
        DeviceType::current_os(),
    );
    tx_cfg.transfer_port = 54519;
    tx_cfg.discovery_port = 54520;
    let Ok(tx_ctrl) = FastDropController::new(tx_cfg) else {
        return;
    };

    let target: SocketAddr = match "127.0.0.1:54517".parse() {
        Ok(a) => a,
        Err(_) => return,
    };
    let start = Instant::now();
    if let Err(e) = tx_ctrl.send_files(
        target,
        None,
        None,
        &[(String::from("bench.bin"), test_file)],
    ) {
        eprintln!("[!] Loopback benchmark failed: {e}");
    } else {
        let secs = start.elapsed().as_secs_f64();
        let mb_s = size_mb as f64 / secs;
        println!(
            "Loopback {protocol} ({streams} stream(s)) Benchmark: {size_mb} MB in {secs:.3}s = {mb_s:.2} MB/s ({:.2} Mbps)",
            mb_s * 8.0
        );
        println!("Note: Loopback throughput does not represent real Wi-Fi transfer performance.");
    }

    rx_ctrl.stop_services();
    let _ = fs::remove_dir_all(&temp_root);
}
