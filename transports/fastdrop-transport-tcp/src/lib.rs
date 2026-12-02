#![forbid(unsafe_code)]
#![doc = "TCP transport adapter for loopback, local Wi-Fi, and manual IP transfer."]

use fastdrop_protocol::WireFrame;
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::time::Duration;

pub const TRANSPORT_NAME: &str = "tcp";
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
            max_bandwidth_estimate_bps: 1_000_000_000, // 1 Gbps default Wi-Fi LAN
        }
    }
}

pub struct TcpTransportListener {
    listener: TcpListener,
}

impl TcpTransportListener {
    /// Bind TCP listener for incoming receiver connections.
    ///
    /// # Errors
    ///
    /// Returns [`TcpTransportError`] if socket binding fails.
    pub fn bind(bind_addr: &str) -> Result<Self, TcpTransportError> {
        let listener = TcpListener::bind(bind_addr)?;
        listener.set_nonblocking(false)?;
        Ok(Self { listener })
    }

    /// Accept next incoming TCP stream connection.
    ///
    /// # Errors
    ///
    /// Returns [`TcpTransportError`] on accept failure.
    pub fn accept(&self) -> Result<(TcpTransportStream, SocketAddr), TcpTransportError> {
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
    /// Connect to remote TCP target endpoint with timeout.
    ///
    /// # Errors
    ///
    /// Returns [`TcpTransportError`] on connection timeout or IO failure.
    pub fn connect(target_addr: SocketAddr) -> Result<Self, TcpTransportError> {
        let stream = TcpStream::connect_timeout(&target_addr, DEFAULT_TCP_CONNECT_TIMEOUT)?;
        configure_tcp_stream(&stream)?;
        Ok(Self { stream })
    }

    /// Send a wire frame over the TCP stream.
    ///
    /// # Errors
    ///
    /// Returns [`TcpTransportError`] on encode or stream write failure.
    pub fn send_frame(&mut self, frame: &WireFrame) -> Result<(), TcpTransportError> {
        frame
            .encode(&mut self.stream)
            .map_err(TcpTransportError::Wire)
    }

    /// Receive next wire frame from the TCP stream.
    ///
    /// # Errors
    ///
    /// Returns [`TcpTransportError`] on decode or stream read failure.
    pub fn recv_frame(&mut self) -> Result<WireFrame, TcpTransportError> {
        WireFrame::decode(&mut self.stream).map_err(TcpTransportError::Wire)
    }
}

impl std::io::Read for TcpTransportStream {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        self.stream.read(buf)
    }
}

impl std::io::Write for TcpTransportStream {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.stream.write(buf)
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.stream.flush()
    }
}

fn configure_tcp_stream(stream: &TcpStream) -> Result<(), TcpTransportError> {
    stream.set_nodelay(true)?;
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    stream.set_write_timeout(Some(Duration::from_secs(30)))?;
    Ok(())
}

#[derive(Debug)]
pub enum TcpTransportError {
    Io(std::io::Error),
    Wire(fastdrop_protocol::WireFrameError),
}

impl From<std::io::Error> for TcpTransportError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::{TcpTransportListener, TcpTransportStream, TransportCapabilities};
    use fastdrop_protocol::{MessageKind, WireFrame};
    use std::thread;

    #[test]
    fn tcp_transport_stream_loopback_exchange() {
        let listener = TcpTransportListener::bind("127.0.0.1:0").expect("bind listener");
        let server_addr = listener.local_addr().expect("local addr");

        let handle = thread::spawn(move || {
            let (mut rx_stream, _addr) = listener.accept().expect("accept connection");
            let frame = rx_stream.recv_frame().expect("recv frame");
            assert_eq!(MessageKind::Manifest, frame.kind);
            assert_eq!(b"hello tcp payload", frame.payload.as_slice());

            let ack_frame = WireFrame::new(MessageKind::Complete, 2, vec![1, 2, 3]);
            rx_stream.send_frame(&ack_frame).expect("send ack");
        });

        let mut tx_stream = TcpTransportStream::connect(server_addr).expect("connect stream");
        let req_frame = WireFrame::new(MessageKind::Manifest, 1, b"hello tcp payload".to_vec());
        tx_stream.send_frame(&req_frame).expect("send req");

        let resp_frame = tx_stream.recv_frame().expect("recv resp");
        assert_eq!(MessageKind::Complete, resp_frame.kind);
        assert_eq!(&[1, 2, 3], resp_frame.payload.as_slice());

        handle.join().expect("thread join");
    }

    #[test]
    fn verifies_default_tcp_capabilities() {
        let caps = TransportCapabilities::default();
        assert_eq!("tcp", caps.name);
        assert!(caps.is_wireless);
        assert!(!caps.is_direct_p2p);
    }
}
