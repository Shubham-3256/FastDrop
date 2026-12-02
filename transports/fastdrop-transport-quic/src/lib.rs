#![forbid(unsafe_code)]
#![doc = "QUIC transport adapter layer definition and capability descriptors."]

pub const TRANSPORT_NAME: &str = "quic";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct QuicTransportCapabilities {
    pub name: &'static str,
    pub is_wireless: bool,
    pub is_direct_p2p: bool,
    pub is_enabled: bool,
    pub max_bandwidth_estimate_bps: u64,
}

impl Default for QuicTransportCapabilities {
    fn default() -> Self {
        Self {
            name: TRANSPORT_NAME,
            is_wireless: true,
            is_direct_p2p: false,
            is_enabled: false, // Disabled until QUIC crypto security validation phase
            max_bandwidth_estimate_bps: 2_400_000_000, // 2.4 Gbps Wi-Fi 6 estimate
        }
    }
}

#[cfg(test)]
mod tests {
    use super::QuicTransportCapabilities;

    #[test]
    fn verifies_quic_capabilities() {
        let caps = QuicTransportCapabilities::default();
        assert_eq!("quic", caps.name);
        assert!(!caps.is_enabled);
    }
}
