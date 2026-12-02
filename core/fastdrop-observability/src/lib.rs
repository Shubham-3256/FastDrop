#![forbid(unsafe_code)]
#![doc = "Local diagnostics and metrics logging without recording secrets, file paths, or sensitive payloads."]

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub const CRATE_PURPOSE: &str = "safe local transfer diagnostics";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LogLevel {
    Info,
    Warn,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LogEntry {
    pub level: LogLevel,
    pub category: &'static str,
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
    logs: Arc<Mutex<Vec<LogEntry>>>,
    start_instant: Option<Instant>,
}

impl MetricsCollector {
    #[must_use]
    pub fn new() -> Self {
        Self {
            metrics: Arc::new(Mutex::new(TransferMetrics::new())),
            logs: Arc::new(Mutex::new(Vec::new())),
            start_instant: Some(Instant::now()),
        }
    }

    pub fn log_event(&self, level: LogLevel, category: &'static str, message: impl Into<String>) {
        let entry = LogEntry {
            level,
            category,
            message: message.into(),
        };

        if let Ok(mut guard) = self.logs.lock() {
            guard.push(entry);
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
        self.logs.lock().map_or_else(|_| Vec::new(), |g| g.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::{LogLevel, MetricsCollector, TransferMetrics};
    use std::time::Duration;

    #[test]
    fn calculates_correct_throughput_and_mbps() {
        let mut metrics = TransferMetrics::new();
        metrics.record_bytes_sent(10_485_760); // 10 MB sent
        metrics.record_bytes_received(10_485_760); // 10 MB received = 20 MB total

        let elapsed = Duration::from_secs(2);
        let bps = metrics.calculate_throughput_bps(elapsed);
        let mbps = metrics.calculate_megabytes_per_sec(elapsed);

        assert_eq!(83_886_080, bps); // 83.88 Mbps
        assert!((10.0 - mbps).abs() < 0.01);
    }

    #[test]
    fn metrics_collector_records_events_and_bytes() {
        let collector = MetricsCollector::new();

        collector.log_event(LogLevel::Info, "TRANSFER", "Transfer started");
        collector.record_bytes_sent(1024);
        collector.record_bytes_received(2048);

        let (snapshot, _elapsed) = collector.snapshot();
        assert_eq!(1024, snapshot.bytes_sent);
        assert_eq!(2048, snapshot.bytes_received);

        let logs = collector.log_entries();
        assert_eq!(1, logs.len());
        assert_eq!("TRANSFER", logs[0].category);
    }
}
