#![forbid(unsafe_code)]
#![doc = "FASTDROP Standalone Native Offline CLI Executable."]
#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::uninlined_format_args,
    clippy::single_match_else,
    clippy::expect_used,
    clippy::too_many_lines,
    clippy::print_stdout,
    clippy::print_stderr
)]

use fastdrop_core::{
    ControllerConfig, DeviceType, FastDropController, SessionState, PROTOCOL_VERSION,
};
use std::env;
use std::fs;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

fn print_banner() {
    println!("============================================================");
    println!(" FASTDROP NATIVE OFFLINE WIRELESS FILE TRANSFER v{PROTOCOL_VERSION}");
    println!(" High-Throughput * Zero Internet * Zero Cloud * Direct P2P");
    println!("============================================================");
}

fn print_usage() {
    print_banner();
    println!("USAGE:");
    println!("  fastdrop-cli receive [--port <PORT>] [--dir <DOWNLOAD_DIR>]");
    println!("  fastdrop-cli send --peer <IP:PORT> --files <PATH> [<PATH> ...]");
    println!("  fastdrop-cli discover [--timeout <SECS>]");
    println!("  fastdrop-cli benchmark [--size-mb <MB>]");
    println!();
    println!("EXAMPLES:");
    println!("  fastdrop-cli receive --port 42426 --dir ./received_files");
    println!("  fastdrop-cli send --peer 192.168.1.105:42426 --files ./video.mp4 ./photos");
    println!("  fastdrop-cli discover --timeout 5");
    println!("  fastdrop-cli benchmark --size-mb 100");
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
        "benchmark" => run_benchmark(&args[2..]),
        "help" | "--help" | "-h" => print_usage(),
        other => {
            eprintln!("Unknown command: {other}");
            print_usage();
            std::process::exit(1);
        }
    }
}

// ----------------------------------------------------------------------------
// RECEIVE COMMAND
// ----------------------------------------------------------------------------

fn run_receive(args: &[String]) {
    print_banner();

    let mut port = 42426_u16;
    let mut download_dir = PathBuf::from("./downloads");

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
            _ => {}
        }
        i += 1;
    }

    if let Err(e) = fs::create_dir_all(&download_dir) {
        eprintln!(
            "Failed to create download directory {}: {e}",
            download_dir.display()
        );
        return;
    }

    println!("[*] Initializing FastDrop Receiver Engine...");
    println!("[*] Storage Root: {}", download_dir.display());
    println!("[*] TCP Port:     {port}");
    println!("[*] UDP Beacon:   42425");

    let device_id = format!("host-{}", std::process::id());
    let mut config = ControllerConfig::new(
        device_id,
        String::from("FastDrop CLI Receiver"),
        DeviceType::Desktop,
        &download_dir,
    );
    config.tcp_port = port;

    let controller = Arc::new(FastDropController::new(config, [77_u8; 32]));
    if let Err(e) = controller.start_receiver() {
        eprintln!("[!] Receiver startup error: {e}");
        return;
    }

    println!("[✓] Receiver active & listening for incoming connections!");
    println!("[*] Waiting for sender... (Press Ctrl+C to stop)");

    let ctrl_clone = Arc::clone(&controller);
    let mut last_state = SessionState::Idle;

    loop {
        let snap = ctrl_clone.progress_snapshot();
        if snap.state != last_state {
            println!("\n[STATE CHANGE] Engine transitioned to: {:?}", snap.state);
            last_state = snap.state;

            if snap.state == SessionState::Authenticating {
                if let Some(pin) = &snap.sas_code {
                    println!("\n------------------------------------------------");
                    println!(" >>> INCOMING CONNECTION DETECTED <<<");
                    println!(" Verification PIN: [ {} ]", pin);
                    println!(" Automatically approving pairing for CLI session...");
                    println!("------------------------------------------------\n");
                    ctrl_clone.accept_pair();
                }
            } else if snap.state == SessionState::Completed {
                println!("\n================================================");
                println!(" [✓] TRANSFER COMPLETED & VERIFIED SUCCESSFULLY!");
                println!(
                    " Total Received: {} bytes ({} files)",
                    snap.bytes_transferred, snap.total_files
                );
                println!(" Destination:    {}", download_dir.display());
                println!("================================================\n");
                break;
            } else if let SessionState::Failed(code) = snap.state {
                eprintln!("\n[!] Transfer failed with error code: {code:?}");
                break;
            }
        }

        if snap.state == SessionState::Transferring && snap.total_bytes > 0 {
            let percent = (snap.bytes_transferred as f64 / snap.total_bytes as f64) * 100.0;
            print!(
                "\r[*] Receiving: [{:>5.1}%] {:>8.2} MB/s | {} / {} bytes",
                percent, snap.speed_mbps, snap.bytes_transferred, snap.total_bytes
            );
            let _ = std::io::Write::flush(&mut std::io::stdout());
        }

        thread::sleep(Duration::from_millis(100));
    }

    controller.stop_receiver();
}

