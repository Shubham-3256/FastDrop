#![forbid(unsafe_code)]

use fastdrop_protocol::{DeviceType, DuplicatePolicy, TransferProtocolMode, TransferState};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

fn now_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| i64::try_from(d.as_millis()).ok())
        .unwrap_or(0)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrustedDeviceRecord {
    pub device_id: String,
    pub alias: String,
    pub platform: DeviceType,
    pub fingerprint: String,
    pub trusted_at_epoch_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferHistoryRecord {
    pub transfer_id: String,
    pub direction: String,
    pub peer_id: String,
    pub peer_name: String,
    pub status: String,
    pub total_bytes: u64,
    pub transferred_bytes: u64,
    pub file_count: u32,
    pub summary_name: String,
    pub started_at_epoch_ms: i64,
    pub finished_at_epoch_ms: Option<i64>,
    pub error_message: Option<String>,
    pub saved_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettingsRecord {
    pub alias: String,
    pub download_dir: String,
    pub theme: String,
    pub transfer_port: u16,
    pub discovery_port: u16,
    pub requires_approval: bool,
    pub duplicate_policy: DuplicatePolicy,
    pub browser_gateway_enabled: bool,
    #[serde(default)]
    pub transfer_protocol: TransferProtocolMode,
}

pub struct LocalDatabase {
    conn: Mutex<Connection>,
}

impl LocalDatabase {
    /// Open (or create) local SQLite database and apply schema migrations.
    ///
    /// # Errors
    ///
    /// Returns error string if SQLite initialization or migration fails.
    pub fn open(db_path: &Path) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed creating database dir: {e}"))?;
        }
        let conn = Connection::open(db_path).map_err(|e| format!("SQLite open error: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        db.reconcile_interrupted_transfers()?;
        Ok(db)
    }

    fn migrate(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS devices (
                device_id TEXT PRIMARY KEY,
                alias TEXT NOT NULL,
                platform TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS trusted_devices (
                device_id TEXT PRIMARY KEY,
                alias TEXT NOT NULL,
                platform TEXT NOT NULL,
                fingerprint TEXT NOT NULL,
                trusted_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transfers (
                transfer_id TEXT PRIMARY KEY,
                direction TEXT NOT NULL,
                peer_id TEXT NOT NULL,
                peer_name TEXT NOT NULL,
                status TEXT NOT NULL,
                total_bytes INTEGER NOT NULL,
                transferred_bytes INTEGER NOT NULL,
                file_count INTEGER NOT NULL,
                summary_name TEXT NOT NULL,
                started_at INTEGER NOT NULL,
                finished_at INTEGER,
                error_message TEXT,
                saved_path TEXT
            );

            CREATE TABLE IF NOT EXISTS transfer_files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                transfer_id TEXT NOT NULL,
                file_id TEXT NOT NULL,
                relative_path TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                status TEXT NOT NULL,
                saved_path TEXT,
                FOREIGN KEY (transfer_id) REFERENCES transfers(transfer_id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS resume_checkpoints (
                transfer_id TEXT NOT NULL,
                file_id TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                bytes_verified INTEGER NOT NULL,
                part_path TEXT NOT NULL,
                updated_at INTEGER NOT NULL,
                PRIMARY KEY (transfer_id, file_id)
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| format!("SQLite schema migration error: {e}"))?;

        conn.execute(
            "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, ?1)",
            params![now_epoch_ms()],
        )
        .map_err(|e| format!("Failed recording migration version: {e}"))?;

        let has_saved_path: bool = conn
            .prepare("PRAGMA table_info(transfers)")
            .and_then(|mut s| {
                let mut rows = s.query([])?;
                while let Some(r) = rows.next()? {
                    let name: String = r.get(1)?;
                    if name == "saved_path" {
                        return Ok(true);
                    }
                }
                Ok(false)
            })
            .unwrap_or(false);
        if !has_saved_path {
            let _ = conn.execute("ALTER TABLE transfers ADD COLUMN saved_path TEXT", []);
        }

        Ok(())
    }

    /// Load persistent device ID or generate and store a new one.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn load_or_create_device_id(
        &self,
        default_alias: &str,
        platform: DeviceType,
    ) -> Result<String, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let existing: Result<String, _> =
            conn.query_row("SELECT device_id FROM devices LIMIT 1", [], |row| {
                row.get(0)
            });
        if let Ok(id) = existing {
            return Ok(id);
        }
        let new_id = format!("fd_{}", uuid::Uuid::new_v4().simple());
        let plat_str = serde_json::to_string(&platform).unwrap_or_else(|_| "\"unknown\"".into());
        conn.execute(
            "INSERT INTO devices (device_id, alias, platform, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![new_id, default_alias, plat_str, now_epoch_ms()],
        )
        .map_err(|e| format!("Failed persisting device_id: {e}"))?;
        Ok(new_id)
    }

    /// Load persisted settings merged with platform defaults.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn load_settings(&self, defaults: &AppSettingsRecord) -> Result<AppSettingsRecord, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT key, value FROM settings")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|e| e.to_string())?;

        let mut map = HashMap::new();
        for (k, v) in rows.flatten() {
            map.insert(k, v);
        }

        let mut cfg = defaults.clone();
        if let Some(v) = map.get("alias") {
            if !v.trim().is_empty() {
                cfg.alias.clone_from(v);
            }
        }
        if let Some(v) = map.get("download_dir") {
            if !v.trim().is_empty() {
                cfg.download_dir.clone_from(v);
            }
        }
        if let Some(v) = map.get("theme") {
            cfg.theme.clone_from(v);
        }
        if let Some(v) = map.get("transfer_port") {
            if let Ok(p) = v.parse::<u16>() {
                cfg.transfer_port = p;
            }
        }
        if let Some(v) = map.get("discovery_port") {
            if let Ok(p) = v.parse::<u16>() {
                cfg.discovery_port = p;
            }
        }
        if let Some(v) = map.get("requires_approval") {
            cfg.requires_approval = v == "true";
        }
        if let Some(v) = map.get("duplicate_policy") {
            if let Ok(dp) = serde_json::from_str::<DuplicatePolicy>(v) {
                cfg.duplicate_policy = dp;
            }
        }
        if let Some(v) = map.get("browser_gateway_enabled") {
            cfg.browser_gateway_enabled = v == "true";
        }
        if let Some(v) = map.get("transfer_protocol") {
            cfg.transfer_protocol = match v.as_str() {
                "parallel_tcp" => TransferProtocolMode::ParallelTcp,
                "quic" => TransferProtocolMode::Quic,
                _ => TransferProtocolMode::Auto,
            };
        }
        Ok(cfg)
    }

    /// Persist application settings atomically.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn save_settings(&self, cfg: &AppSettingsRecord) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let dp_json = serde_json::to_string(&cfg.duplicate_policy)
            .unwrap_or_else(|_| "\"keep_both\"".to_string());
        let pairs = [
            ("alias", cfg.alias.as_str()),
            ("download_dir", cfg.download_dir.as_str()),
            ("theme", cfg.theme.as_str()),
            ("transfer_port", &cfg.transfer_port.to_string()),
            ("discovery_port", &cfg.discovery_port.to_string()),
            (
                "requires_approval",
                if cfg.requires_approval {
                    "true"
                } else {
                    "false"
                },
            ),
            ("duplicate_policy", dp_json.as_str()),
            (
                "browser_gateway_enabled",
                if cfg.browser_gateway_enabled {
                    "true"
                } else {
                    "false"
                },
            ),
            (
                "transfer_protocol",
                match cfg.transfer_protocol {
                    TransferProtocolMode::Auto => "auto",
                    TransferProtocolMode::ParallelTcp => "parallel_tcp",
                    TransferProtocolMode::Quic => "quic",
                },
            ),
        ];
        for (k, v) in pairs {
            tx.execute(
                "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![k, v],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Trust a peer certificate fingerprint.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn upsert_trusted_device(&self, rec: &TrustedDeviceRecord) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let plat_str =
            serde_json::to_string(&rec.platform).unwrap_or_else(|_| "\"unknown\"".into());
        conn.execute(
            "INSERT INTO trusted_devices (device_id, alias, platform, fingerprint, trusted_at)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(device_id) DO UPDATE SET alias = excluded.alias, platform = excluded.platform, fingerprint = excluded.fingerprint, trusted_at = excluded.trusted_at",
            params![rec.device_id, rec.alias, plat_str, rec.fingerprint, rec.trusted_at_epoch_ms],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// List all trusted devices.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn list_trusted_devices(&self) -> Result<Vec<TrustedDeviceRecord>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT device_id, alias, platform, fingerprint, trusted_at FROM trusted_devices ORDER BY trusted_at DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                let plat_raw: String = row.get(2)?;
                let platform =
                    serde_json::from_str::<DeviceType>(&plat_raw).unwrap_or(DeviceType::Unknown);
                Ok(TrustedDeviceRecord {
                    device_id: row.get(0)?,
                    alias: row.get(1)?,
                    platform,
                    fingerprint: row.get(3)?,
                    trusted_at_epoch_ms: row.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?;
        Ok(rows.flatten().collect())
    }

    /// Revoke trust for a peer device.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn remove_trusted_device(&self, device_id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM trusted_devices WHERE device_id = ?1",
            params![device_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Record or update a transfer session in local history.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    #[allow(clippy::too_many_arguments)]
    pub fn upsert_transfer_history(
        &self,
        transfer_id: &str,
        direction: &str,
        peer_id: &str,
        peer_name: &str,
        state: TransferState,
        total_bytes: u64,
        transferred_bytes: u64,
        file_count: u32,
        summary_name: &str,
        error_message: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let status_str = serde_json::to_string(&state)
            .unwrap_or_else(|_| "\"FAILED\"".to_string())
            .trim_matches('"')
            .to_string();
        let now = now_epoch_ms();
        let finished_at = if state.is_terminal() { Some(now) } else { None };
        let total_i64 = i64::try_from(total_bytes).unwrap_or(i64::MAX);
        let xfer_i64 = i64::try_from(transferred_bytes).unwrap_or(i64::MAX);

        conn.execute(
            "INSERT INTO transfers (transfer_id, direction, peer_id, peer_name, status, total_bytes, transferred_bytes, file_count, summary_name, started_at, finished_at, error_message)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(transfer_id) DO UPDATE SET
               status = excluded.status,
               transferred_bytes = excluded.transferred_bytes,
               finished_at = COALESCE(excluded.finished_at, transfers.finished_at),
               error_message = COALESCE(excluded.error_message, transfers.error_message)",
            params![
                transfer_id,
                direction,
                peer_id,
                peer_name,
                status_str,
                total_i64,
                xfer_i64,
                file_count,
                summary_name,
                now,
                finished_at,
                error_message
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// List transfer history records (newest first).
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn list_transfer_history(
        &self,
        limit: usize,
    ) -> Result<Vec<TransferHistoryRecord>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let lim = i64::try_from(limit).unwrap_or(200);
        let mut stmt = conn
            .prepare(
                "SELECT transfer_id, direction, peer_id, peer_name, status, total_bytes, transferred_bytes, file_count, summary_name, started_at, finished_at, error_message, saved_path
                 FROM transfers ORDER BY started_at DESC LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![lim], |row| {
                let total_i64: i64 = row.get(5)?;
                let xfer_i64: i64 = row.get(6)?;
                Ok(TransferHistoryRecord {
                    transfer_id: row.get(0)?,
                    direction: row.get(1)?,
                    peer_id: row.get(2)?,
                    peer_name: row.get(3)?,
                    status: row.get(4)?,
                    total_bytes: u64::try_from(total_i64.max(0)).unwrap_or(0),
                    transferred_bytes: u64::try_from(xfer_i64.max(0)).unwrap_or(0),
                    file_count: row.get(7)?,
                    summary_name: row.get(8)?,
                    started_at_epoch_ms: row.get(9)?,
                    finished_at_epoch_ms: row.get(10)?,
                    error_message: row.get(11)?,
                    saved_path: row.get(12)?,
                })
            })
            .map_err(|e| e.to_string())?;
        Ok(rows.flatten().collect())
    }

    /// Reconcile any interrupted non-terminal transfers left over from a closed session.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn reconcile_interrupted_transfers(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let now = now_epoch_ms();
        conn.execute(
            "UPDATE transfers
             SET status = 'CANCELLED',
                 finished_at = COALESCE(finished_at, ?1),
                 error_message = COALESCE(error_message, 'Session ended before completion')
             WHERE status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED', 'REJECTED')",
            params![now],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Persist a completed file's destination path for history open/folder actions.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn set_transfer_saved_path(
        &self,
        transfer_id: &str,
        saved_path: &str,
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE transfers SET saved_path = COALESCE(saved_path, ?2) WHERE transfer_id = ?1",
            params![transfer_id, saved_path],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Delete a single history record by transfer ID.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn delete_transfer_history(&self, transfer_id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM transfers WHERE transfer_id = ?1",
            params![transfer_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Clear transfer history.
    ///
    /// # Errors
    ///
    /// Returns error string on SQLite failure.
    pub fn clear_transfer_history(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM transfers", [])
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{AppSettingsRecord, LocalDatabase, TrustedDeviceRecord};
    use fastdrop_protocol::{DeviceType, DuplicatePolicy, TransferProtocolMode, TransferState};
    use std::fs;

    #[test]
    fn sqlite_persists_device_settings_trusted_and_history() {
        let temp_dir = std::env::temp_dir().join("fastdrop_sqlite_test");
        let _ = fs::remove_dir_all(&temp_dir);
        let db = LocalDatabase::open(&temp_dir.join("fastdrop.db")).expect("open db");

        let dev_id = db
            .load_or_create_device_id("My PC", DeviceType::Windows)
            .expect("device id");
        assert_eq!(
            dev_id,
            db.load_or_create_device_id("My PC", DeviceType::Windows)
                .expect("device id 2")
        );

        let mut cfg = AppSettingsRecord {
            alias: "Test PC".to_string(),
            download_dir: temp_dir.display().to_string(),
            theme: "dark".to_string(),
            transfer_port: 53317,
            discovery_port: 53318,
            requires_approval: true,
            duplicate_policy: DuplicatePolicy::KeepBoth,
            browser_gateway_enabled: false,
            transfer_protocol: TransferProtocolMode::Auto,
        };
        cfg.alias = "Updated PC".to_string();
        db.save_settings(&cfg).expect("save settings");
        let loaded = db.load_settings(&cfg).expect("load settings");
        assert_eq!("Updated PC", loaded.alias);

        db.upsert_trusted_device(&TrustedDeviceRecord {
            device_id: "peer-1".to_string(),
            alias: "Phone".to_string(),
            platform: DeviceType::Android,
            fingerprint: "sha256:abcd".to_string(),
            trusted_at_epoch_ms: 1000,
        })
        .expect("trust");
        assert_eq!(1, db.list_trusted_devices().expect("list").len());

        db.upsert_transfer_history(
            "tx-1",
            "sent",
            "peer-1",
            "Phone",
            TransferState::Completed,
            1024,
            1024,
            1,
            "doc.pdf",
            None,
        )
        .expect("hist");
        let hist = db.list_transfer_history(50).expect("list hist");
        assert_eq!(1, hist.len());
        assert_eq!("COMPLETED", hist[0].status);

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
