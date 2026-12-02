# 09 — STORAGE SUBSYSTEM ANALYSIS

## 1. Storage Implementations Overview

Storage in FastDrop is implemented in two layers:
1. **Node Bridge Storage (`server.js`):** The actual disk I/O pipeline used by the web client.
2. **Rust Core Storage (`core/fastdrop-storage`):** The sandboxed, resume-capable storage writer designed for native builds.

---

## 2. Server Bridge Storage (`server.js`)

### A. Storage Directory
- **Path:** `d:\NEW_PROJECT\uploads`
- **Initialization:** Created at startup on line 11:
  ```javascript
  const UPLOADS_DIR = path.join(__dirname, 'uploads');
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  ```

### B. File ID Generation & Collision Avoidance
- **Generator:** `crypto.randomBytes(8).toString('hex')` (Line 254).
- **Collision Resistance:** 16 hexadecimal characters (64 bits of cryptographic entropy). File collision probability is virtually zero across billions of transfers.
- **Physical Naming Format:**
  `${UPLOADS_DIR}/${fileId}_${safeFileName}`
  *(Example: `d:\NEW_PROJECT\uploads\94d219320e569c22_presentation.pdf`)*

### C. Filename & Path Traversal Sanitization
- Implemented on line 252:
  ```javascript
  const rawFileName = parsedUrl.searchParams.get('name') || 'received_file.bin';
  const safeFileName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  ```
  - `path.basename()` strips all directory components (e.g. `../../etc/passwd` becomes `passwd`).
  - Regex replacement substitutes any characters outside alphanumeric, dot, underscore, and dash with `_`.
  - Directory traversal attacks are completely blocked.

### D. File Metadata & State Persistence
- Tracked in `fileStore = new Map()`:
  ```javascript
  const fileInfo = {
    fileId,           // 16-hex string
    fileName,         // Sanitized original name
    size,             // Total bytes written (integer)
    filePath,         // Absolute disk path
    sha256,           // 64-char hex SHA-256 hash string
    mimeType,         // Mapped MIME type based on extension
  };
  ```
- **Restart Behavior (CRITICAL):**
  - **The physical files persist on disk** in `d:\NEW_PROJECT\uploads`.
  - **The in-memory metadata (`fileStore`) is WIPED** upon server process restart.
  - If a client attempts to download an existing file with `GET /api/download/:fileId` after a server restart, the server returns HTTP `404 Not Found` because `fileStore.get(fileId)` returns `undefined`.

### E. File Size Limits & Backpressure
- **Streaming Pipeline:** Writes data chunks directly using `fs.createWriteStream`.
- **Heap Safety:** Large multi-gigabyte files (videos, ISO images) stream through Node without exceeding heap limits.
- **Maximum File Size:** Limited only by the host operating system's filesystem (NTFS on Windows supports up to 8 PB).

---

## 3. Rust Core Storage (`core/fastdrop-storage`)

The native Rust storage crate provides an enterprise-grade sandbox with additional protections:

### A. Path Validation (`sanitize_relative_path`)
Implemented in `core/fastdrop-storage/src/lib.rs` lines 46-77:
- **Null Byte Check:** Explicitly rejects strings containing `\0`.
- **Root/Absolute Check:** Rejects paths starting with `/`, `\`, or drive letters (`C:`).
- **Directory Traversal:** Rejects segments equal to `.` or `..`.
- **Segment Length Limits:** Max 255 bytes per segment, max 256 segments per path.
- **Windows Device Guard:** Explicitly rejects Windows reserved names:
  `CON`, `PRN`, `AUX`, `NUL`, `COM1` through `COM9`, `LPT1` through `LPT9`.

### B. Atomic Two-Phase Commit (`.part` Staging)
- During active transmission, data is written to a temporary staging file: `<destination>.part`.
- Only when all chunks are written and the full file's SHA-256 hash matches the declared manifest hash is `fs::rename()` invoked to atomically commit the final file.

### C. Chunk Bitmap Resume (`ChunkBitmap`)
- Implements a bitset tracking completed chunk indices.
- Allows partial transfers to query missing chunks and resume without restarting from byte 0.

---

## 4. Comparison Table: Bridge vs. Rust Storage

| Feature | Server Bridge (`server.js`) | Rust Core (`fastdrop-storage`) |
| :--- | :--- | :--- |
| **Storage Directory** | `./uploads` | Configurable `PathBuf` download directory |
| **Path Traversal Guard** | `path.basename` + regex replacement | Comprehensive parsing & segment validation |
| **Windows Reserved Names** | Replaces colons; basename used | Explicit rejection matrix (`CON`, `PRN`, etc.) |
| **Integrity Hashing** | SHA-256 computed on stream end | SHA-256 verified per chunk & whole file |
| **Interrupted Resume** | No (Full re-upload required) | Yes (`ChunkBitmap` bitset tracking) |
| **Atomic File Commit** | Direct write | Two-phase `.part` file commit |
| **Metadata Persistence** | In-Memory `Map` (lost on restart) | On-disk state files |