// ----------------------------------------------------------------------------
// SEND COMMAND
// ----------------------------------------------------------------------------

fn run_send(args: &[String]) {
    print_banner();

    let mut target_addr_str: Option<String> = None;
    let mut file_paths: Vec<PathBuf> = Vec::new();

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--peer" | "-p" => {
                if i + 1 < args.len() {
                    target_addr_str = Some(args[i + 1].clone());
                    i += 1;
                }
            }
            "--files" | "-f" => {
                i += 1;
                while i < args.len() && !args[i].starts_with('-') {
                    file_paths.push(PathBuf::from(&args[i]));
                    i += 1;
                }
                continue;
            }
            _ => {}
        }
        i += 1;
    }

    let Some(target_addr_str) = target_addr_str else {
        eprintln!("[!] Missing required parameter: --peer <IP:PORT>");
        print_usage();
        return;
    };

    if file_paths.is_empty() {
        eprintln!("[!] Missing required parameter: --files <PATH...>");
        print_usage();
        return;
    }

    let target_addr: SocketAddr = match target_addr_str.parse() {
        Ok(addr) => addr,
        Err(e) => {
            eprintln!("[!] Invalid target address '{target_addr_str}': {e}");
            return;
        }
    };

    // Expand directories and files
    let mut files_to_send: Vec<(String, PathBuf)> = Vec::new();
    for p in file_paths {
        if p.is_dir() {
            collect_directory_files(&p, &p, &mut files_to_send);
        } else if p.is_file() {
            let rel_name = p
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            files_to_send.push((rel_name, p));
        } else {
            eprintln!("[!] Warning: Path does not exist: {}", p.display());
        }
    }

    if files_to_send.is_empty() {
        eprintln!("[!] No valid files found to send.");
        return;
    }

    println!("[*] Target Peer: {}", target_addr);
    println!("[*] Files queued for transfer: {}", files_to_send.len());
    for (rel, disk) in &files_to_send {
        let size = fs::metadata(disk).map_or(0, |m| m.len());
        println!("    • {} ({} bytes)", rel, size);
    }

    let config = ControllerConfig::new(
        String::from("cli-sender"),
        String::from("FastDrop CLI Sender"),
        DeviceType::Desktop,
        std::env::temp_dir(),
    );
    let controller = FastDropController::new(config, [88_u8; 32]);

    println!("\n[*] Connecting to target peer over TCP...");
    let start_time = Instant::now();

    match controller.send_files(target_addr, &files_to_send) {
        Ok(()) => {
            let elapsed = start_time.elapsed().as_secs_f64();
            let snap = controller.progress_snapshot();
            let mb = snap.total_bytes as f64 / (1024.0 * 1024.0);
            let mbps = if elapsed > 0.0 { mb / elapsed } else { 0.0 };

            println!("\n================================================");
            println!(" [✓] BATCH TRANSFER COMPLETED SUCCESSFULLY!");
            println!(
                " Total Transferred: {} bytes ({:.2} MB)",
                snap.total_bytes, mb
            );
            println!(" Total Files:       {}", files_to_send.len());
            println!(" Elapsed Time:      {:.2}s ({:.2} MB/s)", elapsed, mbps);
            println!(" Receiver Verified: ✓");
            println!("================================================\n");
        }
        Err(e) => {
            eprintln!("\n[!] Transfer failed: {e}");
        }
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
                    let rel_str = rel.to_string_lossy().replace('\\', "/");
                    out.push((rel_str, path));
                }
            }
        }
    }
}

// ----------------------------------------------------------------------------
// DISCOVER COMMAND
// ----------------------------------------------------------------------------

