#![forbid(unsafe_code)]
#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::needless_pass_by_value,
    clippy::too_many_lines,
    clippy::uninlined_format_args,
    clippy::unnecessary_wraps,
    clippy::missing_panics_doc
)]

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

// Embedded static web-client assets for 100% standalone binary execution
const INDEX_HTML: &str = include_str!("../../../../web-client/index.html");
const STYLES_CSS: &str = include_str!("../../../../web-client/styles.css");
const APP_JS: &str = include_str!("../../../../web-client/app.js");
const QRCODE_JS: &str = include_str!("../../../../web-client/qrcode.min.js");

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveReceiver {
    pub device_id: String,
    pub device_name: String,
    pub device_type: String,
    #[serde(default)]
    pub device_avatar: Option<String>,
    pub pin: String,
    #[serde(skip)]
    pub last_seen: Option<Instant>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredFileInfo {
    pub file_id: String,
    pub file_name: String,
    pub size: u64,
    pub file_path: String,
    pub sha256: String,
    pub mime_type: String,
}

pub struct ServerState {
    pub download_dir: PathBuf,
    pub active_receivers: Arc<Mutex<HashMap<String, ActiveReceiver>>>,
    pub room_subscribers: Arc<Mutex<HashMap<String, Vec<Sender<String>>>>>,
    pub file_store: Arc<Mutex<HashMap<String, StoredFileInfo>>>,
}

impl ServerState {
    pub fn new(download_dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(&download_dir);
        Self {
            download_dir,
            active_receivers: Arc::new(Mutex::new(HashMap::new())),
            room_subscribers: Arc::new(Mutex::new(HashMap::new())),
            file_store: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn broadcast(&self, room_pin: &str, payload: &serde_json::Value) {
        let msg = format!("data: {}\n\n", payload);
        let mut subs = match self.room_subscribers.lock() {
            Ok(s) => s,
            Err(_) => return,
        };

        if let Some(senders) = subs.get_mut(room_pin) {
            senders.retain(|tx| tx.send(msg.clone()).is_ok());
            if senders.is_empty() {
                subs.remove(room_pin);
            }
        }
    }
}

fn cors_headers() -> Vec<tiny_http::Header> {
    vec![
        tiny_http::Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap(),
        tiny_http::Header::from_bytes(
            &b"Access-Control-Allow-Methods"[..],
            &b"GET, POST, OPTIONS, HEAD"[..],
        )
        .unwrap(),
        tiny_http::Header::from_bytes(
            &b"Access-Control-Allow-Headers"[..],
            &b"Content-Type, X-Room-PIN"[..],
        )
        .unwrap(),
    ]
}

fn mime_for_file(filename: &str) -> &'static str {
    let lower = filename.to_lowercase();
    if lower.ends_with(".html") || lower.ends_with(".htm") {
        "text/html; charset=utf-8"
    } else if lower.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if lower.ends_with(".js") {
        "application/javascript; charset=utf-8"
    } else if lower.ends_with(".json") {
        "application/json; charset=utf-8"
    } else if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".gif") {
        "image/gif"
    } else if lower.ends_with(".svg") {
        "image/svg+xml"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else if lower.ends_with(".mp4") {
        "video/mp4"
    } else if lower.ends_with(".pdf") {
        "application/pdf"
    } else if lower.ends_with(".txt") {
        "text/plain; charset=utf-8"
    } else {
        "application/octet-stream"
    }
}

pub fn start_embedded_server(download_dir: PathBuf, port: u16) {
    let state = Arc::new(ServerState::new(download_dir));

    // Stale receiver cleanup thread (older than 120s)
    let state_cleaner = Arc::clone(&state);
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(10));
        let mut changed = false;
        if let Ok(mut receivers) = state_cleaner.active_receivers.lock() {
            let now = Instant::now();
            receivers.retain(|_, dev| {
                if let Some(ls) = dev.last_seen {
                    if now.duration_since(ls) > Duration::from_secs(120) {
                        changed = true;
                        return false;
                    }
                }
                true
            });
        }
        if changed {
            state_cleaner.broadcast(
                "discovery",
                &serde_json::json!({ "type": "PEERS_UPDATED" }),
            );
        }
    });

    // Start HTTP listener
    let addr = format!("0.0.0.0:{port}");
    let server = match tiny_http::Server::http(&addr) {
        Ok(s) => s,
        Err(e) => {
            log::warn!("Could not bind embedded HTTP server to {}: {}", addr, e);
            return;
        }
    };
    log::info!("Embedded FastDrop HTTP Server running on http://{}", addr);

    let server = Arc::new(server);
    thread::spawn(move || {
        for request in server.incoming_requests() {
            let state_clone = Arc::clone(&state);
            thread::spawn(move || {
                handle_http_request(request, state_clone);
            });
        }
    });
}

