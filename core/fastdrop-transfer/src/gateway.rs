#![doc = "Optional local Browser Sharing Gateway over Axum HTTP for devices without native `FastDrop` installed."]

use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Path as AxumPath, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use bytes::Bytes;
use fastdrop_crypto::generate_secure_token;
use fastdrop_protocol::DuplicatePolicy;
use fastdrop_storage::{format_part_path, resolve_destination_path, sanitize_relative_path};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use subtle::ConstantTimeEq;
use tokio::io::AsyncWriteExt;
use tokio::net::TcpListener;
use tokio::sync::RwLock;
use tokio::task::JoinHandle;
use tokio_util::io::ReaderStream;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GatewaySharedFile {
    pub file_id: String,
    pub name: String,
    pub size_bytes: u64,
    #[serde(skip_serializing)]
    pub disk_path: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserGatewayStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub token: String,
    pub url: Option<String>,
    pub last_error: Option<String>,
}

struct GatewayState {
    alias: RwLock<String>,
    download_dir: RwLock<PathBuf>,
    duplicate_policy: RwLock<DuplicatePolicy>,
    token: RwLock<String>,
    shared_files: RwLock<HashMap<String, GatewaySharedFile>>,
}

pub struct BrowserGatewayServer {
    state: Arc<GatewayState>,
    task: Mutex<Option<JoinHandle<()>>>,
    bound_addr: Mutex<Option<SocketAddr>>,
    last_error: Mutex<Option<String>>,
}

impl BrowserGatewayServer {
    #[must_use]
    pub fn new(alias: String, download_dir: PathBuf, duplicate_policy: DuplicatePolicy) -> Self {
        let full = generate_secure_token();
        let token: String = full.chars().take(12).collect();
        Self {
            state: Arc::new(GatewayState {
                alias: RwLock::new(alias),
                download_dir: RwLock::new(download_dir),
                duplicate_policy: RwLock::new(duplicate_policy),
                token: RwLock::new(token),
                shared_files: RwLock::new(HashMap::new()),
            }),
            task: Mutex::new(None),
            bound_addr: Mutex::new(None),
            last_error: Mutex::new(None),
        }
    }

    pub async fn update_config(
        &self,
        alias: String,
        download_dir: PathBuf,
        duplicate_policy: DuplicatePolicy,
    ) {
        *self.state.alias.write().await = alias;
        *self.state.download_dir.write().await = download_dir;
        *self.state.duplicate_policy.write().await = duplicate_policy;
    }

    pub async fn set_shared_files(&self, files: Vec<GatewaySharedFile>) {
        let mut guard = self.state.shared_files.write().await;
        guard.clear();
        for f in files {
            guard.insert(f.file_id.clone(), f);
        }
    }

    pub async fn token(&self) -> String {
        self.state.token.read().await.clone()
    }

    #[must_use]
    pub fn bound_addr(&self) -> Option<SocketAddr> {
        self.bound_addr.lock().ok().and_then(|g| *g)
    }

    #[must_use]
    pub fn last_error(&self) -> Option<String> {
        self.last_error.lock().ok().and_then(|g| g.clone())
    }

    /// Start the optional HTTP browser gateway on `0.0.0.0:<port>`.
    ///
    /// # Errors
    ///
    /// Returns error message if binding the TCP socket fails.
    pub async fn start(&self, port: u16) -> Result<SocketAddr, String> {
        if let Ok(Some(addr)) = self.bound_addr.lock().map(|g| *g) {
            return Ok(addr);
        }

        let listener = TcpListener::bind(format!("0.0.0.0:{port}"))
            .await
            .map_err(|e| {
                let msg = format!("Failed starting browser gateway on port {port}: {e}");
                if let Ok(mut g) = self.last_error.lock() {
                    *g = Some(msg.clone());
                }
                msg
            })?;

        let local_addr = listener
            .local_addr()
            .map_err(|e| format!("Failed inspecting gateway address: {e}"))?;

        if let Ok(mut g) = self.bound_addr.lock() {
            *g = Some(local_addr);
        }
        if let Ok(mut g) = self.last_error.lock() {
            *g = None;
        }

        let router = Router::new()
            .route("/", get(handle_portal_page))
            .route("/api/info", get(handle_gateway_info))
            .route(
                "/api/upload",
                post(handle_gateway_upload).layer(DefaultBodyLimit::disable()),
            )
            .route("/api/download/{file_id}", get(handle_gateway_download))
            .with_state(Arc::clone(&self.state));

        let handle = tokio::spawn(async move {
            let _ = axum::serve(listener, router).await;
        });

        if let Ok(mut g) = self.task.lock() {
            *g = Some(handle);
        }

        Ok(local_addr)
    }

