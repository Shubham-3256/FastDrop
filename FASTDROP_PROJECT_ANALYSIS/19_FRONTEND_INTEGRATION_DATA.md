# 19 — FRONTEND INTEGRATION DATA (MACHINE-READABLE SPEC)

```yaml
project:
  name: "FastDrop"
  version: "0.1.0"
  status: "active_development"
  repository_root: "d:/NEW_PROJECT"

frontend:
  framework: "vanilla_html_css_js"
  entry: "web-client/index.html"
  directory: "web-client"
  assets:
    html: "web-client/index.html"
    css: "web-client/styles.css"
    js: "web-client/app.js"

backend:
  runtime: "node.js"
  server: "server.js"
  host: "0.0.0.0"
  port: 8080
  core_engine: "rust_workspace_core"
  rust_status: "compiled_passing_tests_decoupled_from_node"

communication:
  frontend_to_backend: "REST_HTTP_AND_SSE"
  backend_to_device: "LOCAL_WIFI_HOTSPOT_LAN"
  discovery_protocol: "HTTP_POLLING_AND_REGISTRY_LEASES"
  signaling_protocol: "SERVER_SENT_EVENTS"
  streaming_protocol: "RAW_HTTP_BINARY_STREAM_XHR"

endpoints:
  health:
    path: "/health"
    method: "GET"
    response:
      status: "ok"
      version: "0.1.0"
  discovery_register:
    path: "/api/discovery/register"
    method: "POST"
    payload: ["deviceId", "deviceName", "deviceType", "pin"]
    lease_ttl_ms: 120000
    heartbeat_frequency_ms: 4000
  discovery_peers:
    path: "/api/discovery/peers"
    method: "GET"
    polling_interval_ms: 2500
  discovery_unregister:
    path: "/api/discovery/unregister"
    method: "POST"
    payload: ["deviceId"]
  pairing_initiate:
    path: "/api/pair/initiate"
    method: "POST"
    payload: ["pin", "senderName"]
  pairing_respond:
    path: "/api/pair/respond"
    method: "POST"
    payload: ["pin", "accepted"]
  upload:
    path: "/api/upload"
    method: "POST"
    query_params: ["pin", "name"]
    body_format: "application/octet-stream"
  download:
    path: "/api/download/:fileId"
    method: "GET"
    headers: ["Content-Disposition", "Content-Type", "Content-Length"]

sse:
  endpoint: "/api/events"
  query_param: "pin"
  events:
    - name: "CONNECTED"
      fields: ["type", "pin"]
    - name: "PEERS_UPDATED"
      fields: ["type"]
    - name: "PAIR_REQUEST"
      fields: ["type", "senderName", "pin"]
    - name: "PAIR_RESPONSE"
      fields: ["type", "accepted", "pin"]
    - name: "UPLOAD_PROGRESS"
      fields: ["type", "fileId", "fileName", "transferred"]
    - name: "FILE_AVAILABLE"
      fields: ["type", "file", "downloadUrl"]

flows:
  receive:
    status: "WORKING"
    steps:
      - "open_view_receiver"
      - "generate_random_6_digit_pin"
      - "register_device_api"
      - "start_heartbeat_timer_4s"
      - "subscribe_sse_pin"
      - "receive_pair_request"
      - "user_accepts_modal"
      - "stream_progress_sse"
      - "receive_file_available"
      - "user_clicks_download"
  send:
    status: "WORKING"
    steps:
      - "open_view_file_select"
      - "stage_files_in_queue"
      - "open_view_discovery"
      - "poll_peers_api"
      - "select_peer_or_enter_pin"
      - "subscribe_sse_pin"
      - "post_pair_initiate"
      - "await_pair_response_sse"
      - "xhr_post_binary_upload"
      - "track_xhr_progress"
      - "display_completion_screen"
  multi_file_batch:
    status: "PARTIAL_DROPS_AFTER_FIRST_FILE"
    limitation: "app.js line 437 only reads queueFiles[0]"

storage:
  location: "d:/NEW_PROJECT/uploads"
  naming_format: "{fileId}_{sanitizedFileName}"
  file_id_entropy: "16_char_hex"
  integrity_hash: "SHA-256"
  persistence: "FILES_PERSIST_ON_DISK_METADATA_LOST_ON_RESTART"

security:
  encryption: "PLAINTEXT_OVER_LOCAL_WIFI_HTTP"
  native_core_encryption: "CHACHA20_POLY1305_NOT_LINKED_TO_WEB"
  authentication: "HUMAN_VERIFIED_6_DIGIT_PIN_AND_MODAL_CONFIRMATION"
  authorization: "RECEIVER_EXPLICIT_ACCEPTANCE_REQUIRED"
  path_traversal: "ENFORCED_BASENAME_AND_REGEX_SANITIZATION"
  rate_limits: "JSON_BODY_LIMITED_TO_1MB"

frontend_status:
  discovery: "WORKING"
  pairing: "WORKING"
  single_upload: "WORKING"
  batch_upload: "BROKEN"
  progress: "WORKING"
  download: "WORKING"
  pause_resume: "BROKEN"
  camera_qr: "MOCKED"

critical_mismatches:
  - id: "MIS-01"
    summary: "Multi-file queue drops files after index 0"
    severity: "HIGH"
  - id: "MIS-02"
    summary: "Pause button toggles label but does not pause network stream"
    severity: "MEDIUM"
  - id: "MIS-03"
    summary: "Camera QR scanner modal simulates match instead of accessing camera"
    severity: "LOW"
  - id: "MIS-04"
    summary: "FileStore in-memory map loses download keys on daemon restart"
    severity: "MEDIUM"

critical_files:
  - "server.js"
  - "web-client/index.html"
  - "web-client/styles.css"
  - "web-client/app.js"
  - "tests/integration/e2e_integration_suite.js"

known_issues:
  - "BUG-01: Multi-file queue drop"
  - "BUG-02: No-op pause button"
  - "BUG-03: In-memory fileStore wipe on restart"
  - "ISSUE-04: iOS Safari auto-lock background timer throttle"
  - "ISSUE-05: Missing SSE event replay buffer"
```
