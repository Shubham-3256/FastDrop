#![forbid(unsafe_code)]
#![doc = "Wi-Fi Aware (NAN - Neighbor Aware Networking) transport adapter abstraction layer."]

pub const TRANSPORT_NAME: &str = "wifi-aware";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WifiAwareCapabilities {
    pub name: &'static str,
    pub is_wireless: bool,
    pub is_direct_p2p: bool,
    pub supports_nan_ranging: bool,
    pub max_bandwidth_estimate_bps: u64,
}

impl Default for WifiAwareCapabilities {
    fn default() -> Self {
        Self {
            name: TRANSPORT_NAME,
            is_wireless: true,
            is_direct_p2p: true,
            supports_nan_ranging: true,
            max_bandwidth_estimate_bps: 800_000_000, // 800 Mbps Wi-Fi Aware NAN data path
        }
    }
}

#[cfg(test)]
mod tests {
    use super::WifiAwareCapabilities;

    #[test]
    fn verifies_wifi_aware_capabilities() {
        let caps = WifiAwareCapabilities::default();
        assert_eq!("wifi-aware", caps.name);
        assert!(caps.supports_nan_ranging);
    }
}
