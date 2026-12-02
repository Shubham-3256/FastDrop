#![forbid(unsafe_code)]
#![doc = "Wi-Fi Direct P2P transport adapter abstraction layer."]

pub const TRANSPORT_NAME: &str = "wifi-direct";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WifiDirectCapabilities {
    pub name: &'static str,
    pub is_wireless: bool,
    pub is_direct_p2p: bool,
    pub requires_group_owner: bool,
    pub max_bandwidth_estimate_bps: u64,
}

impl Default for WifiDirectCapabilities {
    fn default() -> Self {
        Self {
            name: TRANSPORT_NAME,
            is_wireless: true,
            is_direct_p2p: true,
            requires_group_owner: true,
            max_bandwidth_estimate_bps: 1_200_000_000, // 1.2 Gbps P2P Wi-Fi Direct
        }
    }
}

#[cfg(test)]
mod tests {
    use super::WifiDirectCapabilities;

    #[test]
    fn verifies_wifi_direct_capabilities() {
        let caps = WifiDirectCapabilities::default();
        assert_eq!("wifi-direct", caps.name);
        assert!(caps.is_direct_p2p);
    }
}
