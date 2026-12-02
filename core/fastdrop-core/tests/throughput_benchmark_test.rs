#![forbid(unsafe_code)]
#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::uninlined_format_args
)]

use fastdrop_observability::TransferMetrics;
use fastdrop_storage::StorageWriter;
use std::fs;
use std::time::Instant;

#[test]
fn performance_high_throughput_chunk_stream_benchmark() {
    let temp_dir = std::env::temp_dir().join("fastdrop_perf_benchmark");
    let _ = fs::remove_dir_all(&temp_dir);

    let writer = StorageWriter::new(&temp_dir);
    let safe_path =
        fastdrop_storage::sanitize_relative_path("benchmark/large_file.bin").expect("safe path");

    let chunk_size = 1024 * 1024; // 1 MB chunk
    let total_chunks = 20; // 20 MB benchmark
    let chunk_data = vec![0xA5_u8; chunk_size];

    let start_instant = Instant::now();
    let mut metrics = TransferMetrics::new();

    for i in 0..total_chunks {
        let offset = (i as u64) * (chunk_size as u64);
        writer
            .write_chunk(&safe_path, offset, &chunk_data)
            .expect("write chunk");
        metrics.record_bytes_sent(chunk_size as u64);
    }

    writer.finalize_file(&safe_path).expect("finalize");
    let elapsed = start_instant.elapsed();

    let readback = writer.read_file(&safe_path).expect("read file");
    assert_eq!(total_chunks * chunk_size, readback.len());

    let mbps = metrics.calculate_megabytes_per_sec(elapsed);
    println!("Benchmark Completed: Transferred 20 MB in {elapsed:?} ({mbps:.2} MB/s)");

    assert!(mbps > 0.0);
    let _ = fs::remove_dir_all(&temp_dir);
}
