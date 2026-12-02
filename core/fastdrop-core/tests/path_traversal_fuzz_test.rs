#![forbid(unsafe_code)]
#![allow(clippy::expect_used, clippy::unwrap_used)]

use fastdrop_core::{DeviceTlsIdentity, PinnedPeerCertVerifier};
use fastdrop_storage::sanitize_relative_path;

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
    ];

    for path in malicious_paths {
        assert!(
            sanitize_relative_path(path).is_err(),
            "Expected path rejection for {path}"
        );
    }
}

#[test]
fn security_tls_fingerprint_pinning_rejects_impersonation() {
    let real = DeviceTlsIdentity::generate("real", "Real").expect("real");
    let rogue = DeviceTlsIdentity::generate("rogue", "Rogue").expect("rogue");

    let verifier = PinnedPeerCertVerifier::pinned(real.fingerprint.clone());
    assert!(verifier.verify_cert_der(&real.cert_der).is_ok());
    assert!(verifier.verify_cert_der(&rogue.cert_der).is_err());
}
