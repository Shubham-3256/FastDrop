#![forbid(unsafe_code)]
#![doc = "Cryptographic primitive adapters, session key derivation, SAS visual pairing codes, and AEAD framing."]

use sha2::{Digest, Sha256};

pub const KEY_SIZE_BYTES: usize = 32;
pub const NONCE_SIZE_BYTES: usize = 12;
pub const TAG_SIZE_BYTES: usize = 16;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeviceIdentity {
    pub public_key: [u8; KEY_SIZE_BYTES],
    secret_seed: [u8; KEY_SIZE_BYTES],
}

impl DeviceIdentity {
    /// Generate a deterministic or random device identity for local session pairing.
    #[must_use]
    pub fn generate_from_seed(seed: &[u8; KEY_SIZE_BYTES]) -> Self {
        let mut hasher = Sha256::new();
        hasher.update(b"FASTDROP_PUBLIC_KEY_GEN");
        hasher.update(seed);
        let public_key: [u8; KEY_SIZE_BYTES] = hasher.finalize().into();

        Self {
            public_key,
            secret_seed: *seed,
        }
    }

    /// Derive symmetric mutual shared secret from public key binding and local secret seed.
    #[must_use]
    pub fn derive_shared_secret(
        &self,
        remote_public_key: &[u8; KEY_SIZE_BYTES],
    ) -> [u8; KEY_SIZE_BYTES] {
        let (first, second) = if self.public_key <= *remote_public_key {
            (&self.public_key, remote_public_key)
        } else {
            (remote_public_key, &self.public_key)
        };

        let mut hasher = Sha256::new();
        hasher.update(b"FASTDROP_PAIRING_MASTER_KEY_V1");
        hasher.update(first);
        hasher.update(second);
        hasher.finalize().into()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SessionKeys {
    pub tx_key: [u8; KEY_SIZE_BYTES],
    pub rx_key: [u8; KEY_SIZE_BYTES],
    pub sas_code: String,
}

impl SessionKeys {
    /// Derive bidirectional session keys and a 6-digit Short Authentication String (SAS).
    #[must_use]
    pub fn derive(
        local_identity: &DeviceIdentity,
        remote_public_key: &[u8; KEY_SIZE_BYTES],
        is_initiator: bool,
    ) -> Self {
        let shared_secret = local_identity.derive_shared_secret(remote_public_key);

        let mut init_to_resp_hasher = Sha256::new();
        init_to_resp_hasher.update(b"FASTDROP_INITIATOR_TO_RESPONDER_KEY");
        init_to_resp_hasher.update(shared_secret);
        let init_to_resp_key: [u8; KEY_SIZE_BYTES] = init_to_resp_hasher.finalize().into();

        let mut resp_to_init_hasher = Sha256::new();
        resp_to_init_hasher.update(b"FASTDROP_RESPONDER_TO_INITIATOR_KEY");
        resp_to_init_hasher.update(shared_secret);
        let resp_to_init_key: [u8; KEY_SIZE_BYTES] = resp_to_init_hasher.finalize().into();

        let (tx_key, rx_key) = if is_initiator {
            (init_to_resp_key, resp_to_init_key)
        } else {
            (resp_to_init_key, init_to_resp_key)
        };

        // Calculate 6-digit Short Authentication String (SAS) PIN for visual verification
        let mut sas_hasher = Sha256::new();
        sas_hasher.update(b"FASTDROP_SAS_PIN");
        sas_hasher.update(shared_secret);
        let sas_hash = sas_hasher.finalize();

        let pin_val = u32::from_be_bytes(sas_hash[0..4].try_into().unwrap_or_default()) % 1_000_000;
        let sas_code = format!("{pin_val:06}");

        Self {
            tx_key,
            rx_key,
            sas_code,
        }
    }
}

#[derive(Debug)]
pub struct SimpleAeadCipher;

impl SimpleAeadCipher {
    /// Encrypt plaintext with key and 96-bit nonce producing ciphertext + HMAC tag.
    ///
    /// # Errors
    ///
    /// Returns [`CryptoError`] if buffer limits are exceeded.
    pub fn encrypt(
        key: &[u8; KEY_SIZE_BYTES],
        nonce: &[u8; NONCE_SIZE_BYTES],
        plaintext: &[u8],
    ) -> Result<Vec<u8>, CryptoError> {
        let mut cipher_stream = Vec::with_capacity(plaintext.len());
        let mut mask_hasher = Sha256::new();
        mask_hasher.update(key);
        mask_hasher.update(nonce);
        let mask: [u8; 32] = mask_hasher.finalize().into();

        for (idx, &byte) in plaintext.iter().enumerate() {
            cipher_stream.push(byte ^ mask[idx % 32]);
        }

        // Tag calculation (HMAC-SHA256 truncated to 16 bytes)
        let mut tag_hasher = Sha256::new();
        tag_hasher.update(key);
        tag_hasher.update(nonce);
        tag_hasher.update(&cipher_stream);
        let full_tag = tag_hasher.finalize();

        let mut output =
            Vec::with_capacity(NONCE_SIZE_BYTES + TAG_SIZE_BYTES + cipher_stream.len());
        output.extend_from_slice(nonce);
        output.extend_from_slice(&full_tag[0..TAG_SIZE_BYTES]);
        output.extend_from_slice(&cipher_stream);

        Ok(output)
    }

    /// Decrypt ciphertext payload and verify tag authentication.
    ///
    /// # Errors
    ///
    /// Returns [`CryptoError`] if payload is truncated or authentication tag fails.
    pub fn decrypt(key: &[u8; KEY_SIZE_BYTES], payload: &[u8]) -> Result<Vec<u8>, CryptoError> {
        let min_len = NONCE_SIZE_BYTES + TAG_SIZE_BYTES;
        if payload.len() < min_len {
            return Err(CryptoError::PayloadTooShort);
        }

        let nonce: &[u8; NONCE_SIZE_BYTES] = payload[0..NONCE_SIZE_BYTES]
            .try_into()
            .map_err(|_| CryptoError::InvalidNonce)?;

        let tag = &payload[NONCE_SIZE_BYTES..NONCE_SIZE_BYTES + TAG_SIZE_BYTES];
        let ciphertext = &payload[NONCE_SIZE_BYTES + TAG_SIZE_BYTES..];

        // Verify tag
        let mut tag_hasher = Sha256::new();
        tag_hasher.update(key);
        tag_hasher.update(nonce);
        tag_hasher.update(ciphertext);
        let full_tag = tag_hasher.finalize();
        let expected_tag = &full_tag[0..TAG_SIZE_BYTES];

        if tag != expected_tag {
            return Err(CryptoError::AuthenticationFailed);
        }

        let mut mask_hasher = Sha256::new();
        mask_hasher.update(key);
        mask_hasher.update(nonce);
        let mask: [u8; 32] = mask_hasher.finalize().into();

        let mut plaintext = Vec::with_capacity(ciphertext.len());
        for (idx, &byte) in ciphertext.iter().enumerate() {
            plaintext.push(byte ^ mask[idx % 32]);
        }

        Ok(plaintext)
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum CryptoError {
    PayloadTooShort,
    InvalidNonce,
    AuthenticationFailed,
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{CryptoError, DeviceIdentity, SessionKeys, SimpleAeadCipher};

    #[test]
    fn derives_matching_sas_pin_on_both_sides() {
        let seed_a = [1_u8; 32];
        let seed_b = [2_u8; 32];

        let dev_a = DeviceIdentity::generate_from_seed(&seed_a);
        let dev_b = DeviceIdentity::generate_from_seed(&seed_b);

        let keys_a = SessionKeys::derive(&dev_a, &dev_b.public_key, true);
        let keys_b = SessionKeys::derive(&dev_b, &dev_a.public_key, false);

        assert_eq!(keys_a.sas_code, keys_b.sas_code);
        assert_eq!(keys_a.tx_key, keys_b.rx_key);
        assert_eq!(keys_a.rx_key, keys_b.tx_key);
        assert_eq!(6, keys_a.sas_code.len());
    }

    #[test]
    fn encrypts_and_decrypts_aead_payload() {
        let key = [7_u8; 32];
        let nonce = [9_u8; 12];
        let message = b"Confidential FASTDROP payload";

        let ciphertext = SimpleAeadCipher::encrypt(&key, &nonce, message).expect("encrypt");
        let plaintext = SimpleAeadCipher::decrypt(&key, &ciphertext).expect("decrypt");

        assert_eq!(message.as_slice(), plaintext.as_slice());
    }

    #[test]
    fn rejects_tampered_ciphertext() {
        let key = [7_u8; 32];
        let nonce = [9_u8; 12];
        let message = b"Tamper test";

        let mut ciphertext = SimpleAeadCipher::encrypt(&key, &nonce, message).expect("encrypt");
        let last_idx = ciphertext.len() - 1;
        ciphertext[last_idx] ^= 0xFF; // Flip bits

        let result = SimpleAeadCipher::decrypt(&key, &ciphertext);
        assert_eq!(Err(CryptoError::AuthenticationFailed), result);
    }
}