fn handle_http_request(mut req: tiny_http::Request, state: Arc<ServerState>) {
    let url_raw = req.url().to_string();
    let parts: Vec<&str> = url_raw.splitn(2, '?').collect();
    let path = parts[0];
    let query_str = if parts.len() > 1 { parts[1] } else { "" };
    let method = req.method().to_string();

    // 1. CORS Preflight
    if method == "OPTIONS" {
        let mut resp = tiny_http::Response::empty(200);
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 2. Health Check
    if path == "/health" && method == "GET" {
        let active_count = state
            .active_receivers
            .lock()
            .map(|r| r.len())
            .unwrap_or(0);
        let json_body = serde_json::json!({
            "status": "ok",
            "version": "0.1.0",
            "transfer_engine": "native_rust_embedded",
            "discovery": "ready",
            "active_receivers": active_count,
        })
        .to_string();

        let mut resp = tiny_http::Response::from_string(json_body);
        resp.add_header(
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
        );
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 3. Network Info
    if path == "/api/network/info" && method == "GET" {
        let primary_ip = detect_primary_ip_str();
        let is_hotspot =
            primary_ip.starts_with("172.20.10.") || primary_ip.starts_with("192.168.43.");
        let hotspot_type = if primary_ip.starts_with("172.20.10.") {
            Some("iPhone Personal Hotspot")
        } else if primary_ip.starts_with("192.168.43.") {
            Some("Android Mobile Hotspot")
        } else if is_hotspot {
            Some("Mobile Hotspot")
        } else {
            None
        };

        let hostname = std::env::var("COMPUTERNAME")
            .or_else(|_| std::env::var("HOSTNAME"))
            .unwrap_or_else(|_| "fastdrop-desktop".to_string())
            .to_lowercase();

        let json_body = serde_json::json!({
            "primaryIp": primary_ip,
            "ifaceName": "LocalAdapter",
            "isHotspot": is_hotspot,
            "hotspotType": hotspot_type,
            "directUrl": format!("http://{primary_ip}:8080"),
            "mdnsUrl": format!("http://{hostname}.local:8080"),
            "port": 8080
        })
        .to_string();

        let mut resp = tiny_http::Response::from_string(json_body);
        resp.add_header(
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
        );
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 4. Discovery Register
    if path == "/api/discovery/register" && method == "POST" {
        let mut body_bytes = Vec::new();
        let _ = req.as_reader().read_to_end(&mut body_bytes);
        let parsed: Result<serde_json::Value, _> = serde_json::from_slice(&body_bytes);

        if let Ok(val) = parsed {
            let device_id = val["deviceId"].as_str().unwrap_or("unknown").to_string();
            let device_name = val["deviceName"].as_str().unwrap_or("Nearby Device").to_string();
            let device_type = val["deviceType"].as_str().unwrap_or("Mobile").to_string();
            let device_avatar = val["deviceAvatar"].as_str().map(|s| s.to_string());
            let pin = val["pin"].as_str().unwrap_or("").to_string();

            let rec = ActiveReceiver {
                device_id: device_id.clone(),
                device_name,
                device_type,
                device_avatar,
                pin,
                last_seen: Some(Instant::now()),
            };

            if let Ok(mut r) = state.active_receivers.lock() {
                r.insert(device_id, rec.clone());
            }

            state.broadcast(
                "discovery",
                &serde_json::json!({ "type": "PEERS_UPDATED" }),
            );

            let res_json = serde_json::json!({ "success": true, "registered": rec }).to_string();
            let mut resp = tiny_http::Response::from_string(res_json);
            resp.add_header(
                tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..])
                    .unwrap(),
            );
            for h in cors_headers() {
                resp.add_header(h);
            }
            let _ = req.respond(resp);
            return;
        }
    }

    // 5. Discovery Unregister
    if path == "/api/discovery/unregister" && method == "POST" {
        let mut body_bytes = Vec::new();
        let _ = req.as_reader().read_to_end(&mut body_bytes);
        if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&body_bytes) {
            if let Some(id) = val["deviceId"].as_str() {
                if let Ok(mut r) = state.active_receivers.lock() {
                    r.remove(id);
                }
                state.broadcast(
                    "discovery",
                    &serde_json::json!({ "type": "PEERS_UPDATED" }),
                );
            }
        }
        let mut resp = tiny_http::Response::from_string(r#"{"success":true}"#);
        resp.add_header(
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
        );
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 6. Discovery Peers
    if path == "/api/discovery/peers" && method == "GET" {
        let now = Instant::now();
        let peers: Vec<ActiveReceiver> = state
            .active_receivers
            .lock()
            .map(|mut r| {
                r.retain(|_, v| {
                    v.last_seen
                        .map(|t| now.duration_since(t).as_secs() <= 15)
                        .unwrap_or(false)
                });
                r.values().cloned().collect()
            })
            .unwrap_or_default();

        let json_body = serde_json::json!({
            "success": true,
            "peers": peers,
            "count": peers.len(),
        })
        .to_string();

        let mut resp = tiny_http::Response::from_string(json_body);
        resp.add_header(
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
        );
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 7. Pair Initiate
    if path == "/api/pair/initiate" && method == "POST" {
        let mut body_bytes = Vec::new();
        let _ = req.as_reader().read_to_end(&mut body_bytes);
        if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&body_bytes) {
            let pin = val["pin"].as_str().unwrap_or("").trim().to_string();
            let sender_name = val["senderName"]
                .as_str()
                .unwrap_or("Sender Device")
                .to_string();

            let sender_avatar = val["senderAvatar"].as_str().unwrap_or("💻").to_string();
            let sender_device_id = val["senderDeviceId"].as_str().unwrap_or("").to_string();

            let found_receiver = state
                .active_receivers
                .lock()
                .ok()
                .and_then(|r| r.values().find(|d| d.pin == pin).cloned());

            let receiver_name = found_receiver
                .as_ref()
                .map(|d| d.device_name.clone())
                .unwrap_or_else(|| "Receiver Device".to_string());
            let receiver_avatar = found_receiver
                .as_ref()
                .and_then(|d| d.device_avatar.clone())
                .unwrap_or_else(|| "💻".to_string());
            let receiver_device_id = found_receiver
                .as_ref()
                .map(|d| d.device_id.clone())
                .unwrap_or_default();

            // Always broadcast PAIR_REQUEST to the room subscribers
            state.broadcast(
                &pin,
                &serde_json::json!({
                    "type": "PAIR_REQUEST",
                    "senderName": sender_name,
                    "senderAvatar": sender_avatar,
                    "senderDeviceId": sender_device_id,
                    "pin": pin,
                }),
            );

            let res_json = serde_json::json!({
                "success": true,
                "receiverName": receiver_name,
                "receiverAvatar": receiver_avatar,
                "receiverDeviceId": receiver_device_id,
                "pin": pin,
            })
            .to_string();

            let mut resp = tiny_http::Response::from_string(res_json);
            resp.add_header(
                tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..])
                    .unwrap(),
            );
            for h in cors_headers() {
                resp.add_header(h);
            }
            let _ = req.respond(resp);
            return;
        }
    }

    // 8. Pair Respond
    if path == "/api/pair/respond" && method == "POST" {
        let mut body_bytes = Vec::new();
        let _ = req.as_reader().read_to_end(&mut body_bytes);
        if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&body_bytes) {
            let pin = val["pin"].as_str().unwrap_or("").trim().to_string();
            let accepted = val["accepted"].as_bool().unwrap_or(false);
            let receiver_name = val["receiverName"].as_str().unwrap_or("Receiver Device");
            let receiver_avatar = val["receiverAvatar"].as_str().unwrap_or("💻");
            let receiver_device_id = val["receiverDeviceId"].as_str().unwrap_or("");

            state.broadcast(
                &pin,
                &serde_json::json!({
                    "type": "PAIR_RESPONSE",
                    "accepted": accepted,
                    "receiverName": receiver_name,
                    "receiverAvatar": receiver_avatar,
                    "receiverDeviceId": receiver_device_id,
                    "pin": pin,
                }),
            );

            let res_json = serde_json::json!({ "success": true, "accepted": accepted }).to_string();
            let mut resp = tiny_http::Response::from_string(res_json);
            resp.add_header(
                tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..])
                    .unwrap(),
            );
            for h in cors_headers() {
                resp.add_header(h);
            }
            let _ = req.respond(resp);
            return;
        }
    }

    // 9. Real-Time Server-Sent Events (SSE) - Direct socket flush
    if path == "/api/events" && method == "GET" {
        let pin = query_param(query_str, "pin").unwrap_or_else(|| "default".to_string());
        let (tx, rx) = channel();

        // Register listener into room
        if let Ok(mut subs) = state.room_subscribers.lock() {
            subs.entry(pin.clone()).or_default().push(tx);
        }

        let mut writer = req.into_writer();
        let headers = "HTTP/1.1 200 OK\r\n\
Content-Type: text/event-stream\r\n\
Cache-Control: no-cache, no-transform\r\n\
Connection: keep-alive\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: *\r\n\r\n";

        if writer.write_all(headers.as_bytes()).is_err() || writer.flush().is_err() {
            return;
        }

        let init_msg = format!("data: {}\n\n", serde_json::json!({ "type": "CONNECTED", "pin": pin }));
        if writer.write_all(init_msg.as_bytes()).is_err() || writer.flush().is_err() {
            return;
        }

        // Loop and stream events with immediate TCP flush
        while let Ok(msg) = rx.recv() {
            if writer.write_all(msg.as_bytes()).is_err() || writer.flush().is_err() {
                break; // client disconnected
            }
        }
        return;
    }

    // 10. File Upload (POST /api/upload) - Streamed multipart/binary with multi-file batch tracking
    if path == "/api/upload" && method == "POST" {
        let pin = query_param(query_str, "pin").unwrap_or_else(|| "default".to_string());
        let raw_name = query_param(query_str, "name").unwrap_or_else(|| "file.bin".to_string());
        let safe_name = Path::new(&raw_name)
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();

        let total_file_size: u64 = query_param(query_str, "size")
            .and_then(|s| s.parse().ok())
            .unwrap_or(0);
        let batch_index: u32 = query_param(query_str, "batchIndex")
            .and_then(|s| s.parse().ok())
            .unwrap_or(0);
        let seq_index: u32 = query_param(query_str, "seqIndex")
            .and_then(|s| s.parse().ok())
            .unwrap_or(batch_index);
        let batch_total: u32 = query_param(query_str, "batchTotal")
            .and_then(|s| s.parse().ok())
            .unwrap_or(1);
        let batch_total_bytes: u64 = query_param(query_str, "batchTotalBytes")
            .and_then(|s| s.parse().ok())
            .unwrap_or(total_file_size);
        let is_last_param = query_param(query_str, "isLast")
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
            .unwrap_or(false);

        let file_id = format!("{:x}", SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_nanos());
        let storage_path = state.download_dir.join(format!("{file_id}_{safe_name}"));

        // Broadcast start of file stream to receiver
        state.broadcast(
            &pin,
            &serde_json::json!({
                "type": "TRANSFER_START",
                "fileName": safe_name,
                "fileId": file_id,
                "totalBytes": total_file_size,
                "fileIndex": batch_index,
                "totalFiles": batch_total,
                "batchTotalBytes": batch_total_bytes,
            }),
        );

        let mut dest_file = match File::create(&storage_path) {
            Ok(f) => f,
            Err(e) => {
                let _ = req.respond(tiny_http::Response::from_string(format!("Error creating file: {e}")).with_status_code(500));
                return;
            }
        };

        let mut hasher = Sha256::new();
        let mut total_transferred = 0u64;
        let mut buf = [0u8; 65536];
        let start_time = Instant::now();
        let mut last_progress_broadcast = Instant::now();

        let reader = req.as_reader();
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break, // EOF
                Ok(n) => {
                    total_transferred += n as u64;
                    hasher.update(&buf[..n]);
                    let _ = dest_file.write_all(&buf[..n]);

                    let now = Instant::now();
                    if now.duration_since(last_progress_broadcast) > Duration::from_millis(80)
                        || (total_file_size > 0 && total_transferred >= total_file_size)
                    {
                        last_progress_broadcast = now;
                        let elapsed_sec = start_time.elapsed().as_secs_f64().max(0.001);
                        let speed_mbps = (total_transferred as f64 / (1024.0 * 1024.0)) / elapsed_sec;
                        let eta_seconds = if total_file_size > total_transferred && speed_mbps > 0.0 {
                            ((total_file_size - total_transferred) as f64 / (1024.0 * 1024.0) / speed_mbps) as u64
                        } else {
                            0
                        };

                        state.broadcast(
                            &pin,
                            &serde_json::json!({
                                "type": "TRANSFER_PROGRESS",
                                "fileId": file_id,
                                "fileName": safe_name,
                                "transferred": total_transferred,
                                "totalBytes": if total_file_size > 0 { total_file_size } else { total_transferred },
                                "fileIndex": batch_index,
                                "totalFiles": batch_total,
                                "speedMbps": (speed_mbps * 10.0).round() / 10.0,
                                "etaSeconds": eta_seconds,
                            }),
                        );
                    }
                }
                Err(_) => break,
            }
        }

        let sha256_hex = format!("{:x}", hasher.finalize());
        let is_last = is_last_param || (seq_index + 1 >= batch_total) || (batch_index + 1 >= batch_total);

        let file_info = StoredFileInfo {
            file_id: file_id.clone(),
            file_name: safe_name.clone(),
            size: total_transferred,
            file_path: storage_path.display().to_string(),
            sha256: sha256_hex,
            mime_type: mime_for_file(&safe_name).to_string(),
        };

        if let Ok(mut store) = state.file_store.lock() {
            store.insert(file_id.clone(), file_info.clone());
        }

        // Final 100% progress packet
        state.broadcast(
            &pin,
            &serde_json::json!({
                "type": "TRANSFER_PROGRESS",
                "fileId": file_id,
                "fileName": safe_name,
                "transferred": total_transferred,
                "totalBytes": total_transferred,
                "fileIndex": batch_index,
                "totalFiles": batch_total,
                "speedMbps": 0.0,
                "etaSeconds": 0,
            }),
        );

        // Broadcast FILE_AVAILABLE to receiver
        state.broadcast(
            &pin,
            &serde_json::json!({
                "type": "FILE_AVAILABLE",
                "file": file_info,
                "fileIndex": batch_index,
                "totalFiles": batch_total,
                "isLast": is_last,
                "downloadUrl": format!("/api/download/{file_id}"),
            }),
        );

        let res_json = serde_json::json!({ "success": true, "file": file_info }).to_string();
        let mut resp = tiny_http::Response::from_string(res_json);
        resp.add_header(
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
        );
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 11. Native Local File Upload (POST /api/upload-local)
    // Allows Desktop sender to stream from local disk path without loading file into webview memory
    if path == "/api/upload-local" && method == "POST" {
        let mut body_bytes = Vec::new();
        let _ = req.as_reader().read_to_end(&mut body_bytes);

        if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&body_bytes) {
            let pin = val["pin"].as_str().unwrap_or("default").to_string();
            let src_path_str = val["path"].as_str().unwrap_or("").to_string();
            let raw_name = val["name"].as_str().unwrap_or("file.bin").to_string();
            let batch_index = val["fileIndex"].as_u64().unwrap_or(0) as u32;
            let seq_index = val["sequentialIndex"].as_u64().unwrap_or(batch_index as u64) as u32;
            let batch_total = val["totalFiles"].as_u64().unwrap_or(1) as u32;
            let batch_total_bytes = val["batchTotalBytes"].as_u64().unwrap_or(0);
            let is_last_param = val["isLast"].as_bool().unwrap_or(false);

            let src_path = PathBuf::from(&src_path_str);
            if !src_path.is_file() {
                let err_resp = tiny_http::Response::from_string(
                    serde_json::json!({ "success": false, "error": "File does not exist on disk" })
                        .to_string(),
                )
                .with_status_code(404);
                let _ = req.respond(err_resp);
                return;
            }

            let file_size = fs::metadata(&src_path).map(|m| m.len()).unwrap_or(0);
            let safe_name = Path::new(&raw_name)
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();

            let file_id = format!("{:x}", SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_nanos());
            let storage_path = state.download_dir.join(format!("{file_id}_{safe_name}"));

            state.broadcast(
                &pin,
                &serde_json::json!({
                    "type": "TRANSFER_START",
                    "fileName": safe_name,
                    "fileId": file_id,
                    "totalBytes": file_size,
                    "fileIndex": batch_index,
                    "totalFiles": batch_total,
                    "batchTotalBytes": batch_total_bytes,
                }),
            );

            let mut source_file = match File::open(&src_path) {
                Ok(f) => f,
                Err(e) => {
                    let _ = req.respond(tiny_http::Response::from_string(format!("Error opening source: {e}")).with_status_code(500));
                    return;
                }
            };
            let mut dest_file = match File::create(&storage_path) {
                Ok(f) => f,
                Err(e) => {
                    let _ = req.respond(tiny_http::Response::from_string(format!("Error creating destination: {e}")).with_status_code(500));
                    return;
                }
            };

            let mut hasher = Sha256::new();
            let mut total_transferred = 0u64;
            let mut buf = [0u8; 65536];
            let start_time = Instant::now();
            let mut last_progress = Instant::now();

            loop {
                match source_file.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        total_transferred += n as u64;
                        hasher.update(&buf[..n]);
                        let _ = dest_file.write_all(&buf[..n]);

                        let now = Instant::now();
                        if now.duration_since(last_progress) > Duration::from_millis(60)
                            || total_transferred >= file_size
                        {
                            last_progress = now;
                            let elapsed = start_time.elapsed().as_secs_f64().max(0.001);
                            let speed = (total_transferred as f64 / (1024.0 * 1024.0)) / elapsed;
                            let eta = if file_size > total_transferred && speed > 0.0 {
                                ((file_size - total_transferred) as f64 / (1024.0 * 1024.0) / speed) as u64
                            } else {
                                0
                            };

                            state.broadcast(
                                &pin,
                                &serde_json::json!({
                                    "type": "TRANSFER_PROGRESS",
                                    "fileId": file_id,
                                    "fileName": safe_name,
                                    "transferred": total_transferred,
                                    "totalBytes": file_size,
                                    "fileIndex": batch_index,
                                    "totalFiles": batch_total,
                                    "speedMbps": (speed * 10.0).round() / 10.0,
                                    "etaSeconds": eta,
                                }),
                            );
                        }
                    }
                    Err(_) => break,
                }
            }

            let sha256_hex = format!("{:x}", hasher.finalize());
            let is_last = is_last_param || (seq_index + 1 >= batch_total) || (batch_index + 1 >= batch_total);

            let file_info = StoredFileInfo {
                file_id: file_id.clone(),
                file_name: safe_name.clone(),
                size: total_transferred,
                file_path: storage_path.display().to_string(),
                sha256: sha256_hex,
                mime_type: mime_for_file(&safe_name).to_string(),
            };

            if let Ok(mut store) = state.file_store.lock() {
                store.insert(file_id.clone(), file_info.clone());
            }

            state.broadcast(
                &pin,
                &serde_json::json!({
                    "type": "FILE_AVAILABLE",
                    "file": file_info,
                    "fileIndex": batch_index,
                    "totalFiles": batch_total,
                    "isLast": is_last,
                    "downloadUrl": format!("/api/download/{file_id}"),
                }),
            );

            let res_json = serde_json::json!({ "success": true, "file": file_info }).to_string();
            let mut resp = tiny_http::Response::from_string(res_json);
            resp.add_header(
                tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..])
                    .unwrap(),
            );
            for h in cors_headers() {
                resp.add_header(h);
            }
            let _ = req.respond(resp);
            return;
        }
    }

    // 12. File Download (GET /api/download/:fileId)
    if path.starts_with("/api/download/") && method == "GET" {
        let file_id = &path["/api/download/".len()..];
        let file_info = state
            .file_store
            .lock()
            .ok()
            .and_then(|s| s.get(file_id).cloned());

        let target_path = if let Some(ref fi) = file_info {
            PathBuf::from(&fi.file_path)
        } else {
            // Fallback search in download directory
            let mut found = None;
            if let Ok(entries) = fs::read_dir(&state.download_dir) {
                for entry in entries.flatten() {
                    let name = entry.file_name().to_string_lossy().to_string();
                    if name.starts_with(&format!("{file_id}_")) {
                        found = Some(entry.path());
                        break;
                    }
                }
            }
            match found {
                Some(p) => p,
                None => {
                    let _ = req.respond(tiny_http::Response::from_string("File not found").with_status_code(404));
                    return;
                }
            }
        };

        if let Ok(file_handle) = File::open(&target_path) {
            let file_size = fs::metadata(&target_path).map(|m| m.len()).unwrap_or(0);
            let display_name = file_info.as_ref().map_or_else(
                || {
                    target_path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string()
                },
                |fi| fi.file_name.clone(),
            );

            let mime = mime_for_file(&display_name);
            let is_view_mode = query_param(query_str, "view").as_deref() == Some("1");
            let disposition_type = if is_view_mode { "inline" } else { "attachment" };
            let disposition_val = format!("{disposition_type}; filename=\"{display_name}\"");

            let mut resp = tiny_http::Response::new(
                tiny_http::StatusCode(200),
                vec![
                    tiny_http::Header::from_bytes(&b"Content-Type"[..], mime.as_bytes()).unwrap(),
                    tiny_http::Header::from_bytes(&b"Content-Length"[..], file_size.to_string().as_bytes()).unwrap(),
                    tiny_http::Header::from_bytes(&b"Content-Disposition"[..], disposition_val.as_bytes()).unwrap(),
                    tiny_http::Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap(),
                ],
                file_handle,
                Some(file_size as usize),
                None,
            );
            for h in cors_headers() {
                resp.add_header(h);
            }
            let _ = req.respond(resp);
            return;
        } else {
            let _ = req.respond(tiny_http::Response::from_string("File read error").with_status_code(500));
            return;
        }
    }

    // 13. Static Web Client Assets (for iPhone/Android browsers scanning the QR code)
    let static_clean = if path == "/" || path.is_empty() {
        "/index.html"
    } else {
        path
    };

    // First check local disk for development updates
    let disk_candidates = [
        PathBuf::from("web-client").join(&static_clean[1..]),
        PathBuf::from("../web-client").join(&static_clean[1..]),
        PathBuf::from("../../web-client").join(&static_clean[1..]),
        PathBuf::from("../../../web-client").join(&static_clean[1..]),
        PathBuf::from("d:/NEW_PROJECT/web-client").join(&static_clean[1..]),
    ];

    for candidate in &disk_candidates {
        if candidate.is_file() {
            if let Ok(content) = fs::read(candidate) {
                let mime = mime_for_file(static_clean);
                let mut resp = tiny_http::Response::from_data(content);
                resp.add_header(tiny_http::Header::from_bytes(&b"Content-Type"[..], mime.as_bytes()).unwrap());
                resp.add_header(tiny_http::Header::from_bytes(&b"Cache-Control"[..], &b"no-cache"[..]).unwrap());
                for h in cors_headers() {
                    resp.add_header(h);
                }
                let _ = req.respond(resp);
                return;
            }
        }
    }

    // Fallback to embedded compiled-in assets (ensures 100% standalone binary operation)
    let embedded_content: Option<(&str, &'static str)> = match static_clean {
        "/index.html" => Some((INDEX_HTML, "text/html; charset=utf-8")),
        "/styles.css" => Some((STYLES_CSS, "text/css; charset=utf-8")),
        "/app.js" => Some((APP_JS, "application/javascript; charset=utf-8")),
        "/qrcode.min.js" | "/qrcode_min.js" => Some((QRCODE_JS, "application/javascript; charset=utf-8")),
        _ => None,
    };

    if let Some((text, mime)) = embedded_content {
        let mut resp = tiny_http::Response::from_string(text);
        resp.add_header(tiny_http::Header::from_bytes(&b"Content-Type"[..], mime.as_bytes()).unwrap());
        resp.add_header(tiny_http::Header::from_bytes(&b"Cache-Control"[..], &b"no-cache"[..]).unwrap());
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    // 404 Fallback
    let mut resp = tiny_http::Response::from_string("FastDrop: Not Found").with_status_code(404);
    for h in cors_headers() {
        resp.add_header(h);
    }
    let _ = req.respond(resp);
}

