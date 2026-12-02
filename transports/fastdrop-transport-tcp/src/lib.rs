#![forbid(unsafe_code)]
#![doc = "Legacy raw TCP experimental transport adapter preserved for future non-HTTP experimentation."]

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::time::Duration;

pub const TRANSPORT_NAME: &str = "tcp-experimental";
pub const DEFAULT_TCP_CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TransportCapabilities {
    pub name: &'static str,
    pub is_wireless: bool,
    pub is_direct_p2p: bool,
    pub max_bandwidth_estimate_bps: u64,
}

impl Default for TransportCapabilities {
    fn default() -> Self {
        Self {
            name: TRANSPORT_NAME,
            is_wireless: true,
            is_direct_p2p: false,
            max_bandwidth_estimate_bps: 1_000_000_000,
        }
    }
}

pub struct TcpTransportListener {
    listener: TcpListener,
}

impl TcpTransportListener {
    /// Bind TCP listener.
    ///
    /// # Errors
    ///
    /// Returns [`std::io::Error`] if binding fails.
    pub fn bind(bind_addr: &str) -> std::io::Result<Self> {
        let listener = TcpListener::bind(bind_addr)?;
        listener.set_nonblocking(false)?;
        Ok(Self { listener })
    }

    /// Accept incoming TCP stream.
    ///
    /// # Errors
    ///
    /// Returns [`std::io::Error`] on accept failure.
    pub fn accept(&self) -> std::io::Result<(TcpTransportStream, SocketAddr)> {
        let (stream, addr) = self.listener.accept()?;
        configure_tcp_stream(&stream)?;
        Ok((TcpTransportStream { stream }, addr))
    }

    #[must_use]
    pub fn local_addr(&self) -> Option<SocketAddr> {
        self.listener.local_addr().ok()
    }
}

pub struct TcpTransportStream {
    stream: TcpStream,
}

impl TcpTransportStream {
    /// Connect to target TCP endpoint with timeout.
    ///
    /// # Errors
    ///
    /// Returns [`std::io::Error`] on connection failure.
    pub fn connect(target_addr: SocketAddr) -> std::io::Result<Self> {
        let stream = TcpStream::connect_timeout(&target_addr, DEFAULT_TCP_CONNECT_TIMEOUT)?;
        configure_tcp_stream(&stream)?;
        Ok(Self { stream })
    }
}

impl Read for TcpTransportStream {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        self.stream.read(buf)
    }
}

impl Write for TcpTransportStream {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.stream.write(buf)
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.stream.flush()
    }
}

fn configure_tcp_stream(stream: &TcpStream) -> std::io::Result<()> {
    stream.set_nodelay(true)?;
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    stream.set_write_timeout(Some(Duration::from_secs(30)))?;
    Ok(())
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{TcpTransportListener, TcpTransportStream, TransportCapabilities};
    use std::io::{Read, Write};
    use std::thread;

    #[test]
    fn tcp_transport_stream_loopback_exchange() {
        let listener = TcpTransportListener::bind("127.0.0.1:0").expect("bind listener");
        let server_addr = listener.local_addr().expect("local addr");

        let handle = thread::spawn(move || {
            let (mut rx_stream, _addr) = listener.accept().expect("accept");
            let mut buf = [0_u8; 5];
            rx_stream.read_exact(&mut buf).expect("read");
            assert_eq!(b"hello", &buf);
            rx_stream.write_all(b"world").expect("write");
        });

        let mut tx_stream = TcpTransportStream::connect(server_addr).expect("connect");
        tx_stream.write_all(b"hello").expect("write");
        let mut resp = [0_u8; 5];
        tx_stream.read_exact(&mut resp).expect("read");
        assert_eq!(b"world", &resp);
        handle.join().expect("join");
    }

    #[test]
    fn verifies_default_tcp_capabilities() {
        let caps = TransportCapabilities::default();
        assert_eq!("tcp-experimental", caps.name);
        assert!(caps.is_wireless);
    }
}
