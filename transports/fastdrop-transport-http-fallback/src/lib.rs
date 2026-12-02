#![forbid(unsafe_code)]
#![doc = "HTTP fallback transport adapter layer for local browser-based receivers."]

pub const TRANSPORT_NAME: &str = "http-fallback";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HttpFallbackCapabilities {
    pub name: &'static str,
    pub is_wireless: bool,
    pub is_browser_compatible: bool,
    pub max_bandwidth_estimate_bps: u64,
}

impl Default for HttpFallbackCapabilities {
    fn default() -> Self {
        Self {
            name: TRANSPORT_NAME,
            is_wireless: true,
            is_browser_compatible: true,
            max_bandwidth_estimate_bps: 500_000_000, // 500 Mbps local HTTP fallback
        }
    }
}

#[cfg(test)]
mod tests {
    use super::HttpFallbackCapabilities;

    #[test]
    fn verifies_http_fallback_capabilities() {
        let caps = HttpFallbackCapabilities::default();
        assert_eq!("http-fallback", caps.name);
        assert!(caps.is_browser_compatible);
    }
}