fn query_param(query_str: &str, key: &str) -> Option<String> {
    for pair in query_str.split('&') {
        let mut kv = pair.splitn(2, '=');
        if let (Some(k), Some(v)) = (kv.next(), kv.next()) {
            if k == key {
                return percent_decode(v);
            }
        }
    }
    None
}

fn percent_decode(input: &str) -> Option<String> {
    let mut bytes = Vec::new();
    let mut chars = input.bytes();
    while let Some(b) = chars.next() {
        if b == b'%' {
            let h1 = chars.next()?;
            let h2 = chars.next()?;
            let hex = [h1, h2];
            let hex_str = std::str::from_utf8(&hex).ok()?;
            let val = u8::from_str_radix(hex_str, 16).ok()?;
            bytes.push(val);
        } else if b == b'+' {
            bytes.push(b' ');
        } else {
            bytes.push(b);
        }
    }
    String::from_utf8(bytes).ok()
}

fn detect_primary_ip_str() -> String {
    let mut candidates: Vec<(IpAddr, i32)> = Vec::new();
    if let Ok(socket) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(local_addr) = socket.local_addr() {
                let ip = local_addr.ip();
                if !ip.is_loopback() {
                    candidates.push((ip, 100));
                }
            }
        }
    }

    let default_hotspot_ips = ["172.20.10.2", "172.20.10.3", "192.168.43.2", "192.168.1.100"];
    for ip_str in default_hotspot_ips {
        if let Ok(ip) = ip_str.parse::<IpAddr>() {
            let priority = if ip_str.starts_with("172.20.10.") {
                90
            } else if ip_str.starts_with("192.168.43.") {
                80
            } else {
                30
            };
            candidates.push((ip, priority));
        }
    }

    candidates.sort_by(|a, b| b.1.cmp(&a.1));
    candidates
        .first()
        .map(|(ip, _)| ip.to_string())
        .unwrap_or_else(|| "127.0.0.1".to_string())
}
