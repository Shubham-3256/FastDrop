#![forbid(unsafe_code)]
#![doc = "`FastDrop` 2.0 TLS 1.3 identity management, SPKI/DER certificate fingerprint pinning, SAS verification, session tokens, and rate limiting."]

use hmac::{Hmac, Mac};
use rand::rngs::OsRng;
use rand::RngCore;
use rcgen::{CertificateParams, DistinguishedName, DnType, KeyPair, PKCS_ECDSA_P256_SHA256};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::crypto::{verify_tls12_signature, verify_tls13_signature, CryptoProvider};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer, ServerName, UnixTime};
use rustls::{DigitallySignedStruct, Error as RustlsError, ServerConfig, SignatureScheme};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use subtle::ConstantTimeEq;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone)]
pub struct DeviceTlsIdentity {
    pub device_id: String,
    pub cert_pem: String,
    pub key_pem: String,
    pub cert_der: Vec<u8>,
    pub key_der: Vec<u8>,
    pub fingerprint: String,
}

impl DeviceTlsIdentity {
    /// Generate a new persistent ECDSA P-256 self-signed identity certificate.
    ///
    /// # Errors
    ///
    /// Returns [`SecurityError`] if keypair or certificate generation fails.
    pub fn generate(device_id: &str, alias: &str) -> Result<Self, SecurityError> {
        let key_pair = KeyPair::generate_for(&PKCS_ECDSA_P256_SHA256)
            .map_err(|e| SecurityError::CertGeneration(e.to_string()))?;

        let mut params = CertificateParams::new(vec![
            String::from("localhost"),
            String::from("fastdrop.local"),
            device_id.to_string(),
        ])
        .map_err(|e| SecurityError::CertGeneration(e.to_string()))?;

        let mut dn = DistinguishedName::new();
        dn.push(DnType::CommonName, alias);
        dn.push(DnType::OrganizationName, "FastDrop P2P");
        params.distinguished_name = dn;

        let cert = params
            .self_signed(&key_pair)
            .map_err(|e| SecurityError::CertGeneration(e.to_string()))?;

        let cert_der = cert.der().to_vec();
        let key_der = key_pair.serialize_der();
        let cert_pem = cert.pem();
        let key_pem = key_pair.serialize_pem();
        let fingerprint = compute_cert_fingerprint(&cert_der);

        Ok(Self {
            device_id: device_id.to_string(),
            cert_pem,
            key_pem,
            cert_der,
            key_der,
            fingerprint,
        })
    }

    /// Load persisted certificate/key from disk, or generate and store a new one.
    ///
    /// # Errors
    ///
    /// Returns [`SecurityError`] on filesystem or key generation errors.
    pub fn load_or_create(
        identity_dir: &Path,
        device_id: &str,
        alias: &str,
    ) -> Result<Self, SecurityError> {
        fs::create_dir_all(identity_dir)?;
        let cert_path = identity_dir.join("device_cert.der");
        let key_path = identity_dir.join("device_key.der");
        let cert_pem_path = identity_dir.join("device_cert.pem");
        let key_pem_path = identity_dir.join("device_key.pem");

        if cert_path.is_file() && key_path.is_file() {
            if let (Ok(cert_der), Ok(key_der)) = (fs::read(&cert_path), fs::read(&key_path)) {
                if !cert_der.is_empty() && !key_der.is_empty() {
                    let cert_pem = fs::read_to_string(&cert_pem_path).unwrap_or_default();
                    let key_pem = fs::read_to_string(&key_pem_path).unwrap_or_default();
                    let fingerprint = compute_cert_fingerprint(&cert_der);
                    return Ok(Self {
                        device_id: device_id.to_string(),
                        cert_pem,
                        key_pem,
                        cert_der,
                        key_der,
                        fingerprint,
                    });
                }
            }
        }

        let created = Self::generate(device_id, alias)?;
        fs::write(&cert_path, &created.cert_der)?;
        fs::write(&key_path, &created.key_der)?;
        fs::write(&cert_pem_path, &created.cert_pem)?;
        fs::write(&key_pem_path, &created.key_pem)?;
        Ok(created)
    }

