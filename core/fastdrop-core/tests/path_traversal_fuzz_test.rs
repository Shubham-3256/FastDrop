#![forbid(unsafe_code)]
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::uninlined_format_args
)]

use fastdrop_crypto::{CryptoError, SimpleAeadCipher};
use fastdrop_protocol::{WireFrame, WireFrameError};
use fastdrop_storage::sanitize_relative_path;
use std::io::Cursor;

#[test]
fn security_path_traversal_rejection_matrix() {
    let malicious_paths = vec![
        "../etc/passwd",
        "..\\windows\\system32\\cmd.exe",
        "/etc/shadow",
        "C:\\boot.ini",
        "folder/../../secret.key",
        "CON",
        "LPT1",
        "AUX.txt",
        "folder/NUL.dat",
        "file\0with_nul.txt",
        "   ",
        "a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/a/b/c/d/", // Oversized path
    ];

    for path in malicious_paths {
        let result = sanitize_relative_path(path);
        assert!(result.is_err(), "Expected security error for path: {path}");
    }
}

#[test]
fn security_wire_frame_malformed_header_rejection() {
    // 1. Invalid Magic
    let invalid_magic = vec![
        b'B', b'A', b'D', b'!', 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ];
    let mut cursor = Cursor::new(invalid_magic);
    assert_eq!(
        Err(WireFrameError::InvalidMagicHeader),
        WireFrame::decode(&mut cursor)
    );

    // 2. Oversized Payload Length (e.g. 1 GB claims)
    let mut oversized_len = vec![b'F', b'D', b'P', b'1']; // Magic
    oversized_len.push(5); // Kind
    oversized_len.push(0); // Flags
    oversized_len.extend_from_slice(&1_u64.to_be_bytes()); // Sequence
    oversized_len.extend_from_slice(&1_000_000_000_u32.to_be_bytes()); // 1 GB claims

    let mut cursor2 = Cursor::new(oversized_len);
    assert_eq!(
        Err(WireFrameError::PayloadExceedsMaxLength),
        WireFrame::decode(&mut cursor2)
    );
}

#[test]
fn security_aead_tampered_payload_rejection() {
    let key = [0x55_u8; 32];
    let nonce = [0xAA_u8; 12];
    let secret_data = b"TOP_SECRET_TRANSFER_PAYLOAD";

    let encrypted = SimpleAeadCipher::encrypt(&key, &nonce, secret_data).expect("encrypt");

    // Tamper with tag
    let mut tampered_tag = encrypted.clone();
    tampered_tag[15] ^= 0x01;
    assert_eq!(
        Err(CryptoError::AuthenticationFailed),
        SimpleAeadCipher::decrypt(&key, &tampered_tag)
    );

    // Tamper with ciphertext byte
    let mut tampered_body = encrypted;
    let body_idx = tampered_body.len() - 1;
    tampered_body[body_idx] ^= 0x80;
    assert_eq!(
        Err(CryptoError::AuthenticationFailed),
        SimpleAeadCipher::decrypt(&key, &tampered_body)
    );
}
