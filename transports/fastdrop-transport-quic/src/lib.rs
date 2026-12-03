#![forbid(unsafe_code)]
#![doc = "Quinn QUIC transport with TLS 1.3 fingerprint pinning and tuned high-throughput flow-control windows."]

use fastdrop_crypto::{compute_cert_fingerprint, DeviceTlsIdentity};
use quinn::{ClientConfig, Endpoint, ServerConfig, TransportConfig, VarInt};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer, ServerName, UnixTime};
use rustls::{DigitallySignedStruct, SignatureScheme};
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuicTransportCapabilities {
    pub zero_rtt_supported: bool,
    pub stream_multiplexing: bool,
    pub max_concurrent_streams: u32,
}

impl Default for QuicTransportCapabilities {
    fn default() -> Self {
        Self {
            zero_rtt_supported: false,
            stream_multiplexing: true,
            max_concurrent_streams: 16,
        }
    }
}

#[derive(Debug)]
struct PinnedQuicServerVerifier {
    expected_fingerprint: String,
    provider: Arc<rustls::crypto::CryptoProvider>,
}

impl ServerCertVerifier for PinnedQuicServerVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        if compute_cert_fingerprint(end_entity.as_ref()) == self.expected_fingerprint {
            Ok(ServerCertVerified::assertion())
        } else {
            Err(rustls::Error::General(String::from(
                "QUIC TLS certificate fingerprint mismatch",
            )))
        }
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(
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
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(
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

/// Build tuned QUIC transport configuration for high-throughput LAN/Wi-Fi transfers.
#[must_use]
pub fn tuned_quic_transport_config() -> TransportConfig {
    let mut cfg = TransportConfig::default();
    cfg.max_concurrent_bidi_streams(VarInt::from_u32(16));
    cfg.max_concurrent_uni_streams(VarInt::from_u32(16));
    cfg.receive_window(VarInt::from_u32(16 * 1024 * 1024));
    cfg.stream_receive_window(VarInt::from_u32(4 * 1024 * 1024));
    cfg.send_window(16 * 1024 * 1024);
    cfg.keep_alive_interval(Some(Duration::from_secs(5)));
    if let Ok(idle) = Duration::from_secs(30).try_into() {
        cfg.max_idle_timeout(Some(idle));
    }
    cfg
}

/// Bind a QUIC server endpoint using the device's TLS identity.
///
/// # Errors
///
/// Returns error string if TLS config or UDP socket binding fails.
pub fn bind_quic_server(
    bind_addr: SocketAddr,
    identity: &DeviceTlsIdentity,
) -> Result<Endpoint, String> {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let cert_chain = vec![CertificateDer::from(identity.cert_der.clone())];
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(identity.key_der.clone()));
    let mut server_cfg = ServerConfig::with_single_cert(cert_chain, key)
        .map_err(|e| format!("Failed creating QUIC server config: {e}"))?;
    server_cfg.transport_config(Arc::new(tuned_quic_transport_config()));
    Endpoint::server(server_cfg, bind_addr)
        .map_err(|e| format!("Failed binding QUIC server endpoint: {e}"))
}

/// Connect a QUIC client to a peer and verify its TLS certificate fingerprint.
///
/// # Errors
///
/// Returns error string if client endpoint creation or QUIC handshake fails.
pub async fn connect_quic_pinned(
    target: SocketAddr,
    expected_fingerprint: &str,
) -> Result<quinn::Connection, String> {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let verifier = Arc::new(PinnedQuicServerVerifier {
        expected_fingerprint: expected_fingerprint.to_owned(),
        provider,
    });
    let tls_cfg = rustls::ClientConfig::builder()
        .dangerous()
        .with_custom_certificate_verifier(verifier)
        .with_no_client_auth();
    let quic_crypto = quinn::crypto::rustls::QuicClientConfig::try_from(tls_cfg)
        .map_err(|e| format!("Failed creating QUIC client crypto config: {e}"))?;
    let mut client_cfg = ClientConfig::new(Arc::new(quic_crypto));
    client_cfg.transport_config(Arc::new(tuned_quic_transport_config()));

    let bind_addr: SocketAddr = if target.is_ipv6() {
        "[::]:0"
            .parse()
            .map_err(|e| format!("IPv6 bind parse: {e}"))?
    } else {
        "0.0.0.0:0"
            .parse()
            .map_err(|e| format!("IPv4 bind parse: {e}"))?
    };
    let mut endpoint = Endpoint::client(bind_addr)
        .map_err(|e| format!("Failed creating QUIC client endpoint: {e}"))?;
    endpoint.set_default_client_config(client_cfg);

    let connecting = endpoint
        .connect(target, "fastdrop.local")
        .map_err(|e| format!("QUIC connect error: {e}"))?;
    connecting
        .await
        .map_err(|e| format!("QUIC handshake failed: {e}"))
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{bind_quic_server, connect_quic_pinned, QuicTransportCapabilities};
    use fastdrop_crypto::DeviceTlsIdentity;
    use std::net::{IpAddr, Ipv4Addr, SocketAddr};

    #[test]
    fn verifies_quic_capabilities() {
        let caps = QuicTransportCapabilities::default();
        assert!(caps.stream_multiplexing);
        assert_eq!(caps.max_concurrent_streams, 16);
    }

    #[tokio::test]
    async fn quic_pinned_loopback_stream_transfer_works() {
        let identity = DeviceTlsIdentity::generate("quic-test", "QUIC Test").expect("identity");
        let fp = identity.fingerprint.clone();
        let bind_addr = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 0);
        let server = bind_quic_server(bind_addr, &identity).expect("bind quic");
        let server_addr = server.local_addr().expect("local addr");

        let server_task = tokio::spawn(async move {
            let incoming = server.accept().await.expect("incoming");
            let conn = incoming.await.expect("conn");
            let (mut send, mut recv) = conn.accept_bi().await.expect("accept bi");
            let data = recv.read_to_end(4 * 1024 * 1024).await.expect("read");
            send.write_all(&data).await.expect("echo");
            send.finish().expect("finish");
            let _ = send.stopped().await;
        });

        let conn = connect_quic_pinned(server_addr, &fp)
            .await
            .expect("connect quic");
        let (mut send, mut recv) = conn.open_bi().await.expect("open bi");
        let payload = vec![0xAB_u8; 1024 * 1024];
        send.write_all(&payload).await.expect("write");
        send.finish().expect("finish");
        let echoed = recv.read_to_end(4 * 1024 * 1024).await.expect("read");
        assert_eq!(echoed.len(), payload.len());
        server_task.await.expect("server task");
    }
}
