import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeCanvas({ value, size = 180, label }: QrCodeCanvasProps) {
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
          dark: "#0A0A0A",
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
        className="flex items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-[12px] text-[var(--text-secondary)]"
        style={{ width: size, height: size }}
      >
        QR unavailable
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center rounded-[14px] border border-[var(--border)] bg-white p-3">
      <canvas
        ref={canvasRef}
        aria-label={label ?? "Pairing QR code"}
        width={size}
        height={size}
        className="block rounded-[6px]"
      />
    </div>
  );
}