    /// Build a `rustls::ServerConfig` using this device's ECDSA certificate.
    ///
    /// # Errors
    ///
    /// Returns [`SecurityError`] if TLS configuration fails.
    pub fn build_server_tls_config(&self) -> Result<Arc<ServerConfig>, SecurityError> {
        let provider = Arc::new(rustls::crypto::ring::default_provider());
        let cert = CertificateDer::from(self.cert_der.clone());
        let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(self.key_der.clone()));

        let mut cfg = ServerConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()
            .map_err(|e| SecurityError::TlsConfig(e.to_string()))?
            .with_no_client_auth()
            .with_single_cert(vec![cert], key)
            .map_err(|e| SecurityError::TlsConfig(e.to_string()))?;

        cfg.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
        Ok(Arc::new(cfg))
    }
}

/// Compute canonical `sha256:<hex>` fingerprint of a DER-encoded X.509 certificate.
#[must_use]
pub fn compute_cert_fingerprint(cert_der: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(cert_der);
    let digest = hasher.finalize();
    format!("sha256:{}", hex::encode(digest))
}

/// Derive a 6-digit Short Authentication String (SAS) bound to both device fingerprints and session nonce.
#[must_use]
pub fn derive_sas_code(local_fingerprint: &str, remote_fingerprint: &str, nonce: &str) -> String {
    let (first, second) = if local_fingerprint <= remote_fingerprint {
        (local_fingerprint, remote_fingerprint)
    } else {
        (remote_fingerprint, local_fingerprint)
    };

    let Ok(mut mac) = HmacSha256::new_from_slice(b"FASTDROP_2_SAS_V1") else {
        return String::from("000000");
    };
    mac.update(first.as_bytes());
    mac.update(b"|");
    mac.update(second.as_bytes());
    mac.update(b"|");
    mac.update(nonce.as_bytes());
    let tag = mac.finalize().into_bytes();
    let val = u32::from_be_bytes([tag[0], tag[1], tag[2], tag[3]]) % 1_000_000;
    format!("{val:06}")
}

