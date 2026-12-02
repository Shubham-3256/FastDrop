import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { ScanLine, Upload } from "lucide-react";
import { parsePairingQrPayload } from "../utils/format";
import { Button } from "./ui/Button";
import { SheetOrDialog } from "./ui/SheetOrDialog";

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
  const [manualText, setManualText] = useState("");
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
        setCameraError("Camera preview unavailable. Connect by IP or upload a QR image below.");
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
          setCameraError("Camera permission not granted. Upload a QR screenshot or type the device IP below.");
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
        setCameraError("No valid QR code found in that image.");
        return;
      }
      const parsed = parsePairingQrPayload(code.data);
      if (!parsed) {
        setCameraError("That QR code is not a fastdrop pairing code.");
        return;
      }
      await onResolvedEndpoint(`${parsed.ip}:${parsed.port}`);
      onClose();
    } catch {
      setCameraError("Could not read that image.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePairingQrPayload(manualText);
    if (!parsed) {
      setCameraError("Enter a valid IP address (e.g. 192.168.1.42) or pairing link.");
      return;
    }
    await onResolvedEndpoint(`${parsed.ip}:${parsed.port}`);
    setManualText("");
    onClose();
  };

  return (
    <SheetOrDialog
      open={open}
      onClose={onClose}
      title="Connect manually"
      subtitle="Scan a pairing QR code or type the device IP address."
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[#0A0A0A]">
          {cameraActive ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-video w-full object-cover"
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-2 p-4 text-center text-[13px] text-[#A3A3A3]">
              <ScanLine className="h-8 w-8 text-[#C6FF00]" strokeWidth={1.75} />
              <span>{cameraError ?? "Starting camera..."}</span>
            </div>
          )}
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[9px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-2 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]">
          <Upload className="h-4 w-4" strokeWidth={1.75} />
          <span>Choose QR image</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleImageUpload(e.target.files?.[0]);
            }}
          />
        </label>

        <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-2 border-t border-[var(--border)] pt-3">
          <label
            htmlFor="manual-connect-input"
            className="block text-[12px] font-medium text-[var(--text-secondary)]"
          >
            Device IP address or pairing URI
          </label>
          <div className="flex gap-2">
            <input
              id="manual-connect-input"
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="192.168.1.42 or fastdrop://pair?..."
              className="min-w-0 flex-1 rounded-[9px] border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <Button type="submit" variant="primary" size="md">
              Connect
            </Button>
          </div>
        </form>
      </div>
    </SheetOrDialog>
  );
}
