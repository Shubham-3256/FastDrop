#![forbid(unsafe_code)]
#![doc = "Session lifecycle, pairing, authentication, negotiation, and reconnection coordination."]

use fastdrop_crypto::{DeviceIdentity, SessionKeys, KEY_SIZE_BYTES};
pub use fastdrop_protocol::{FailureCode, SessionState};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SessionSnapshot {
    pub session_id: String,
    pub state: SessionState,
    pub peer_id: String,
    pub sas_code: Option<String>,
}

#[derive(Debug)]
pub struct SessionController {
    pub session_id: String,
    pub peer_id: String,
    pub local_identity: DeviceIdentity,
    pub remote_public_key: Option<[u8; KEY_SIZE_BYTES]>,
    pub session_keys: Option<SessionKeys>,
    pub state: SessionState,
    pub is_initiator: bool,
}

impl SessionController {
    #[must_use]
    pub fn new(
        session_id: String,
        peer_id: String,
        local_seed: &[u8; KEY_SIZE_BYTES],
        is_initiator: bool,
    ) -> Self {
        let local_identity = DeviceIdentity::generate_from_seed(local_seed);
        Self {
            session_id,
            peer_id,
            local_identity,
            remote_public_key: None,
            session_keys: None,
            state: SessionState::Idle,
            is_initiator,
        }
    }

    /// Initiate pairing by transitioning state to Pairing and returning local public key.
    ///
    /// # Errors
    ///
    /// Returns [`SessionError`] if controller is not in Idle state.
    pub fn initiate_pairing(&mut self) -> Result<[u8; KEY_SIZE_BYTES], SessionError> {
        if self.state != SessionState::Idle {
            return Err(SessionError::InvalidStateTransition {
                current: self.state,
                target: SessionState::Pairing,
            });
        }

        self.state = SessionState::Pairing;
        Ok(self.local_identity.public_key)
    }

    /// Process remote peer's public key, derive session keys, and advance to Authenticating state.
    ///
    /// # Errors
    ///
    /// Returns [`SessionError`] if state is not Pairing.
    pub fn receive_remote_public_key(
        &mut self,
        remote_pk: [u8; KEY_SIZE_BYTES],
    ) -> Result<String, SessionError> {
        if self.state != SessionState::Pairing && self.state != SessionState::Idle {
            return Err(SessionError::InvalidStateTransition {
                current: self.state,
                target: SessionState::Authenticating,
            });
        }

        self.remote_public_key = Some(remote_pk);
        let keys = SessionKeys::derive(&self.local_identity, &remote_pk, self.is_initiator);
        let sas_code = keys.sas_code.clone();
        self.session_keys = Some(keys);

        self.state = SessionState::Authenticating;
        Ok(sas_code)
    }

    /// User confirms visual SAS code match.
    ///
    /// # Errors
    ///
    /// Returns [`SessionError`] if state is not Authenticating.
    pub fn confirm_sas_match(&mut self) -> Result<(), SessionError> {
        if self.state != SessionState::Authenticating {
            return Err(SessionError::InvalidStateTransition {
                current: self.state,
                target: SessionState::Ready,
            });
        }

        self.state = SessionState::Ready;
        Ok(())
    }

    /// User rejects visual SAS code match.
    pub fn reject_sas(&mut self) {
        self.state = SessionState::Failed(FailureCode::AuthFailed);
    }

    #[must_use]
    pub fn snapshot(&self) -> SessionSnapshot {
        SessionSnapshot {
            session_id: self.session_id.clone(),
            state: self.state,
            peer_id: self.peer_id.clone(),
            sas_code: self.session_keys.as_ref().map(|k| k.sas_code.clone()),
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum SessionError {
    InvalidStateTransition {
        current: SessionState,
        target: SessionState,
    },
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{SessionController, SessionState};

    #[test]
    fn complete_pairing_handshake_flow() {
        let seed_a = [10_u8; 32];
        let seed_b = [20_u8; 32];

        let mut controller_a = SessionController::new(
            String::from("sess-1"),
            String::from("peer-b"),
            &seed_a,
            true,
        );

        let mut controller_b = SessionController::new(
            String::from("sess-1"),
            String::from("peer-a"),
            &seed_b,
            false,
        );

        let pk_a = controller_a.initiate_pairing().expect("init pairing A");
        let pk_b = controller_b.initiate_pairing().expect("init pairing B");

        let sas_a = controller_a
            .receive_remote_public_key(pk_b)
            .expect("recv B pk at A");
        let sas_b = controller_b
            .receive_remote_public_key(pk_a)
            .expect("recv A pk at B");

        assert_eq!(sas_a, sas_b);

        controller_a.confirm_sas_match().expect("confirm SAS A");
        controller_b.confirm_sas_match().expect("confirm SAS B");

        assert_eq!(SessionState::Ready, controller_a.state);
        assert_eq!(SessionState::Ready, controller_b.state);
    }
}