/// Generate a cryptographically random 256-bit hex token.
#[must_use]
pub fn generate_secure_token() -> String {
    let mut bytes = [0_u8; 32];
    OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

/// Custom `rustls` certificate verifier that verifies cryptographic TLS handshake signatures
/// and enforces either an exact pinned SHA-256 certificate fingerprint or records the observed
/// fingerprint during an initial TOFU discovery/pairing probe.
#[derive(Debug)]
pub struct PinnedPeerCertVerifier {
    expected_fingerprint: Option<String>,
    observed_fingerprint: Arc<Mutex<Option<String>>>,
    provider: Arc<CryptoProvider>,
}

impl PinnedPeerCertVerifier {
    #[must_use]
    pub fn pinned(expected_fingerprint: String) -> Self {
        Self {
            expected_fingerprint: Some(expected_fingerprint),
            observed_fingerprint: Arc::new(Mutex::new(None)),
            provider: Arc::new(rustls::crypto::ring::default_provider()),
        }
    }

    #[must_use]
    pub fn probe(observed_out: Arc<Mutex<Option<String>>>) -> Self {
        Self {
            expected_fingerprint: None,
            observed_fingerprint: observed_out,
            provider: Arc::new(rustls::crypto::ring::default_provider()),
        }
    }

    /// Verify a DER-encoded peer certificate against the pinned fingerprint.
    ///
    /// # Errors
    ///
    /// Returns an error string when the certificate fingerprint does not match.
    pub fn verify_cert_der(&self, cert_der: &[u8]) -> Result<(), String> {
        let actual_fp = compute_cert_fingerprint(cert_der);
        if let Ok(mut guard) = self.observed_fingerprint.lock() {
            *guard = Some(actual_fp.clone());
        }
        if let Some(ref expected) = self.expected_fingerprint {
            let matches: bool = actual_fp.as_bytes().ct_eq(expected.as_bytes()).into();
            if !matches {
                return Err(format!(
                    "Peer certificate fingerprint mismatch: expected {expected}, got {actual_fp}"
                ));
            }
        }
        Ok(())
    }
}

impl ServerCertVerifier for PinnedPeerCertVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, RustlsError> {
        let actual_fp = compute_cert_fingerprint(end_entity.as_ref());

        if let Ok(mut guard) = self.observed_fingerprint.lock() {
            *guard = Some(actual_fp.clone());
        }

        if let Some(ref expected) = self.expected_fingerprint {
            let matches: bool = actual_fp.as_bytes().ct_eq(expected.as_bytes()).into();
            if !matches {
                return Err(RustlsError::General(format!(
                    "Peer certificate fingerprint mismatch: expected {expected}, got {actual_fp}"
                )));
            }
        }

        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, RustlsError> {
        verify_tls12_signature(
            message,
            cert,
            dss,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, RustlsError> {
        verify_tls13_signature(
            message,
            cert,
            dss,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.provider
            .signature_verification_algorithms
            .supported_schemes()
    }
}

/// Build a `rustls::ClientConfig` pinned to a specific peer SHA-256 certificate fingerprint.
#[must_use]
pub fn build_pinned_client_tls_config(expected_fingerprint: String) -> rustls::ClientConfig {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .unwrap_or_else(|_| {
            // Safe fallback cannot fail with ring provider + safe default versions,
            // but keep unreachable path panic-free for workspace lints.
            rustls::ClientConfig::builder()
        })
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(PinnedPeerCertVerifier::pinned(
            expected_fingerprint,
        )))
        .with_no_client_auth()
}

/// Build a `rustls::ClientConfig` that cryptographically verifies handshake signatures and captures
/// the remote leaf certificate fingerprint for verification before trusting.
#[must_use]
pub fn build_probe_client_tls_config(
    observed_out: Arc<Mutex<Option<String>>>,
) -> rustls::ClientConfig {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .unwrap_or_else(|_| rustls::ClientConfig::builder())
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(PinnedPeerCertVerifier::probe(observed_out)))
        .with_no_client_auth()
}

#[derive(Debug, Clone)]
pub struct SessionTokenRecord {
    pub transfer_id: Option<String>,
    pub peer_device_id: String,
    pub peer_fingerprint: String,
    pub expires_at: Instant,
}

#[derive(Debug, Default)]
pub struct SessionTokenManager {
    tokens: Mutex<HashMap<String, SessionTokenRecord>>,
}

impl SessionTokenManager {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Issue a new expiring session token bound to a remote device identity.
    #[must_use]
    pub fn issue(
        &self,
        peer_device_id: String,
        peer_fingerprint: String,
        ttl: Duration,
    ) -> (String, u64) {
        let token = generate_secure_token();
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .ok()
            .and_then(|d| u64::try_from(d.as_millis()).ok())
            .unwrap_or(0);
        let ttl_ms = u64::try_from(ttl.as_millis()).unwrap_or(900_000);
        let expires_at_epoch_ms = now_ms.saturating_add(ttl_ms);

        let record = SessionTokenRecord {
            transfer_id: None,
            peer_device_id,
            peer_fingerprint,
            expires_at: Instant::now() + ttl,
        };

        if let Ok(mut map) = self.tokens.lock() {
            let now = Instant::now();
            map.retain(|_, v| v.expires_at > now);
            map.insert(token.clone(), record);
        }

        (token, expires_at_epoch_ms)
    }

    /// Validate a bearer token in constant time and return its record if unexpired.
    #[must_use]
    pub fn verify(&self, candidate: &str) -> Option<SessionTokenRecord> {
        let Ok(mut map) = self.tokens.lock() else {
            return None;
        };
        let now = Instant::now();
        map.retain(|_, v| v.expires_at > now);

        for (stored, record) in map.iter() {
            let eq: bool = stored.as_bytes().ct_eq(candidate.as_bytes()).into();
            if eq {
                return Some(record.clone());
            }
        }
        None
    }

    pub fn bind_transfer(&self, candidate: &str, transfer_id: &str) {
        if let Ok(mut map) = self.tokens.lock() {
            for (stored, record) in map.iter_mut() {
                let eq: bool = stored.as_bytes().ct_eq(candidate.as_bytes()).into();
                if eq {
                    record.transfer_id = Some(transfer_id.to_string());
                    break;
                }
            }
        }
    }

    pub fn revoke(&self, candidate: &str) {
        if let Ok(mut map) = self.tokens.lock() {
            map.retain(|stored, _| !bool::from(stored.as_bytes().ct_eq(candidate.as_bytes())));
        }
    }
}

/// Sliding-window per-key rate limiter for pairing and unauthorized endpoints.
#[derive(Debug)]
pub struct RateLimiter {
    max_requests: usize,
    window: Duration,
    buckets: Mutex<HashMap<String, Vec<Instant>>>,
}

impl RateLimiter {
    #[must_use]
    pub fn new(max_requests: usize, window: Duration) -> Self {
        Self {
            max_requests,
            window,
            buckets: Mutex::new(HashMap::new()),
        }
    }

    #[must_use]
    pub fn check_and_record(&self, key: &str) -> bool {
        let Ok(mut map) = self.buckets.lock() else {
            return false;
        };
        let now = Instant::now();
        let entry = map.entry(key.to_string()).or_default();
        entry.retain(|t| now.saturating_duration_since(*t) <= self.window);
        if entry.len() >= self.max_requests {
            return false;
        }
        entry.push(now);
        true
    }
}

#[derive(Debug)]
pub enum SecurityError {
    Io(std::io::Error),
    CertGeneration(String),
    TlsConfig(String),
}

impl From<std::io::Error> for SecurityError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{
        compute_cert_fingerprint, derive_sas_code, DeviceTlsIdentity, PinnedPeerCertVerifier,
        RateLimiter, SessionTokenManager,
    };
    use rustls::client::danger::ServerCertVerifier;
    use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
    use std::time::Duration;

    #[test]
    fn generates_distinct_identities_and_matching_sas() {
        let id_a = DeviceTlsIdentity::generate("dev-a", "Alice PC").expect("gen a");
        let id_b = DeviceTlsIdentity::generate("dev-b", "Bob Phone").expect("gen b");

        assert_ne!(id_a.fingerprint, id_b.fingerprint);
        assert!(id_a.fingerprint.starts_with("sha256:"));

        let sas_ab = derive_sas_code(&id_a.fingerprint, &id_b.fingerprint, "nonce-1");
        let sas_ba = derive_sas_code(&id_b.fingerprint, &id_a.fingerprint, "nonce-1");
        assert_eq!(sas_ab, sas_ba);
        assert_eq!(6, sas_ab.len());

        // Different nonce changes SAS
        let sas_diff = derive_sas_code(&id_a.fingerprint, &id_b.fingerprint, "nonce-2");
        assert_ne!(sas_ab, sas_diff);
    }

    #[test]
    fn pinned_verifier_accepts_matching_and_rejects_mismatched_cert() {
        let id_real = DeviceTlsIdentity::generate("dev-real", "Real").expect("gen real");
        let id_mitm = DeviceTlsIdentity::generate("dev-mitm", "MITM").expect("gen mitm");

        let verifier = PinnedPeerCertVerifier::pinned(id_real.fingerprint.clone());
        let server_name = ServerName::try_from("localhost").expect("server name");

        let ok_res = verifier.verify_server_cert(
            &CertificateDer::from(id_real.cert_der.as_slice()),
            &[],
            &server_name,
            &[],
            UnixTime::now(),
        );
        assert!(ok_res.is_ok());

        let mitm_res = verifier.verify_server_cert(
            &CertificateDer::from(id_mitm.cert_der.as_slice()),
            &[],
            &server_name,
            &[],
            UnixTime::now(),
        );
        assert!(mitm_res.is_err());
        assert_eq!(
            compute_cert_fingerprint(&id_real.cert_der),
            id_real.fingerprint
        );
    }

    #[test]
    fn session_tokens_expire_and_rate_limiter_enforces_bounds() {
        let mgr = SessionTokenManager::new();
        let (tok, _) = mgr.issue(
            "peer-1".to_string(),
            "sha256:abcd".to_string(),
            Duration::from_secs(30),
        );
        assert!(mgr.verify(&tok).is_some());
        assert!(mgr.verify("wrong-token").is_none());
        mgr.revoke(&tok);
        assert!(mgr.verify(&tok).is_none());

        let limiter = RateLimiter::new(2, Duration::from_secs(10));
        assert!(limiter.check_and_record("192.168.1.5"));
        assert!(limiter.check_and_record("192.168.1.5"));
        assert!(!limiter.check_and_record("192.168.1.5"));
    }
}
