import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeCanvas({ value, size = 176, label }: QrCodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    let active = true;
    QRCode.toCanvas(
      canvas,
      value,
      {
        width: size,
        margin: 2,
        color: {
          dark: "#0D0F14",
          light: "#FFFFFF",
        },
        errorCorrectionLevel: "M",
      },
      (err) => {
        if (active) {
          setError(err ? err.message : null);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-xs text-[var(--text-secondary)]"
        style={{ width: size, height: size }}
      >
        QR unavailable
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-2 rounded-xl bg-white p-3 shadow-sm">
      <canvas
        ref={canvasRef}
        aria-label={label ?? "Pairing QR code"}
        width={size}
        height={size}
        className="block rounded"
      />
    </div>
  );
}

