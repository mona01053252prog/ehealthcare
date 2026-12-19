import { Download, Printer, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface PatientQrCardProps {
  cardCode: string;
  fullName: string;
  qrPayload?: string;
}

export default function PatientQrCard({ cardCode, fullName, qrPayload }: PatientQrCardProps) {
  const payload = qrPayload || `EHC:${cardCode}`;
  const svgId = `patient-qr-svg-${cardCode}`;

  const downloadPng = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 480,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `the-qr-${cardCode}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Đã tải ảnh QR (${payload}). Bạn có thể dùng ảnh này để quét thử tại Kiosk.`);
    } catch {
      toast.error("Không thể tạo ảnh QR để tải xuống.");
    }
  };

  const printQrCard = () => {
    const svg = document.getElementById(svgId)?.outerHTML;
    if (!svg) return toast.error("Không thể tạo mã QR để in.");
    const printWindow = window.open("", "_blank", "width=480,height=640");
    if (!printWindow) return toast.error("Trình duyệt đã chặn cửa sổ in. Hãy cho phép popup rồi thử lại.");
    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char] ?? char);
    printWindow.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Thẻ bệnh nhân ${escapeHtml(cardCode)}</title><style>
      body{font-family:Arial,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;color:#123}
      .card{width:320px;border:1px solid #ccd7d7;border-radius:20px;padding:24px;text-align:center}
      svg{width:220px;height:220px}.code{font-size:22px;font-weight:bold;letter-spacing:1px;margin:8px 0 4px}
      .payload{font-family:monospace;font-size:12px;color:#0f766e;margin:0 0 8px}
      @media print{body{min-height:auto}.card{border:1px solid #999}}
    </style></head><body><main class="card"><h2>Thẻ bệnh nhân eHealthCare</h2><p>${escapeHtml(fullName)}</p>${svg}<p class="code">${escapeHtml(cardCode)}</p><p class="payload">QR: ${escapeHtml(payload)}</p><p style="font-size:12px;color:#555">Mã QR chỉ chứa mã định danh để quét tại Kiosk / Quầy thu ngân, không chứa thông tin cá nhân hay sức khỏe.</p></main><script>window.onload=()=>window.print();</script></body></html>`);
    printWindow.document.close();
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-teal-100 bg-teal-50/40 p-4 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <QRCodeSVG id={svgId} value={payload} size={200} level="M" includeMargin />
      </div>
      <div>
        <div className="text-base font-bold text-slate-900">{fullName}</div>
        <div className="mt-0.5 font-mono text-sm font-semibold text-teal-800">
          Mã BN: {cardCode} · QR: <span className="select-all">{payload}</span>
        </div>
      </div>
      <p className="max-w-sm text-xs leading-5 text-slate-600">
        Mã QR tĩnh chỉ chứa mã định danh (<code className="rounded bg-white px-1 py-0.5">{payload}</code>), tuyệt đối không nhúng họ tên, ngày sinh hay dữ liệu sức khỏe.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => void downloadPng()}>
          <Download className="size-4" /> Tải ảnh QR (.png)
        </Button>
        <Button type="button" size="sm" onClick={printQrCard}>
          <Printer className="size-4" /> In thẻ QR
        </Button>
      </div>
    </div>
  );
}

export { QrCode };
