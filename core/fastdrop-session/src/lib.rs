#![forbid(unsafe_code)]
#![doc = "Session lifecycle, SAS pairing verification, and state transition coordination."]

use fastdrop_crypto::derive_sas_code;
pub use fastdrop_protocol::{FailureCode, TransferState};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SessionSnapshot {
    pub session_id: String,
    pub state: TransferState,
    pub peer_id: String,
    pub sas_code: Option<String>,
}

#[derive(Debug)]
pub struct SessionController {
    pub session_id: String,
    pub peer_id: String,
    pub local_fingerprint: String,
    pub remote_fingerprint: Option<String>,
    pub sas_code: Option<String>,
    pub state: TransferState,
    pub is_initiator: bool,
}

impl SessionController {
    #[must_use]
    pub fn new(
        session_id: String,
        peer_id: String,
        local_fingerprint: String,
        is_initiator: bool,
    ) -> Self {
        Self {
            session_id,
            peer_id,
            local_fingerprint,
            remote_fingerprint: None,
            sas_code: None,
            state: TransferState::Idle,
            is_initiator,
        }
    }

    /// Transition to `Connecting` / `Authenticating` with remote peer fingerprint and session nonce.
    ///
    /// # Errors
    ///
    /// Returns [`SessionError`] on invalid state transition.
    pub fn pair_with_fingerprint(
        &mut self,
        remote_fingerprint: String,
        nonce: &str,
    ) -> Result<String, SessionError> {
        if !self.state.can_transition_to(TransferState::Authenticating)
            && self.state != TransferState::Idle
        {
            return Err(SessionError::InvalidStateTransition {
                current: self.state,
                target: TransferState::Authenticating,
            });
        }
        let sas = derive_sas_code(&self.local_fingerprint, &remote_fingerprint, nonce);
        self.remote_fingerprint = Some(remote_fingerprint);
        self.sas_code = Some(sas.clone());
        self.state = TransferState::Authenticating;
        Ok(sas)
    }

    /// Confirm SAS/offer match and advance to `AwaitingAcceptance`.
    ///
    /// # Errors
    ///
    /// Returns [`SessionError`] if not in `Authenticating`.
    pub fn confirm_sas_match(&mut self) -> Result<(), SessionError> {
        if self.state != TransferState::Authenticating {
            return Err(SessionError::InvalidStateTransition {
                current: self.state,
                target: TransferState::AwaitingAcceptance,
            });
        }
        self.state = TransferState::AwaitingAcceptance;
        Ok(())
    }

    pub fn reject(&mut self) {
        self.state = TransferState::Rejected;
    }

    #[must_use]
    pub fn snapshot(&self) -> SessionSnapshot {
        SessionSnapshot {
            session_id: self.session_id.clone(),
            state: self.state,
            peer_id: self.peer_id.clone(),
            sas_code: self.sas_code.clone(),
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum SessionError {
    InvalidStateTransition {
        current: TransferState,
        target: TransferState,
    },
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{SessionController, TransferState};

    #[test]
    fn pairing_flow_derives_matching_sas() {
        let mut a = SessionController::new(
            "s1".to_string(),
            "peer-b".to_string(),
            "sha256:aaaa".to_string(),
            true,
        );
        let mut b = SessionController::new(
            "s1".to_string(),
            "peer-a".to_string(),
            "sha256:bbbb".to_string(),
            false,
        );

        let sas_a = a
            .pair_with_fingerprint("sha256:bbbb".to_string(), "nonce-99")
            .expect("pair a");
        let sas_b = b
            .pair_with_fingerprint("sha256:aaaa".to_string(), "nonce-99")
            .expect("pair b");
        assert_eq!(sas_a, sas_b);

        a.confirm_sas_match().expect("confirm a");
        assert_eq!(TransferState::AwaitingAcceptance, a.state);
    }
}
