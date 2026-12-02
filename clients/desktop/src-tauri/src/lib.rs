#![forbid(unsafe_code)]
#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::needless_pass_by_value,
    clippy::too_many_lines,
    clippy::uninlined_format_args,
    clippy::unnecessary_wraps,
    clippy::missing_panics_doc,
    clippy::expect_used
)]

use fastdrop_core::{
    ControllerConfig, DeviceType, FastDropController, SessionState, TransferProgressSnapshot,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{Manager, State};

#[cfg(not(target_os = "android"))]
mod embedded_server;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceInfoDto {
    pub device_id: String,
    pub device_name: String,
    pub device_type: String,
    pub download_dir: String,
    pub tcp_port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelectedFileDto {
    pub relative_name: String,
    pub absolute_path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeerDto {
    pub peer_id: String,
    pub display_name: String,
    pub device_type: String,
    pub addresses: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferStatusDto {
    pub state: String,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
    pub speed_mbps: f64,
    pub eta_seconds: u64,
    pub sas_code: Option<String>,
    pub remote_peer_name: Option<String>,
    pub current_file: String,
    pub file_index: u32,
    pub total_files: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInfoDto {
    pub primary_ip: String,
    pub direct_url: String,
    pub mdns_url: String,
    pub port: u16,
    pub is_hotspot: bool,
    pub hotspot_type: Option<String>,
}

pub struct AppState {
    pub controller: Arc<FastDropController>,
    pub download_dir: PathBuf,
    pub device_name: Mutex<String>,
    pub selected_files: Mutex<Vec<(String, PathBuf)>>,
}

#[cfg(not(target_os = "android"))]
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
// TAURI COMMANDS
// ----------------------------------------------------------------------------

#[tauri::command]
fn get_device_info(state: State<'_, AppState>) -> DeviceInfoDto {
    let dev_name = state
        .device_name
        .lock()
        .map_or_else(|_| "FastDrop Desktop".to_string(), |g| g.clone());

    DeviceInfoDto {
        device_id: state.controller.config().device_id.clone(),
        device_name: dev_name,
        device_type: "Desktop".to_string(),
        download_dir: state.download_dir.display().to_string(),
        tcp_port: state.controller.config().tcp_port,
    }
}

fn detect_primary_ip() -> String {
    // 1. Probe local gateway or common routing probe
    for probe in &["172.20.10.1:80", "192.168.43.1:80", "192.168.1.1:80", "192.168.0.1:80", "10.0.0.1:80", "8.8.8.8:80"] {
        if let Ok(socket) = std::net::UdpSocket::bind("0.0.0.0:0") {
            if socket.connect(probe).is_ok() {
                if let Ok(addr) = socket.local_addr() {
                    let ip = addr.ip().to_string();
                    if ip != "0.0.0.0" && ip != "127.0.0.1" && !ip.starts_with("169.254.") {
                        return ip;
                    }
                }
            }
        }
    }

    // 2. Resolve local hostname
    if let Ok(hostname) = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")) {
        use std::net::ToSocketAddrs;
        if let Ok(addrs) = format!("{hostname}:0").to_socket_addrs() {
            for addr in addrs {
                if let std::net::SocketAddr::V4(v4) = addr {
                    let ip = v4.ip().to_string();
                    if !ip.starts_with("127.") && !ip.starts_with("169.254.") {
                        return ip;
                    }
                }
            }
        }
    }

    "127.0.0.1".to_string()
}

#[tauri::command]
fn get_network_info() -> NetworkInfoDto {
    let primary_ip = detect_primary_ip();

    let hostname = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "fastdrop-desktop".to_string())
        .to_lowercase();

    let is_hotspot = primary_ip.starts_with("172.20.10.") || primary_ip.starts_with("192.168.43.");
    let hotspot_type = if primary_ip.starts_with("172.20.10.") {
        Some("iPhone Personal Hotspot".to_string())
    } else if primary_ip.starts_with("192.168.43.") {
        Some("Android Mobile Hotspot".to_string())
    } else if is_hotspot {
        Some("Mobile Hotspot".to_string())
    } else {
        None
    };

    let port = 8080;
    NetworkInfoDto {
        direct_url: format!("http://{primary_ip}:{port}"),
        mdns_url: format!("http://{hostname}.local:{port}"),
        primary_ip,
        port,
        is_hotspot,
        hotspot_type,
    }
}

#[tauri::command]
fn set_device_name(state: State<'_, AppState>, name: String) -> Result<(), String> {
    let mut g = state.device_name.lock().map_err(|e| e.to_string())?;
    *g = name;
    Ok(())
}

#[tauri::command]
fn pick_files(state: State<'_, AppState>) -> Result<Vec<SelectedFileDto>, String> {
    #[cfg(not(target_os = "android"))]
    {
        let picked = rfd::FileDialog::new()
            .set_title("Select Files to Send")
            .pick_files();

        let mut dtos = Vec::new();
        if let Some(paths) = picked {
            let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
            for path in paths {
                if path.is_file() {
                    let size = fs::metadata(&path).map_or(0, |m| m.len());
                    let name = path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    queue.push((name.clone(), path.clone()));
                    dtos.push(SelectedFileDto {
                        relative_name: name,
                        absolute_path: path.display().to_string(),
                        size_bytes: size,
                    });
                }
            }
        }
        Ok(dtos)
    }
    #[cfg(target_os = "android")]
    {
        let _ = state;
        Ok(Vec::new())
    }
}

#[tauri::command]
fn pick_folder(state: State<'_, AppState>) -> Result<Vec<SelectedFileDto>, String> {
    #[cfg(not(target_os = "android"))]
    {
        let folder = rfd::FileDialog::new()
            .set_title("Select Folder to Send")
            .pick_folder();

        let mut dtos = Vec::new();
        if let Some(folder_path) = folder {
            let mut collected = Vec::new();
            collect_directory_files(&folder_path, &folder_path, &mut collected);
            let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
            for (rel, disk) in collected {
                let size = fs::metadata(&disk).map_or(0, |m| m.len());
                queue.push((rel.clone(), disk.clone()));
                dtos.push(SelectedFileDto {
                    relative_name: rel,
                    absolute_path: disk.display().to_string(),
                    size_bytes: size,
                });
            }
        }
        Ok(dtos)
    }
    #[cfg(target_os = "android")]
    {
        let _ = state;
        Ok(Vec::new())
    }
}

#[tauri::command]
fn clear_selected_files(state: State<'_, AppState>) -> Result<(), String> {
    let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
    queue.clear();
    Ok(())
}

#[tauri::command]
fn get_selected_files(state: State<'_, AppState>) -> Result<Vec<SelectedFileDto>, String> {
    let queue = state.selected_files.lock().map_err(|e| e.to_string())?;
    let mut dtos = Vec::new();
    for (rel, disk) in queue.iter() {
        let size = fs::metadata(disk).map_or(0, |m| m.len());
        dtos.push(SelectedFileDto {
            relative_name: rel.clone(),
            absolute_path: disk.display().to_string(),
            size_bytes: size,
        });
    }
    Ok(dtos)
}

#[tauri::command]
fn start_discovery(state: State<'_, AppState>) {
    state.controller.start_discovery();
}

#[tauri::command]
fn stop_discovery(state: State<'_, AppState>) {
    state.controller.stop_discovery();
}

#[tauri::command]
fn get_discovered_peers(state: State<'_, AppState>) -> Vec<PeerDto> {
    state
        .controller
        .active_peers(Duration::from_secs(10))
        .into_iter()
        .map(|p| PeerDto {
            peer_id: p.peer_id,
            display_name: p.display_name,
            device_type: format!("{:?}", p.device_type),
            addresses: p.addresses,
        })
        .collect()
}

#[tauri::command]
fn start_receiver(state: State<'_, AppState>) -> Result<(), String> {
    state.controller.start_receiver()
}

#[tauri::command]
fn stop_receiver(state: State<'_, AppState>) {
    state.controller.stop_receiver();
}

#[tauri::command]
fn accept_pairing(state: State<'_, AppState>) {
    state.controller.accept_pair();
}

#[tauri::command]
fn reject_pairing(state: State<'_, AppState>) {
    state.controller.reject_pair();
}

#[tauri::command]
fn send_to_peer(state: State<'_, AppState>, target_addr: String) -> Result<(), String> {
    let target: SocketAddr = target_addr
        .parse()
        .map_err(|e: std::net::AddrParseError| e.to_string())?;
    let files = state
        .selected_files
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    if files.is_empty() {
        return Err("No files selected to send".to_string());
    }
    let controller = Arc::clone(&state.controller);
    thread::spawn(move || {
        let _ = controller.send_files(target, &files);
    });
    Ok(())
}

#[tauri::command]
fn pause_transfer(state: State<'_, AppState>) {
    state.controller.pause_transfer();
}

#[tauri::command]
fn resume_transfer(state: State<'_, AppState>) {
    state.controller.resume_transfer();
}

#[tauri::command]
fn cancel_transfer(state: State<'_, AppState>) {
    state.controller.cancel_transfer();
}

#[tauri::command]
fn get_transfer_status(state: State<'_, AppState>) -> TransferStatusDto {
    let snap: TransferProgressSnapshot = state.controller.progress_snapshot();
    let state_str = match snap.state {
        SessionState::Idle => "Idle",
        SessionState::Discovering => "Discovering",
        SessionState::Pairing => "Pairing",
        SessionState::Authenticating => "Authenticating",
        SessionState::Negotiating => "Negotiating",
        SessionState::Ready => "Ready",
        SessionState::Transferring => "Transferring",
        SessionState::Paused => "Paused",
        SessionState::Verifying => "Verifying",
        SessionState::Completed => "Completed",
        SessionState::Failed(_) => "Failed",
    };

    TransferStatusDto {
        state: state_str.to_string(),
        bytes_transferred: snap.bytes_transferred,
        total_bytes: snap.total_bytes,
        speed_mbps: snap.speed_mbps,
        eta_seconds: snap.eta_seconds,
        sas_code: snap.sas_code,
        remote_peer_name: snap.remote_peer_name,
        current_file: snap.current_file,
        file_index: snap.file_index,
        total_files: snap.total_files,
    }
}

#[tauri::command]
fn open_download_folder(state: State<'_, AppState>) -> Result<(), String> {
    let _ = &state;
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(&state.download_dir)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg(&state.download_dir)
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(&state.download_dir)
            .spawn();
    }
    Ok(())
}

// ----------------------------------------------------------------------------
// TAURI ENTRY POINT & SINGLE-INSTANCE MANAGEMENT
// ----------------------------------------------------------------------------

#[cfg(not(target_os = "android"))]
fn acquire_single_instance_lock() -> Option<std::net::TcpListener> {
    match std::net::TcpListener::bind("127.0.0.1:42429") {
        Ok(listener) => {
            let _ = listener.set_nonblocking(true);
            Some(listener)
        }
        Err(_) => {
            // An existing FastDrop process is already active!
            // Send focus signal to bring existing window to front, then cleanly exit
            // so WebView2 does not throw 0x800700AA "resource in use".
            if let Ok(mut stream) = std::net::TcpStream::connect("127.0.0.1:42429") {
                use std::io::Write;
                let _ = stream.write_all(b"FOCUS\n");
                let _ = stream.flush();
            }
            None
        }
    }
}

#[tauri::command]
fn open_wifi_settings() {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let _ = std::process::Command::new("cmd")
            .args(["/c", "start", "ms-settings:network-wifi"])
            .creation_flags(0x0800_0000)
            .spawn();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(not(target_os = "android"))]
    let lock_listener = match acquire_single_instance_lock() {
        Some(listener) => listener,
        None => return, // cleanly exit duplicate instance without WebView2 collision
    };

    let download_dir = dirs_fallback_download_dir();
    let _ = fs::create_dir_all(&download_dir);

    // Start 100% Pure Rust embedded HTTP server for zero-install mobile peer connectivity
    #[cfg(not(target_os = "android"))]
    embedded_server::start_embedded_server(download_dir.clone(), 8080);

    let device_id = format!("desktop-{}", std::process::id());
    let device_name = "FastDrop Desktop".to_string();

    let mut config = ControllerConfig::new(
        device_id,
        device_name.clone(),
        DeviceType::Desktop,
        &download_dir,
    );
    config.tcp_port = 42426;

    let controller = Arc::new(FastDropController::new(config, [99_u8; 32]));

    let app_state = AppState {
        controller,
        download_dir,
        device_name: Mutex::new(device_name),
        selected_files: Mutex::new(Vec::new()),
    };

    let builder = tauri::Builder::default();

    #[cfg(not(target_os = "android"))]
    let builder = builder.setup(move |app| {
        let app_handle = app.handle().clone();
        std::thread::spawn(move || {
            loop {
                std::thread::sleep(Duration::from_millis(150));
                match lock_listener.accept() {
                    Ok((mut stream, _)) => {
                        use std::io::Read;
                        let mut buf = [0u8; 32];
                        let _ = stream.read(&mut buf);
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        // socket nonblocking wait
                    }
                    Err(_) => break,
                }
            }
        });
        Ok(())
    });

    builder
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            get_device_info,
            set_device_name,
            pick_files,
            pick_folder,
            clear_selected_files,
            get_selected_files,
            start_discovery,
            stop_discovery,
            get_discovered_peers,
            start_receiver,
            stop_receiver,
            accept_pairing,
            reject_pairing,
            send_to_peer,
            pause_transfer,
            resume_transfer,
            cancel_transfer,
            get_transfer_status,
            open_download_folder,
            get_network_info,
            open_wifi_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn dirs_fallback_download_dir() -> PathBuf {
    if let Some(user_home) = std::env::var_os("USERPROFILE") {
        let p = PathBuf::from(user_home).join("Downloads").join("FastDrop");
        return p;
    }
    if let Some(user_home) = std::env::var_os("HOME") {
        let p = PathBuf::from(user_home).join("Downloads").join("FastDrop");
        return p;
    }
    std::env::temp_dir().join("FastDropDownloads")
}
