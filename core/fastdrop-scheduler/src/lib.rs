#![forbid(unsafe_code)]
#![doc = "Scheduling layer for multi-receiver 1-to-N file transfers, bandwidth allocation, and per-receiver progress control."]

use fastdrop_storage::ChunkBitmap;
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReceiverState {
    PendingApproval,
    Active,
    Paused,
    Completed,
    Failed(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReceiverProgress {
    pub receiver_id: String,
    pub display_name: String,
    pub state: ReceiverState,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
    pub chunks_completed: u64,
    pub total_chunks: u64,
}

#[derive(Debug)]
pub struct MultiReceiverScheduler {
    transfer_id: String,
    total_bytes: u64,
    total_chunks: u64,
    receivers: HashMap<String, ReceiverRecord>,
}

#[derive(Debug)]
struct ReceiverRecord {
    display_name: String,
    state: ReceiverState,
    bitmap: ChunkBitmap,
    bytes_transferred: u64,
}

impl MultiReceiverScheduler {
    #[must_use]
    pub fn new(transfer_id: String, total_bytes: u64, total_chunks: u64) -> Self {
        Self {
            transfer_id,
            total_bytes,
            total_chunks,
            receivers: HashMap::new(),
        }
    }

    #[must_use]
    pub fn transfer_id(&self) -> &str {
        &self.transfer_id
    }

    /// Add a new receiver to the transfer schedule in `PendingApproval` state.
    ///
    /// # Errors
    ///
    /// Returns [`SchedulerError`] if receiver ID is duplicate or empty.
    pub fn add_receiver(
        &mut self,
        receiver_id: String,
        display_name: String,
    ) -> Result<(), SchedulerError> {
        if receiver_id.trim().is_empty() {
            return Err(SchedulerError::InvalidReceiverId);
        }

        if self.receivers.contains_key(&receiver_id) {
            return Err(SchedulerError::DuplicateReceiverId(receiver_id));
        }

        let record = ReceiverRecord {
            display_name,
            state: ReceiverState::PendingApproval,
            bitmap: ChunkBitmap::new(self.total_chunks),
            bytes_transferred: 0,
        };

        self.receivers.insert(receiver_id, record);
        Ok(())
    }

    /// Approve a pending receiver, transitioning it to Active state.
    ///
    /// # Errors
    ///
    /// Returns [`SchedulerError`] if receiver is not found.
    pub fn approve_receiver(&mut self, receiver_id: &str) -> Result<(), SchedulerError> {
        let record = self
            .receivers
            .get_mut(receiver_id)
            .ok_or_else(|| SchedulerError::ReceiverNotFound(receiver_id.to_string()))?;

        record.state = ReceiverState::Active;
        Ok(())
    }

    /// Pause active transfer for a specific receiver.
    ///
    /// # Errors
    ///
    /// Returns [`SchedulerError`] if receiver is not found.
    pub fn pause_receiver(&mut self, receiver_id: &str) -> Result<(), SchedulerError> {
        let record = self
            .receivers
            .get_mut(receiver_id)
            .ok_or_else(|| SchedulerError::ReceiverNotFound(receiver_id.to_string()))?;

        record.state = ReceiverState::Paused;
        Ok(())
    }

    /// Resume paused transfer for a specific receiver.
    ///
    /// # Errors
    ///
    /// Returns [`SchedulerError`] if receiver is not found.
    pub fn resume_receiver(&mut self, receiver_id: &str) -> Result<(), SchedulerError> {
        let record = self
            .receivers
            .get_mut(receiver_id)
            .ok_or_else(|| SchedulerError::ReceiverNotFound(receiver_id.to_string()))?;

        record.state = ReceiverState::Active;
        Ok(())
    }

    /// Update chunk completion and byte progress for a receiver.
    ///
    /// # Errors
    ///
    /// Returns [`SchedulerError`] if receiver is not found or in an inactive state.
    pub fn record_chunk_completed(
        &mut self,
        receiver_id: &str,
        chunk_index: u64,
        chunk_bytes: u64,
    ) -> Result<bool, SchedulerError> {
        let record = self
            .receivers
            .get_mut(receiver_id)
            .ok_or_else(|| SchedulerError::ReceiverNotFound(receiver_id.to_string()))?;

        if record.state != ReceiverState::Active {
            return Err(SchedulerError::ReceiverNotActive(receiver_id.to_string()));
        }

        let is_new = record.bitmap.mark_completed(chunk_index);
        if is_new {
            record.bytes_transferred = record.bytes_transferred.saturating_add(chunk_bytes);
        }

        if record.bitmap.is_fully_completed() {
            record.state = ReceiverState::Completed;
        }

        Ok(record.state == ReceiverState::Completed)
    }

    /// Get list of next pending chunk indices that should be dispatched to active receivers.
    #[must_use]
    pub fn get_active_receivers(&self) -> Vec<String> {
        self.receivers
            .iter()
            .filter_map(|(id, record)| {
                if record.state == ReceiverState::Active {
                    Some(id.clone())
                } else {
                    None
                }
            })
            .collect()
    }

    /// Snapshot progress for all registered receivers.
    #[must_use]
    pub fn progress_snapshot(&self) -> Vec<ReceiverProgress> {
        self.receivers
            .iter()
            .map(|(id, record)| {
                let mut completed_count = 0_u64;
                for idx in 0..self.total_chunks {
                    if record.bitmap.is_completed(idx) {
                        completed_count += 1;
                    }
                }

                ReceiverProgress {
                    receiver_id: id.clone(),
                    display_name: record.display_name.clone(),
                    state: record.state.clone(),
                    bytes_transferred: record.bytes_transferred,
                    total_bytes: self.total_bytes,
                    chunks_completed: completed_count,
                    total_chunks: self.total_chunks,
                }
            })
            .collect()
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum SchedulerError {
    InvalidReceiverId,
    DuplicateReceiverId(String),
    ReceiverNotFound(String),
    ReceiverNotActive(String),
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{MultiReceiverScheduler, ReceiverState, SchedulerError};

    #[test]
    fn multi_receiver_scheduler_tracks_independent_progress() {
        let mut scheduler = MultiReceiverScheduler::new(
            String::from("tx-multi-1"),
            10_000, // 10 KB total
            10,     // 10 chunks
        );

        scheduler
            .add_receiver(String::from("rx-1"), String::from("Phone A"))
            .expect("add rx-1");
        scheduler
            .add_receiver(String::from("rx-2"), String::from("Phone B"))
            .expect("add rx-2");

        scheduler.approve_receiver("rx-1").expect("approve rx-1");
        scheduler.approve_receiver("rx-2").expect("approve rx-2");

        let active = scheduler.get_active_receivers();
        assert_eq!(2, active.len());

        // Pause rx-2
        scheduler.pause_receiver("rx-2").expect("pause rx-2");

        // Record chunks for rx-1
        for i in 0..10 {
            scheduler
                .record_chunk_completed("rx-1", i, 1000)
                .expect("record rx-1 chunk");
        }

        let snap = scheduler.progress_snapshot();
        let rx1_snap = snap
            .iter()
            .find(|r| r.receiver_id == "rx-1")
            .expect("rx1 snap");
        let rx2_snap = snap
            .iter()
            .find(|r| r.receiver_id == "rx-2")
            .expect("rx2 snap");

        assert_eq!(ReceiverState::Completed, rx1_snap.state);
        assert_eq!(10, rx1_snap.chunks_completed);
        assert_eq!(10_000, rx1_snap.bytes_transferred);

        assert_eq!(ReceiverState::Paused, rx2_snap.state);
        assert_eq!(0, rx2_snap.chunks_completed);

        // Resume rx-2 and fail record before error
        assert_eq!(
            Err(SchedulerError::ReceiverNotActive(String::from("rx-2"))),
            scheduler.record_chunk_completed("rx-2", 0, 1000)
        );

        scheduler.resume_receiver("rx-2").expect("resume rx-2");
        assert!(scheduler.record_chunk_completed("rx-2", 0, 1000).is_ok());
    }
}
