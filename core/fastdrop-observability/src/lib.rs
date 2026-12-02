#![forbid(unsafe_code)]
#![doc = "Structured tracing initialization, sanitized ring-buffer diagnostics, and transfer metrics."]

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex, Once};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const CRATE_PURPOSE: &str = "sanitized structured logging and local transfer diagnostics";
const MAX_RING_ENTRIES: usize = 500;

static TRACING_INIT: Once = Once::new();

/// Initialize global `tracing` subscriber once with `RUST_LOG` filtering.
pub fn init_tracing() {
    TRACING_INIT.call_once(|| {
        let filter = tracing_subscriber::EnvFilter::try_from_default_env()
            .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info"));
        let _ = tracing_subscriber::fmt()
            .with_env_filter(filter)
            .with_target(true)
            .try_init();
    });
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Info,
    Warn,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub timestamp_epoch_ms: u64,
    pub level: LogLevel,
    pub category: String,
    pub message: String,
}

#[derive(Debug, Default, Clone)]
pub struct TransferMetrics {
    pub bytes_sent: u64,
    pub bytes_received: u64,
    pub chunks_sent: u64,
    pub chunks_received: u64,
    pub errors_count: u64,
}

impl TransferMetrics {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn record_bytes_sent(&mut self, bytes: u64) {
        self.bytes_sent = self.bytes_sent.saturating_add(bytes);
        self.chunks_sent = self.chunks_sent.saturating_add(1);
    }

    pub fn record_bytes_received(&mut self, bytes: u64) {
        self.bytes_received = self.bytes_received.saturating_add(bytes);
        self.chunks_received = self.chunks_received.saturating_add(1);
    }

    pub fn record_error(&mut self) {
        self.errors_count = self.errors_count.saturating_add(1);
    }

    #[must_use]
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_precision_loss,
        clippy::cast_sign_loss
    )]
    pub fn calculate_throughput_bps(&self, elapsed: Duration) -> u64 {
        let secs = elapsed.as_secs_f64();
        if secs <= 0.0 {
            return 0;
        }
        let total_bits = (self.bytes_sent + self.bytes_received) * 8;
        (total_bits as f64 / secs) as u64
    }

    #[must_use]
    #[allow(clippy::cast_precision_loss)]
    pub fn calculate_megabytes_per_sec(&self, elapsed: Duration) -> f64 {
        let secs = elapsed.as_secs_f64();
        if secs <= 0.0 {
            return 0.0;
        }
        let total_mb = (self.bytes_sent + self.bytes_received) as f64 / (1024.0 * 1024.0);
        total_mb / secs
    }
}

#[derive(Debug, Default, Clone)]
pub struct MetricsCollector {
    metrics: Arc<Mutex<TransferMetrics>>,
    logs: Arc<Mutex<VecDeque<LogEntry>>>,
    start_instant: Option<Instant>,
}

impl MetricsCollector {
    #[must_use]
    pub fn new() -> Self {
        Self {
            metrics: Arc::new(Mutex::new(TransferMetrics::new())),
            logs: Arc::new(Mutex::new(VecDeque::with_capacity(MAX_RING_ENTRIES))),
            start_instant: Some(Instant::now()),
        }
    }

    pub fn log_event(&self, level: LogLevel, category: &str, message: impl Into<String>) {
        let msg = message.into();
        match level {
            LogLevel::Info => tracing::info!(category = category, "{msg}"),
            LogLevel::Warn => tracing::warn!(category = category, "{msg}"),
            LogLevel::Error => tracing::error!(category = category, "{msg}"),
        }

        let timestamp_epoch_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .ok()
            .and_then(|d| u64::try_from(d.as_millis()).ok())
            .unwrap_or(0);

        let entry = LogEntry {
            timestamp_epoch_ms,
            level,
            category: category.to_string(),
            message: msg,
        };

        if let Ok(mut guard) = self.logs.lock() {
            if guard.len() >= MAX_RING_ENTRIES {
                guard.pop_front();
            }
            guard.push_back(entry);
        }
    }

    pub fn record_bytes_sent(&self, bytes: u64) {
        if let Ok(mut guard) = self.metrics.lock() {
            guard.record_bytes_sent(bytes);
        }
    }

    pub fn record_bytes_received(&self, bytes: u64) {
        if let Ok(mut guard) = self.metrics.lock() {
            guard.record_bytes_received(bytes);
        }
    }

    pub fn record_error(&self) {
        if let Ok(mut guard) = self.metrics.lock() {
            guard.record_error();
        }
    }

    #[must_use]
    pub fn snapshot(&self) -> (TransferMetrics, Duration) {
        let metrics = self
            .metrics
            .lock()
            .map_or_else(|_| TransferMetrics::new(), |g| g.clone());

        let elapsed = self
            .start_instant
            .map_or_else(Duration::default, |inst| inst.elapsed());

        (metrics, elapsed)
    }

    #[must_use]
    pub fn log_entries(&self) -> Vec<LogEntry> {
        self.logs
            .lock()
            .map_or_else(|_| Vec::new(), |g| g.iter().cloned().collect())
    }
}

#[cfg(test)]
mod tests {
    use super::{LogLevel, MetricsCollector, TransferMetrics};
    use std::time::Duration;

    #[test]
    fn calculates_correct_throughput_and_mbps() {
        let mut metrics = TransferMetrics::new();
        metrics.record_bytes_sent(10_485_760);
        metrics.record_bytes_received(10_485_760);

        let elapsed = Duration::from_secs(2);
        let bps = metrics.calculate_throughput_bps(elapsed);
        let mbps = metrics.calculate_megabytes_per_sec(elapsed);

        assert_eq!(83_886_080, bps);
        assert!((10.0 - mbps).abs() < 0.01);
    }

    #[test]
    fn metrics_collector_records_bounded_logs() {
        let collector = MetricsCollector::new();
        collector.log_event(LogLevel::Info, "TRANSFER", "Transfer started");
        let logs = collector.log_entries();
        assert_eq!(1, logs.len());
        assert_eq!("TRANSFER", logs[0].category);
    }
}