    pub fn stop(&self) {
        if let Ok(mut g) = self.task.lock() {
            if let Some(h) = g.take() {
                h.abort();
            }
        }
        if let Ok(mut g) = self.bound_addr.lock() {
            *g = None;
        }
    }
}

#[derive(Deserialize)]
struct TokenQuery {
    token: Option<String>,
    filename: Option<String>,
}

fn check_token(expected: &str, provided: Option<&str>) -> bool {
    let Some(cand) = provided else {
        return false;
    };
    expected.len() == cand.len() && bool::from(expected.as_bytes().ct_eq(cand.as_bytes()))
}

fn extract_gateway_token<'a>(headers: &'a HeaderMap, query: &'a TokenQuery) -> Option<&'a str> {
    headers
        .get("x-gateway-token")
        .and_then(|v| v.to_str().ok())
        .or(query.token.as_deref())
}

#[derive(Serialize)]
struct GatewayInfoResponse {
    alias: String,
    files: Vec<GatewaySharedFile>,
}

async fn handle_portal_page(
    State(state): State<Arc<GatewayState>>,
    Query(q): Query<TokenQuery>,
) -> Response {
    let expected = state.token.read().await.clone();
    let authorized = check_token(&expected, q.token.as_deref());
    let alias = state.alias.read().await.clone();

    if !authorized {
        let gate_html = format!(
            r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FastDrop Web Portal</title><style>body{{font-family:system-ui,sans-serif;background:#0d1017;color:#eef2fb;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}}.card{{background:#151a26;border:1px solid #283044;border-radius:16px;padding:24px;max-width:380px;width:100%}}input,button{{width:100%;padding:12px;border-radius:10px;border:1px solid #283044;margin-top:12px;box-sizing:border-box;font-size:15px}}input{{background:#0d1017;color:#eef2fb}}button{{background:#3b82f6;color:#fff;border:none;font-weight:600;cursor:pointer}}</style></head><body><div class="card"><h2>FastDrop Portal — {alias}</h2><p style="color:#94a3b8;font-size:14px">Enter the access token shown on the host screen or scan the QR code.</p><form method="get" action="/"><input name="token" placeholder="Access Token" required autocomplete="off"><button type="submit">Unlock Portal</button></form></div></body></html>"#
        );
        return (StatusCode::UNAUTHORIZED, Html(gate_html)).into_response();
    }

    let safe_alias = alias.replace('<', "&lt;").replace('>', "&gt;");
    let portal_html = format!(
        r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FastDrop Web Portal</title><style>body{{font-family:system-ui,sans-serif;background:#0d1017;color:#eef2fb;margin:0;padding:24px}}.wrap{{max-width:640px;margin:0 auto}}.card{{background:#151a26;border:1px solid #283044;border-radius:16px;padding:20px;margin-bottom:16px}}button{{background:#3b82f6;color:#fff;border:none;padding:10px 16px;border-radius:10px;font-weight:600;cursor:pointer}}a.dl{{color:#60a5fa;text-decoration:none;font-weight:600}}ul{{list-style:none;padding:0}}li{{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #22293b}}</style></head><body><div class="wrap"><h2>FastDrop Portal — {safe_alias}</h2><div class="card"><h3>Send Files to {safe_alias}</h3><input id="fi" type="file" multiple><br><br><button id="upBtn">Upload Selected Files</button><p id="status" style="color:#94a3b8;font-size:14px"></p></div><div class="card"><h3>Available Downloads</h3><ul id="files"><li>Loading...</li></ul></div></div><script>
const tok = new URLSearchParams(location.search).get('token') || '';
async function loadFiles() {{
  const res = await fetch('/api/info?token=' + encodeURIComponent(tok));
  if (!res.ok) return;
  const data = await res.json();
  const ul = document.getElementById('files');
  ul.innerHTML = data.files.length ? '' : '<li style="color:#94a3b8">No files currently shared.</li>';
  for (const f of data.files) {{
    const li = document.createElement('li');
    li.innerHTML = '<span>' + f.name + ' (' + f.sizeBytes + ' B)</span><a class="dl" href="/api/download/' + encodeURIComponent(f.fileId) + '?token=' + encodeURIComponent(tok) + '">Download</a>';
    ul.appendChild(li);
  }}
}}
document.getElementById('upBtn').onclick = async () => {{
  const files = document.getElementById('fi').files;
  const st = document.getElementById('status');
  for (const file of files) {{
    st.textContent = 'Uploading ' + file.name + '...';
    const r = await fetch('/api/upload?token=' + encodeURIComponent(tok) + '&filename=' + encodeURIComponent(file.name), {{
      method: 'POST',
      body: file
    }});
    if (!r.ok) {{ st.textContent = 'Upload failed for ' + file.name; return; }}
  }}
  st.textContent = files.length ? 'Upload complete!' : 'Choose at least one file.';
}};
loadFiles();
</script></body></html>"#
    );

    (StatusCode::OK, Html(portal_html)).into_response()
}

async fn handle_gateway_info(
    State(state): State<Arc<GatewayState>>,
    headers: HeaderMap,
    Query(q): Query<TokenQuery>,
) -> Response {
    let expected = state.token.read().await.clone();
    if !check_token(&expected, extract_gateway_token(&headers, &q)) {
        return (StatusCode::UNAUTHORIZED, "Unauthorized gateway token").into_response();
    }
    let alias = state.alias.read().await.clone();
    let files: Vec<GatewaySharedFile> = state.shared_files.read().await.values().cloned().collect();
    (StatusCode::OK, Json(GatewayInfoResponse { alias, files })).into_response()
}

async fn handle_gateway_upload(
    State(state): State<Arc<GatewayState>>,
    headers: HeaderMap,
    Query(q): Query<TokenQuery>,
    body: Body,
) -> Response {
    let expected = state.token.read().await.clone();
    if !check_token(&expected, extract_gateway_token(&headers, &q)) {
        return (StatusCode::UNAUTHORIZED, "Unauthorized gateway token").into_response();
    }

    let raw_name = q
        .filename
        .as_deref()
        .or_else(|| headers.get("x-filename").and_then(|v| v.to_str().ok()))
        .unwrap_or("browser-upload.bin");

    let Ok(safe_rel) = sanitize_relative_path(raw_name) else {
        return (StatusCode::BAD_REQUEST, "Invalid or unsafe filename").into_response();
    };

    let dl_dir = state.download_dir.read().await.clone();
    let policy = *state.duplicate_policy.read().await;
    let Ok(dest_opt) = resolve_destination_path(&dl_dir, &safe_rel, policy) else {
        return (StatusCode::BAD_REQUEST, "Destination path error").into_response();
    };

    let Some(final_path) = dest_opt else {
        return (StatusCode::OK, "Skipped existing file").into_response();
    };

    let part_path = format_part_path(&final_path);
    if let Some(parent) = part_path.parent() {
        let _ = tokio::fs::create_dir_all(parent).await;
    }

    let Ok(mut file) = tokio::fs::File::create(&part_path).await else {
        return (StatusCode::INTERNAL_SERVER_ERROR, "Failed creating file").into_response();
    };

    let mut stream = body.into_data_stream();
    while let Some(chunk_res) = stream.next().await {
        let Ok(chunk): Result<Bytes, _> = chunk_res else {
            drop(file);
            let _ = tokio::fs::remove_file(&part_path).await;
            return (StatusCode::BAD_REQUEST, "Stream read error").into_response();
        };
        if file.write_all(&chunk).await.is_err() {
            drop(file);
            let _ = tokio::fs::remove_file(&part_path).await;
            return (StatusCode::INTERNAL_SERVER_ERROR, "Disk write error").into_response();
        }
    }
    let _ = file.flush().await;
    drop(file);

    if tokio::fs::rename(&part_path, &final_path).await.is_err() {
        let _ = tokio::fs::remove_file(&final_path).await;
        if tokio::fs::rename(&part_path, &final_path).await.is_err() {
            return (StatusCode::INTERNAL_SERVER_ERROR, "Finalize failed").into_response();
        }
    }

    (StatusCode::OK, final_path.display().to_string()).into_response()
}

async fn handle_gateway_download(
    State(state): State<Arc<GatewayState>>,
    AxumPath(file_id): AxumPath<String>,
    headers: HeaderMap,
    Query(q): Query<TokenQuery>,
) -> Response {
    let expected = state.token.read().await.clone();
    if !check_token(&expected, extract_gateway_token(&headers, &q)) {
        return (StatusCode::UNAUTHORIZED, "Unauthorized gateway token").into_response();
    }

    let entry = state.shared_files.read().await.get(&file_id).cloned();
    let Some(shared_file) = entry else {
        return (StatusCode::NOT_FOUND, "File not shared").into_response();
    };

    let Ok(file) = tokio::fs::File::open(&shared_file.disk_path).await else {
        return (StatusCode::NOT_FOUND, "File unavailable on disk").into_response();
    };

    let stream = ReaderStream::new(file);
    let body = Body::from_stream(stream);
    let clean_name = shared_file.name.replace('"', "");

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/octet-stream".to_string()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{clean_name}\""),
            ),
        ],
        body,
    )
        .into_response()
}
