import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, QrCode, Upload, X } from "lucide-react";
import { parsePairingQrPayload } from "../utils/format";

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onResolvedEndpoint: (endpoint: string) => Promise<void>;
}

export function QrScannerModal({
  open,
  onClose,
  onResolvedEndpoint,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [manualQrText, setManualQrText] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraError(null);
      return;
    }

    let cancelled = false;
    let rafId = 0;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera access unavailable. Paste a pairing URI or upload a QR image below.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraActive(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const scanFrame = async () => {
          if (cancelled || !videoRef.current || !ctx) return;
          const video = videoRef.current;
          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height);
            if (decoded?.data) {
              const parsed = parsePairingQrPayload(decoded.data);
              if (parsed) {
                stopCamera();
                await onResolvedEndpoint(`${parsed.ip}:${parsed.port}`);
                onClose();
                return;
              }
            }
          }
          rafId = requestAnimationFrame(() => {
            void scanFrame();
          });
        };
        rafId = requestAnimationFrame(() => {
          void scanFrame();
        });
      } catch {
        if (!cancelled) {
          setCameraError("Camera permission denied or no camera found. Use image upload or manual paste.");
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [open, onClose, onResolvedEndpoint]);

  if (!open) return null;

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("Invalid image"));
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(data.data, data.width, data.height);
      if (!code?.data) {
        setCameraError("No valid FastDrop QR code detected in that image.");
        return;
      }
      const parsed = parsePairingQrPayload(code.data);
      if (!parsed) {
        setCameraError("QR code is not a valid FastDrop pairing URI.");
        return;
      }
      await onResolvedEndpoint(`${parsed.ip}:${parsed.port}`);
      onClose();
    } catch {
      setCameraError("Could not read QR image file.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePairingQrPayload(manualQrText);
    if (!parsed) {
      setCameraError("Enter a valid fastdrop://pair URI or IP:port (e.g. 192.168.1.42:53317).");
      return;
    }
    await onResolvedEndpoint(`${parsed.ip}:${parsed.port}`);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-[var(--primary)]" />
            <h2 id="qr-modal-title" className="text-base font-semibold text-[var(--text-primary)]">
              Connect via QR Code
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close QR scanner"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 overflow-hidden rounded-xl border border-[var(--border)] bg-black/40">
          {cameraActive ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-video w-full object-cover"
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-2 p-4 text-center text-xs text-[var(--text-secondary)]">
              <Camera className="h-8 w-8 opacity-60" />
              <span>{cameraError ?? "Initializing camera scanner..."}</span>
            </div>
          )}
        </div>

        <div className="mb-4">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--primary)]">
            <Upload className="h-4 w-4 text-[var(--primary)]" />
            <span>Scan from QR Screenshot / Image</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleImageUpload(e.target.files?.[0]);
              }}
            />
          </label>
        </div>

        <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-2">
          <label
            htmlFor="qr-manual-input"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Or paste QR payload / endpoint
          </label>
          <div className="flex gap-2">
            <input
              id="qr-manual-input"
              type="text"
              value={manualQrText}
              onChange={(e) => setManualQrText(e.target.value)}
              placeholder="fastdrop://pair?ip=192.168... or 192.168.1.50"
              className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
            >
              Connect
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