fn run_discover(args: &[String]) {
    print_banner();

    let mut timeout_secs = 5_u64;
    if args.len() >= 2 && (args[0] == "--timeout" || args[0] == "-t") {
        if let Ok(s) = args[1].parse::<u64>() {
            timeout_secs = s;
        }
    }

    println!("[*] Listening for UDP discovery beacons (Port 42425)...");
    println!("[*] Scanning for {timeout_secs} seconds...\n");

    let config = ControllerConfig::new(
        String::from("scanner"),
        String::from("FastDrop Scanner"),
        DeviceType::Desktop,
        std::env::temp_dir(),
    );
    let controller = FastDropController::new(config, [12_u8; 32]);
    controller.start_discovery();

    let start = Instant::now();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();

    while start.elapsed() < Duration::from_secs(timeout_secs) {
        let peers = controller.active_peers(Duration::from_secs(10));
        for p in peers {
            if seen.insert(p.peer_id.clone()) {
                println!("  [FOUND] Nearby Device:");
                println!("          • Name:      {}", p.display_name);
                println!("          • ID:        {}", p.peer_id);
                println!("          • Type:      {:?}", p.device_type);
                println!("          • Endpoints: {:?}", p.addresses);
                println!();
            }
        }
        thread::sleep(Duration::from_millis(200));
    }

    controller.stop_discovery();
    println!(
        "[*] Discovery scan complete. Found {} device(s).",
        seen.len()
    );
}

// ----------------------------------------------------------------------------
// BENCHMARK COMMAND
// ----------------------------------------------------------------------------

fn run_benchmark(args: &[String]) {
    print_banner();

    let mut size_mb = 100_usize;
    if args.len() >= 2 && (args[0] == "--size-mb" || args[0] == "-s") {
        if let Ok(s) = args[1].parse::<usize>() {
            size_mb = s;
        }
    }

    let temp_root = std::env::temp_dir().join("fastdrop_bench_root");
    let _ = fs::remove_dir_all(&temp_root);
    let rx_dir = temp_root.join("rx");
    let tx_dir = temp_root.join("tx");
    fs::create_dir_all(&rx_dir).expect("create rx");
    fs::create_dir_all(&tx_dir).expect("create tx");

    println!("[*] FASTDROP LOCAL STREAMING BENCHMARK");
    println!("[*] Generating {size_mb} MB synthetic test file on disk...");

    let test_file = tx_dir.join("benchmark.bin");
    let chunk_pattern = vec![0xAA_u8; 1024 * 1024]; // 1 MB buffer
    {
        use std::io::Write;
        let mut f = fs::File::create(&test_file).expect("create bench file");
        for _ in 0..size_mb {
            f.write_all(&chunk_pattern).expect("write bench chunk");
        }
    }
    println!(
        "[✓] Test file created: {} ({} MB)",
        test_file.display(),
        size_mb
    );

    let rx_port = 42498_u16;
    let mut rx_config = ControllerConfig::new(
        String::from("bench-rx"),
        String::from("Benchmark Receiver"),
        DeviceType::Desktop,
        &rx_dir,
    );
    rx_config.tcp_port = rx_port;
    let rx_ctrl = Arc::new(FastDropController::new(rx_config, [1_u8; 32]));
    rx_ctrl.start_receiver().expect("start rx");

    let rx_clone = Arc::clone(&rx_ctrl);
    let approver = thread::spawn(move || {
        for _ in 0..100 {
            if rx_clone.current_state() == SessionState::Authenticating {
                rx_clone.accept_pair();
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
    });

    let tx_config = ControllerConfig::new(
        String::from("bench-tx"),
        String::from("Benchmark Sender"),
        DeviceType::Desktop,
        &tx_dir,
    );
    let tx_ctrl = FastDropController::new(tx_config, [2_u8; 32]);

    println!("[*] Starting TCP transfer stream across loopback socket...");
    let start_instant = Instant::now();
    let target: SocketAddr = format!("127.0.0.1:{rx_port}").parse().expect("parse addr");
    let batch = vec![(String::from("bench/benchmark.bin"), test_file)];

    tx_ctrl.send_files(target, &batch).expect("transfer");
    approver.join().expect("join approver");
    thread::sleep(Duration::from_millis(100));

    let duration = start_instant.elapsed().as_secs_f64();
    let throughput_mb_s = size_mb as f64 / duration;

    println!("\n================================================");
    println!(" BENCHMARK RESULTS:");
    println!(" Transferred:   {} MB", size_mb);
    println!(" Elapsed Time:  {:.3} seconds", duration);
    println!(
        " Throughput:    {:.2} MB/s ({:.2} Mbps)",
        throughput_mb_s,
        throughput_mb_s * 8.0
    );
    println!(" Verified:      ✓ (SHA-256 integrity match)");
    println!("================================================\n");

    rx_ctrl.stop_receiver();
    let _ = fs::remove_dir_all(&temp_root);
}
