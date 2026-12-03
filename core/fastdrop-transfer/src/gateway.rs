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
        let safe_alias = alias.replace('<', "&lt;").replace('>', "&gt;");
        let gate_html = format!(
            r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>fastdrop. Web Portal</title><style>:root{{--bg:#0A0A0A;--sf:#141414;--bd:#292929;--tx:#FFFFFF;--mt:#A3A3A3;--ac:#C6FF00;--af:#0A0A0A}}@media(prefers-color-scheme:light){{:root{{--bg:#FFFFFF;--sf:#F5F5F5;--bd:#E5E5E5;--tx:#0A0A0A;--mt:#626262}}}}*{{box-sizing:border-box}}body{{font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--tx);display:grid;place-items:center;min-height:100dvh;margin:0;padding:16px}}.card{{background:var(--sf);border:1px solid var(--bd);border-radius:16px;padding:24px;max-width:380px;width:100%}}.brand{{font-size:1.4rem;font-weight:800;letter-spacing:-.02em}}.dot{{color:var(--ac)}}input,button{{width:100%;padding:12px;border-radius:10px;border:1px solid var(--bd);margin-top:12px;font-size:15px}}input{{background:var(--bg);color:var(--tx)}}button{{background:var(--ac);color:var(--af);border:none;font-weight:700;cursor:pointer}}</style></head><body><div class="card"><div class="brand">fastdrop<span class="dot">.</span></div><h2 style="margin:10px 0 6px;font-size:1.1rem">Web Portal — {safe_alias}</h2><p style="color:var(--mt);font-size:14px;margin:0 0 8px">Enter the access code shown on the host screen or scan the QR code.</p><form method="get" action="/"><input name="token" placeholder="Access code" required autocomplete="off"><button type="submit">Unlock Portal</button></form></div></body></html>"#
        );
        return (StatusCode::UNAUTHORIZED, Html(gate_html)).into_response();
    }

    let safe_alias = alias.replace('<', "&lt;").replace('>', "&gt;");
    let portal_html = format!(
        r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>fastdrop. Web Portal</title><style>
:root{{--bg:#0A0A0A;--sf:#141414;--el:#1C1C1C;--bd:#292929;--tx:#FFFFFF;--mt:#A3A3A3;--ac:#C6FF00;--af:#0A0A0A}}
html[data-theme="light"]{{--bg:#FFFFFF;--sf:#F5F5F5;--el:#FAFAFA;--bd:#E5E5E5;--tx:#0A0A0A;--mt:#626262}}
*{{box-sizing:border-box}}body{{font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--tx);margin:0;padding:16px;line-height:1.45}}
.wrap{{max-width:680px;margin:0 auto}}
header{{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--bd);margin-bottom:18px}}
.brand{{font-size:1.35rem;font-weight:800;letter-spacing:-.02em}}.dot{{color:var(--ac)}}
.pill{{font-size:12px;padding:4px 10px;border:1px solid var(--bd);border-radius:999px;color:var(--mt)}}
.card{{background:var(--sf);border:1px solid var(--bd);border-radius:16px;padding:18px;margin-bottom:16px}}
.drop{{border:1.5px dashed var(--bd);border-radius:12px;padding:22px 14px;text-align:center;cursor:pointer;background:var(--el);transition:border-color .15s}}
.drop.over{{border-color:var(--ac)}}
.row{{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--bd)}}
.row:last-child{{border-bottom:none}}
.name{{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500}}
.meta{{font-size:12px;color:var(--mt);flex-shrink:0}}
button,.btn{{background:var(--ac);color:var(--af);border:none;padding:10px 16px;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}}
button.sec{{background:var(--el);color:var(--tx);border:1px solid var(--bd)}}
button:disabled{{opacity:.45;cursor:not-allowed}}
.bar-wrap{{height:8px;background:var(--bd);border-radius:999px;overflow:hidden;margin-top:10px;display:none}}
.bar{{height:100%;width:0%;background:var(--ac);transition:width .1s linear}}
input[type=search]{{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);margin-bottom:10px;font-size:14px}}
footer{{font-size:12px;color:var(--mt);text-align:center;padding:8px 0 20px}}
</style></head><body><div class="wrap">
<header><div style="display:flex;align-items:center;gap:10px"><span class="brand">fastdrop<span class="dot">.</span></span><span class="pill">Web Portal</span></div><div style="display:flex;align-items:center;gap:8px"><span class="pill">{safe_alias}</span><button id="thBtn" class="sec" type="button" style="padding:7px 10px">Theme</button></div></header>
<div class="card"><h3 style="margin:0 0 10px">Send files to {safe_alias}</h3>
<div id="drop" class="drop"><strong>Choose files</strong> or drag &amp; drop here<div class="meta" style="margin-top:4px">Files stream directly over local Wi-Fi</div></div>
<input id="fi" type="file" multiple hidden>
<div id="selList" style="margin-top:10px"></div>
<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button id="upBtn" disabled>Send files</button><button id="clrBtn" class="sec" type="button" style="display:none">Clear</button><button id="canBtn" class="sec" type="button" style="display:none">Cancel</button></div>
<div id="barWrap" class="bar-wrap"><div id="bar" class="bar"></div></div>
<p id="status" class="meta" style="margin:10px 0 0"></p></div>
<div class="card"><h3 style="margin:0 0 10px">Available downloads</h3>
<input id="q" type="search" placeholder="Filter shared files...">
<div id="files"><div class="meta">Loading...</div></div></div>
<footer>FastDrop v3.0.0 · Local HTTP portal (traffic on this page is unencrypted on your LAN).</footer>
</div><script>
const root=document.documentElement;const sysDark=matchMedia('(prefers-color-scheme:dark)').matches;
root.dataset.theme=localStorage.getItem('fd_theme')||(sysDark?'dark':'light');
document.getElementById('thBtn').onclick=()=>{{const n=root.dataset.theme==='dark'?'light':'dark';root.dataset.theme=n;localStorage.setItem('fd_theme',n);}};
const tok=new URLSearchParams(location.search).get('token')||'';
const fi=document.getElementById('fi'),drop=document.getElementById('drop'),upBtn=document.getElementById('upBtn'),clrBtn=document.getElementById('clrBtn'),canBtn=document.getElementById('canBtn'),st=document.getElementById('status'),barWrap=document.getElementById('barWrap'),bar=document.getElementById('bar');
let queue=[],activeXhr=null,sharedFiles=[];
const fmt=b=>b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':b<1073741824?(b/1048576).toFixed(1)+' MB':(b/1073741824).toFixed(2)+' GB';
function renderQueue(){{
  const el=document.getElementById('selList');el.innerHTML='';
  queue.forEach((f,i)=>{{const r=document.createElement('div');r.className='row';r.innerHTML='<span class="name"></span><span class="meta"></span><button type="button" class="sec" style="padding:4px 8px;font-size:12px">Remove</button>';r.children[0].textContent=f.name;r.children[1].textContent=fmt(f.size);r.children[2].onclick=()=>{{queue.splice(i,1);renderQueue();}};el.appendChild(r);}});
  upBtn.disabled=queue.length===0;clrBtn.style.display=queue.length?'inline-flex':'none';
}}
drop.onclick=()=>fi.click();
drop.ondragover=e=>{{e.preventDefault();drop.classList.add('over');}};
drop.ondragleave=()=>drop.classList.remove('over');
drop.ondrop=e=>{{e.preventDefault();drop.classList.remove('over');queue.push(...e.dataTransfer.files);renderQueue();}};
fi.onchange=()=>{{queue.push(...fi.files);fi.value='';renderQueue();}};
clrBtn.onclick=()=>{{queue=[];renderQueue();st.textContent='';}};
canBtn.onclick=()=>{{if(activeXhr){{activeXhr.abort();activeXhr=null;}}}};
upBtn.onclick=async()=>{{
  if(!queue.length)return;upBtn.disabled=true;canBtn.style.display='inline-flex';barWrap.style.display='block';
  for(let i=0;i<queue.length;i++){{
    const file=queue[i];st.textContent='Uploading '+file.name+' ('+(i+1)+'/'+queue.length+')...';
    const ok=await new Promise(res=>{{
      const xhr=new XMLHttpRequest();activeXhr=xhr;
      xhr.open('POST','/api/upload?token='+encodeURIComponent(tok)+'&filename='+encodeURIComponent(file.name));
      xhr.upload.onprogress=e=>{{if(e.lengthComputable)bar.style.width=Math.round((e.loaded/e.total)*100)+'%';}};
      xhr.onload=()=>res(xhr.status>=200&&xhr.status<300);
      xhr.onerror=()=>res(false);xhr.onabort=()=>res(false);
      xhr.send(file);
    }});
    activeXhr=null;if(!ok){{st.textContent='Upload stopped or failed for '+file.name;canBtn.style.display='none';upBtn.disabled=false;return;}}
  }}
  bar.style.width='100%';st.textContent='Upload complete!';queue=[];renderQueue();canBtn.style.display='none';
}};
function renderDownloads(){{
  const q=document.getElementById('q').value.toLowerCase();const box=document.getElementById('files');box.innerHTML='';
  const list=sharedFiles.filter(f=>f.name.toLowerCase().includes(q));
  if(!list.length){{box.innerHTML='<div class="meta">No matching files shared.</div>';return;}}
  for(const f of list){{const r=document.createElement('div');r.className='row';r.innerHTML='<span class="name"></span><span class="meta"></span><a class="btn" style="padding:6px 12px;font-size:13px">Download</a>';r.children[0].textContent=f.name;r.children[1].textContent=fmt(f.sizeBytes);r.children[2].href='/api/download/'+encodeURIComponent(f.fileId)+'?token='+encodeURIComponent(tok);box.appendChild(r);}}
}}
document.getElementById('q').oninput=renderDownloads;
async function loadFiles(){{const res=await fetch('/api/info?token='+encodeURIComponent(tok));if(!res.ok)return;const d=await res.json();sharedFiles=d.files||[];renderDownloads();}}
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
