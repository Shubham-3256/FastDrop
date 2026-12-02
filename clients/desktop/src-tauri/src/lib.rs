#![forbid(unsafe_code)]
#![allow(
    clippy::needless_pass_by_value,
    clippy::too_many_lines,
    clippy::uninlined_format_args,
    clippy::expect_used
)]

use fastdrop_core::{
    AppSettingsRecord, BrowserGatewayStatus, ControllerConfig, DeviceType, DuplicatePolicy,
    FastDropController, GatewaySharedFile, LocalDeviceSummary, NetworkDiagnosticsReport,
    NetworkInterfaceInfo, PeerInfo, TransferEvent, TransferHistoryRecord, TransferProgressSnapshot,
    TransferState, TrustedDeviceRecord,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
#[cfg(not(target_os = "android"))]
use std::time::Duration;
use tauri::{Emitter, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectedFileDto {
    pub relative_name: String,
    pub absolute_path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiTransferEvent {
    pub kind: String,
    pub transfer_id: String,
    pub is_sender: bool,
    pub state: Option<TransferState>,
    pub peer_name: Option<String>,
    pub sas_code: Option<String>,
    pub error: Option<String>,
    pub current_file: Option<String>,
    pub file_index: Option<usize>,
    pub total_files: Option<usize>,
    pub bytes_transferred: Option<u64>,
    pub total_bytes: Option<u64>,
    pub speed_mbps: Option<f64>,
    pub eta_seconds: Option<u64>,
    pub sender_device_id: Option<String>,
    pub sender_fingerprint: Option<String>,
    pub saved_path: Option<String>,
}

pub struct AppState {
    pub controller: Arc<FastDropController>,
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

#[tauri::command]
fn get_device_info(state: State<'_, AppState>) -> LocalDeviceSummary {
    state.controller.local_device_summary()
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> AppSettingsRecord {
    state.controller.settings()
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn update_settings(
    state: State<'_, AppState>,
    alias: String,
    download_dir: String,
    theme: String,
    transfer_port: u16,
    discovery_port: u16,
    requires_approval: bool,
    duplicate_policy: DuplicatePolicy,
    browser_gateway_enabled: bool,
    transfer_protocol: Option<fastdrop_protocol::TransferProtocolMode>,
) -> Result<AppSettingsRecord, String> {
    let next = AppSettingsRecord {
        alias,
        download_dir,
        theme,
        transfer_port,
        discovery_port,
        requires_approval,
        duplicate_policy,
        browser_gateway_enabled,
        transfer_protocol: transfer_protocol.unwrap_or_default(),
    };
    state.controller.update_settings(next.clone())?;
    Ok(next)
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
            sync_gateway_queue(&state.controller, &queue);
        }
        Ok(dtos)
    }
    #[cfg(target_os = "android")]
    {
        let _ = state;
        Err(String::from(
            "Use mobile file selector (content URI staging) on Android.",
        ))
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
            let folder_name = folder_path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            let mut collected = Vec::new();
            collect_directory_files(&folder_path, &folder_path, &mut collected);
            let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
            for (rel, disk) in collected {
                let prefixed = if folder_name.is_empty() {
                    rel
                } else {
                    format!("{folder_name}/{rel}")
                };
                let size = fs::metadata(&disk).map_or(0, |m| m.len());
                queue.push((prefixed.clone(), disk.clone()));
                dtos.push(SelectedFileDto {
                    relative_name: prefixed,
                    absolute_path: disk.display().to_string(),
                    size_bytes: size,
                });
            }
            sync_gateway_queue(&state.controller, &queue);
        }
        Ok(dtos)
    }
    #[cfg(target_os = "android")]
    {
        let _ = state;
        Err(String::from("Folder picker requires Android SAF adapter."))
    }
}

#[tauri::command]
fn pick_download_folder(state: State<'_, AppState>) -> Option<String> {
    #[cfg(not(target_os = "android"))]
    {
        let _ = state;
        rfd::FileDialog::new()
            .set_title("Select Download Folder")
            .pick_folder()
            .map(|p| p.display().to_string())
    }
    #[cfg(target_os = "android")]
    {
        let _ = state;
        None
    }
}

#[tauri::command]
fn add_paths_to_queue(
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> Result<Vec<SelectedFileDto>, String> {
    let mut dtos = Vec::new();
    let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
    for raw in paths {
        let p = PathBuf::from(&raw);
        if p.is_file() {
            let size = fs::metadata(&p).map_or(0, |m| m.len());
            let name = p
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            queue.push((name.clone(), p.clone()));
            dtos.push(SelectedFileDto {
                relative_name: name,
                absolute_path: p.display().to_string(),
                size_bytes: size,
            });
        } else {
            #[cfg(not(target_os = "android"))]
            if p.is_dir() {
                let base_name = p
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();
                let mut collected = Vec::new();
                collect_directory_files(&p, &p, &mut collected);
                for (rel, disk) in collected {
                    let prefixed = if base_name.is_empty() {
                        rel
                    } else {
                        format!("{base_name}/{rel}")
                    };
                    let size = fs::metadata(&disk).map_or(0, |m| m.len());
                    queue.push((prefixed.clone(), disk.clone()));
                    dtos.push(SelectedFileDto {
                        relative_name: prefixed,
                        absolute_path: disk.display().to_string(),
                        size_bytes: size,
                    });
                }
            }
        }
    }
    sync_gateway_queue(&state.controller, &queue);
    Ok(dtos)
}

#[tauri::command]
fn remove_selected_file(state: State<'_, AppState>, index: usize) -> Result<(), String> {
    let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
    if index < queue.len() {
        queue.remove(index);
    }
    sync_gateway_queue(&state.controller, &queue);
    Ok(())
}

#[tauri::command]
fn clear_selected_files(state: State<'_, AppState>) -> Result<(), String> {
    let mut queue = state.selected_files.lock().map_err(|e| e.to_string())?;
    queue.clear();
    sync_gateway_queue(&state.controller, &queue);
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
fn start_discovery(state: State<'_, AppState>) -> Result<(), String> {
    state.controller.start_discovery()
}

#[tauri::command]
fn refresh_discovery(state: State<'_, AppState>) {
    state.controller.refresh_discovery();
}

#[tauri::command]
fn stop_discovery(state: State<'_, AppState>) {
    state.controller.stop_discovery();
}

#[tauri::command]
fn get_discovered_peers(state: State<'_, AppState>) -> Vec<PeerInfo> {
    state.controller.active_peers()
}

#[tauri::command]
fn probe_manual_peer(state: State<'_, AppState>, ip_or_addr: String) -> Result<PeerInfo, String> {
    state.controller.probe_and_add_peer(&ip_or_addr)
}

#[tauri::command]
fn accept_offer(state: State<'_, AppState>, transfer_id: String) -> Result<(), String> {
    state.controller.accept_offer(&transfer_id)
}

#[tauri::command]
fn reject_offer(state: State<'_, AppState>, transfer_id: String) -> Result<(), String> {
    state.controller.reject_offer(&transfer_id)
}

#[tauri::command]
fn send_to_peer(
    state: State<'_, AppState>,
    target_addr: String,
    expected_fingerprint: Option<String>,
    peer_name: Option<String>,
) -> Result<(), String> {
    let target: SocketAddr = target_addr
        .parse()
        .map_err(|e: std::net::AddrParseError| e.to_string())?;
    let files = state
        .selected_files
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    if files.is_empty() {
        return Err(String::from("No files selected to send"));
    }
    let controller = Arc::clone(&state.controller);
    std::thread::spawn(move || {
        let _ = controller.send_files(
            target,
            expected_fingerprint.as_deref(),
            peer_name.as_deref(),
            &files,
        );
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
fn cancel_transfer(state: State<'_, AppState>, transfer_id: Option<String>) {
    state.controller.cancel_transfer(transfer_id.as_deref());
}

#[tauri::command]
fn dismiss_transfer(state: State<'_, AppState>) {
    state.controller.dismiss_transfer();
}

#[tauri::command]
fn get_transfer_status(state: State<'_, AppState>) -> TransferProgressSnapshot {
    state.controller.progress_snapshot()
}

#[tauri::command]
fn list_trusted_devices(state: State<'_, AppState>) -> Vec<TrustedDeviceRecord> {
    state.controller.list_trusted_devices()
}

#[tauri::command]
fn trust_device(
    state: State<'_, AppState>,
    device_id: String,
    alias: String,
    platform: DeviceType,
    fingerprint: String,
) -> Result<(), String> {
    state
        .controller
        .trust_device(device_id, alias, platform, fingerprint)
}

#[tauri::command]
fn revoke_trusted_device(state: State<'_, AppState>, device_id: String) -> Result<(), String> {
    state.controller.revoke_trusted_device(&device_id)
}

#[tauri::command]
fn list_transfer_history(state: State<'_, AppState>) -> Vec<TransferHistoryRecord> {
    state.controller.list_transfer_history()
}

#[tauri::command]
fn clear_transfer_history(state: State<'_, AppState>) -> Result<(), String> {
    state.controller.clear_transfer_history()
}

#[tauri::command]
fn delete_history_entry(state: State<'_, AppState>, transfer_id: String) -> Result<(), String> {
    state.controller.delete_transfer_history_entry(&transfer_id)
}

#[tauri::command]
fn open_file_path(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err(String::from("File no longer exists at that location."));
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&p)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&p)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&p)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "android")]
    {
        Err(String::from("Use Downloads folder on Android."))
    }
}

#[tauri::command]
fn open_containing_folder(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let target = p.parent().unwrap_or(&p);
    if !target.exists() {
        return Err(String::from("Containing folder does not exist."));
    }
    #[cfg(target_os = "windows")]
    {
        if p.exists() {
            std::process::Command::new("explorer")
                .arg(format!("/select,{}", p.display()))
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            std::process::Command::new("explorer")
                .arg(target)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(&p)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "android")]
    {
        Err(String::from("Use Downloads folder on Android."))
    }
}

#[tauri::command]
fn get_diagnostics(state: State<'_, AppState>) -> NetworkDiagnosticsReport {
    state.controller.diagnostics_report()
}

#[tauri::command]
fn get_gateway_status(state: State<'_, AppState>) -> BrowserGatewayStatus {
    state.controller.gateway_status()
}

#[tauri::command]
fn get_active_interfaces(state: State<'_, AppState>) -> Vec<NetworkInterfaceInfo> {
    state.controller.active_interfaces()
}

#[tauri::command]
fn open_download_folder(state: State<'_, AppState>) {
    let dl = state.controller.settings().download_dir;
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(&dl).spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(&dl).spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(&dl).spawn();
    }
    #[cfg(target_os = "android")]
    {
        let _ = dl;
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

#[cfg(not(target_os = "android"))]
fn acquire_single_instance_lock() -> Option<std::net::TcpListener> {
    if let Ok(listener) = std::net::TcpListener::bind("127.0.0.1:42429") {
        let _ = listener.set_nonblocking(true);
        Some(listener)
    } else {
        if let Ok(mut stream) = std::net::TcpStream::connect("127.0.0.1:42429") {
            use std::io::Write;
            let _ = stream.write_all(b"FOCUS\n");
            let _ = stream.flush();
        }
        None
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
#[allow(clippy::missing_panics_doc)]
pub fn run() {
    #[cfg(not(target_os = "android"))]
    let Some(lock_listener) = acquire_single_instance_lock() else {
        return;
    };

    let builder = tauri::Builder::default();

    builder
        .setup(move |app| {
            let preferred_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("FastDropData"));
            let data_dir = if fs::create_dir_all(&preferred_data_dir).is_ok() {
                preferred_data_dir
            } else {
                let fallback = std::env::temp_dir().join("FastDropData");
                let _ = fs::create_dir_all(&fallback);
                fallback
            };
            let download_dir = dirs_fallback_download_dir(&data_dir);
            let _ = fs::create_dir_all(&download_dir);

            let default_alias = default_device_alias();
            let cfg = ControllerConfig::new(
                data_dir,
                download_dir,
                default_alias,
                DeviceType::current_os(),
            );

            let controller = Arc::new(
                FastDropController::new(cfg).expect("Failed initializing FastDrop core engine"),
            );
            if let Err(e) = controller.start_services() {
                tracing::warn!("FastDrop services startup warning: {e}");
            }

            // Forward Rust engine transfer events to Tauri frontend
            let app_handle_ev = app.handle().clone();
            let mut ev_rx = controller.subscribe_events();
            std::thread::spawn(move || loop {
                match ev_rx.blocking_recv() {
                    Ok(ev) => {
                        let dto = map_transfer_event(ev);
                        let _ = app_handle_ev.emit("fastdrop://transfer-event", dto);
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {}
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            });

            // Forward peer updates to Tauri frontend
            let app_handle_peers = app.handle().clone();
            let mut peers_rx = controller.subscribe_peers();
            std::thread::spawn(move || loop {
                match peers_rx.blocking_recv() {
                    Ok(peers) => {
                        let _ = app_handle_peers.emit("fastdrop://peers-updated", peers);
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {}
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            });

            #[cfg(not(target_os = "android"))]
            {
                let app_handle = app.handle().clone();
                std::thread::spawn(move || loop {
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
                        Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {}
                        Err(_) => break,
                    }
                });
            }

            app.manage(AppState {
                controller,
                selected_files: Mutex::new(Vec::new()),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_device_info,
            get_settings,
            update_settings,
            pick_files,
            pick_folder,
            pick_download_folder,
            add_paths_to_queue,
            remove_selected_file,
            clear_selected_files,
            get_selected_files,
            start_discovery,
            refresh_discovery,
            stop_discovery,
            get_discovered_peers,
            probe_manual_peer,
            accept_offer,
            reject_offer,
            send_to_peer,
            pause_transfer,
            resume_transfer,
            cancel_transfer,
            dismiss_transfer,
            get_transfer_status,
            list_trusted_devices,
            trust_device,
            revoke_trusted_device,
            list_transfer_history,
            clear_transfer_history,
            delete_history_entry,
            open_file_path,
            open_containing_folder,
            get_diagnostics,
            get_gateway_status,
            get_active_interfaces,
            open_download_folder,
            open_wifi_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn map_transfer_event(ev: TransferEvent) -> UiTransferEvent {
    match ev {
        TransferEvent::StateChanged {
            transfer_id,
            is_sender,
            state,
            peer_name,
            sas_code,
            error,
        } => UiTransferEvent {
            kind: String::from("state_changed"),
            transfer_id,
            is_sender,
            state: Some(state),
            peer_name: Some(peer_name),
            sas_code,
            error,
            current_file: None,
            file_index: None,
            total_files: None,
            bytes_transferred: None,
            total_bytes: None,
            speed_mbps: None,
            eta_seconds: None,
            sender_device_id: None,
            sender_fingerprint: None,
            saved_path: None,
        },
        TransferEvent::IncomingOffer {
            transfer_id,
            sender_device_id,
            sender_alias,
            sender_fingerprint,
            total_bytes,
            file_count,
            files,
            ..
        } => UiTransferEvent {
            kind: String::from("incoming_offer"),
            transfer_id,
            is_sender: false,
            state: Some(TransferState::AwaitingAcceptance),
            peer_name: Some(sender_alias),
            sas_code: None,
            error: None,
            current_file: files.first().map(|f| f.relative_path.clone()),
            file_index: Some(0),
            total_files: Some(file_count),
            bytes_transferred: Some(0),
            total_bytes: Some(total_bytes),
            speed_mbps: Some(0.0),
            eta_seconds: Some(0),
            sender_device_id: Some(sender_device_id),
            sender_fingerprint: Some(sender_fingerprint),
            saved_path: None,
        },
        TransferEvent::Progress {
            transfer_id,
            is_sender,
            current_file,
            file_index,
            total_files,
            bytes_transferred,
            total_bytes,
            speed_bytes_per_sec,
            eta_seconds,
        } => UiTransferEvent {
            kind: String::from("progress"),
            transfer_id,
            is_sender,
            state: Some(TransferState::Transferring),
            peer_name: None,
            sas_code: None,
            error: None,
            current_file: Some(current_file),
            file_index: Some(file_index),
            total_files: Some(total_files),
            bytes_transferred: Some(bytes_transferred),
            total_bytes: Some(total_bytes),
            speed_mbps: Some(speed_bytes_per_sec / (1024.0 * 1024.0)),
            eta_seconds: Some(eta_seconds),
            sender_device_id: None,
            sender_fingerprint: None,
            saved_path: None,
        },
        TransferEvent::FileCompleted {
            transfer_id,
            is_sender,
            relative_path,
            size_bytes,
            saved_path,
            ..
        } => UiTransferEvent {
            kind: String::from("file_completed"),
            transfer_id,
            is_sender,
            state: None,
            peer_name: None,
            sas_code: None,
            error: None,
            current_file: Some(relative_path),
            file_index: None,
            total_files: None,
            bytes_transferred: Some(size_bytes),
            total_bytes: Some(size_bytes),
            speed_mbps: None,
            eta_seconds: None,
            sender_device_id: None,
            sender_fingerprint: None,
            saved_path,
        },
    }
}

fn default_device_alias() -> String {
    if let Ok(name) = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")) {
        if !name.trim().is_empty() {
            return name;
        }
    }
    #[cfg(target_os = "android")]
    {
        return String::from("Android Device");
    }
    #[cfg(not(target_os = "android"))]
    {
        String::from("FastDrop Desktop")
    }
}

fn sync_gateway_queue(controller: &FastDropController, queue: &[(String, PathBuf)]) {
    let shared: Vec<GatewaySharedFile> = queue
        .iter()
        .enumerate()
        .map(|(i, (rel, disk))| GatewaySharedFile {
            file_id: format!("f_{i}"),
            name: rel.clone(),
            size_bytes: fs::metadata(disk).map_or(0, |m| m.len()),
            disk_path: disk.clone(),
        })
        .collect();
    controller.set_gateway_shared_files(shared);
}

fn dirs_fallback_download_dir(data_dir: &Path) -> PathBuf {
    #[cfg(target_os = "android")]
    {
        return data_dir.join("Received");
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = data_dir;
        if let Some(user_home) =
            std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))
        {
            return PathBuf::from(user_home).join("Downloads").join("FastDrop");
        }
        std::env::temp_dir().join("FastDropDownloads")
    }
}
