import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/api";

interface QrCameraScannerProps {
  onDetected: (value: string) => void;
  onClose: () => void;
}

export default function QrCameraScanner({ onDetected, onClose }: QrCameraScannerProps) {
  const [error, setError] = useState("");
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    let active = true;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    void import("html5-qrcode").then(({ Html5Qrcode, Html5QrcodeSupportedFormats }) => {
      if (!active) return;
      scanner = new Html5Qrcode("kiosk-qr-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = scanner;
      return scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded) => {
          if (handledRef.current) return;
          handledRef.current = true;
          onDetected(decoded);
        },
        () => undefined,
      );
    }).catch((reason: unknown) => {
      if (active) setError(errMsg(reason));
    });

    return () => {
      active = false;
      if (scanner?.isScanning) {
        void scanner.stop().then(() => scanner?.clear()).catch((reason: unknown) => {
          console.error("Could not stop the QR camera scanner.", reason);
        });
      } else if (scanner) {
        scanner.clear();
      }
    };
  }, [onDetected]);

  const scanImage = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const s = scannerRef.current;
      if (s?.isScanning) {
        await s.stop();
      }
      const value = await s?.scanFile(file, false);
      if (value) onDetected(value);
    } catch (reason) {
      setError(`Không đọc được QR trong ảnh: ${errMsg(reason)}`);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div id="kiosk-qr-reader" className="min-h-64 w-full overflow-hidden rounded-xl" />
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {!error && <p className="text-sm text-muted-foreground"><LoaderCircle className="mr-2 inline size-4 animate-spin" /> Đang mở camera. Cho phép trình duyệt truy cập camera để quét QR.</p>}
      <label className="text-sm">
        Hoặc chọn ảnh QR
        <input className="mt-1 block w-full text-sm" type="file" accept="image/*" onChange={(event) => void scanImage(event.target.files?.[0])} />
      </label>
      <div className="flex justify-end">
        <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
      </div>
    </div>
  );
}
