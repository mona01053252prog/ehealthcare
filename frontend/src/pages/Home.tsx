import { Link } from "react-router-dom";
import { HeartPulse, MonitorPlay, ScanLine, Stethoscope, Wallet, Settings } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const items = [
  { to: "/kiosk", icon: ScanLine, title: "Đăng ký khám (Kiosk)", desc: "Bệnh nhân quét thẻ, chọn chuyên khoa, chọn bác sĩ và nhận số.", tag: "Bệnh nhân" },
  { to: "/display", icon: MonitorPlay, title: "Màn hình gọi số", desc: "Số đang khám và số người chờ của từng bác sĩ, cập nhật tức thời.", tag: "Phòng khám" },
  { to: "/doctor", icon: Stethoscope, title: "Phòng khám bác sĩ", desc: "Gọi số tiếp theo, lập phiếu khám và đơn thuốc.", tag: "Đăng nhập" },
  { to: "/cashier", icon: Wallet, title: "Quầy thuốc / Thu ngân", desc: "Tra cứu phiếu, phát thuốc, tính viện phí và in biên lai.", tag: "Đăng nhập" },
  { to: "/admin", icon: Settings, title: "Quản trị", desc: "Chuyên khoa, bác sĩ, ca trực, bảo hiểm, thuốc, bệnh nhân.", tag: "Đăng nhập" },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-accent via-background to-secondary">
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="mb-10 flex flex-col items-center gap-3 text-center">
          <HeartPulse className="size-14 text-primary" />
          <h1 className="text-4xl font-bold tracking-tight">eHealthCare</h1>
          <p className="text-muted-foreground">Hệ thống khám bệnh và phát thuốc</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ to, icon: Icon, title, desc, tag }) => (
            <Link key={to} to={to} className="group">
              <Card className="h-full transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                <CardHeader>
                  <Icon className="mb-2 size-8 text-primary" />
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>{desc}</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground">{tag}</span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
