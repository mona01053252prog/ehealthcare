import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowDown, ArrowRight, ClipboardList, Clock3, RefreshCw, Stethoscope, UsersRound, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, errMsg } from "@/lib/api";
import { fmtDateTime, money } from "@/lib/utils";

interface Summary {
  date: string;
  visitsToday: number;
  patients: number;
  waitingNow: number;
  inProgressNow: number;
  unpaidVisits: number;
  revenueToday: number;
  specialties: { name: string; visits: number }[];
  recentVisits: { code: string; visitDate: string; specialty: string; status: string }[];
}

const shortcuts = [
  { title: "Tiếp nhận bệnh nhân", description: "Tra cứu hồ sơ, cập nhật thông tin và cấp số khám.", to: "/reception", roles: ["Admin", "Reception"], icon: ClipboardList, tone: "bg-sky-50 text-sky-700" },
  { title: "Phòng khám", description: "Gọi số, khám bệnh và kê đơn thuốc.", to: "/doctor", roles: ["Doctor"], icon: Stethoscope, tone: "bg-teal-50 text-teal-700" },
  { title: "Quầy thuốc & thu ngân", description: "Tra cứu phiếu khám, phát thuốc và thanh toán.", to: "/cashier", roles: ["Cashier"], icon: Wallet, tone: "bg-amber-50 text-amber-700" },
  { title: "Quản trị hệ thống", description: "Quản lý danh mục, bệnh nhân, nhân sự và lịch trực.", to: "/admin", roles: ["Admin"], icon: UsersRound, tone: "bg-violet-50 text-violet-700" },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<Summary>("/api/dashboard/summary"));
      setError("");
    } catch (e) {
      setError(errMsg(e));
      toast.error(errMsg(e));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const ownShortcuts = shortcuts.filter((shortcut) => user && shortcut.roles.includes(user.role));
  const maxVisits = Math.max(1, ...(data?.specialties.map((item) => item.visits) ?? []));
  const goToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="flex flex-col gap-6">
      <section className="home-reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-900 via-teal-800 to-cyan-900 p-6 text-white shadow-lg shadow-teal-950/10 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-24 size-72 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-4 -top-16 size-52 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm font-medium text-teal-100">TỔNG QUAN HOẠT ĐỘNG · {data?.date ?? "Hôm nay"}</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Xin chào, {user?.fullName}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-teal-50/80">Theo dõi tình hình khám chữa bệnh và truy cập nhanh vào công việc của bạn.</p>
          </div>
          <Button variant="secondary" className="bg-white/10 text-white hover:bg-white/20" onClick={() => goToSection("dashboard-insights")}>
            Khám phá dashboard <ArrowDown className="size-4" />
          </Button>
        </div>
      </section>

      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <span>{error}</span><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw /> Tải lại</Button>
      </div>}

      <section aria-label="Chỉ số hôm nay" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { title: "Lượt khám hôm nay", value: data?.visitsToday, icon: Activity, caption: user?.role === "Doctor" ? "Tại phòng khám của bạn" : "Tổng lượt đã tiếp nhận" },
          { title: "Đang chờ", value: data?.waitingNow, icon: Clock3, caption: `${data?.inProgressNow ?? 0} bệnh nhân đang khám` },
          { title: "Hồ sơ bệnh nhân", value: data?.patients, icon: UsersRound, caption: "Tổng hồ sơ trong hệ thống" },
          { title: user?.role === "Cashier" ? "Doanh thu hôm nay" : "Phiếu chờ thanh toán", value: user?.role === "Cashier" ? money(data?.revenueToday ?? 0) : data?.unpaidVisits, icon: Wallet, caption: user?.role === "Cashier" ? "Các hóa đơn đã thu" : "Tổng số phiếu chưa thu" },
        ].map((item) => (
          <Card key={item.title} className="home-reveal">
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{item.title}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight">{item.value ?? "—"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.caption}</p>
              </div>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><item.icon className="size-5" /></span>
            </CardContent>
          </Card>
        ))}
      </section>

      <section id="dashboard-actions" className="scroll-mt-24">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div><h2 className="text-xl font-bold">Lối tắt công việc</h2><p className="mt-1 text-sm text-muted-foreground">Các phân hệ phù hợp với vai trò của bạn.</p></div>
          <Button size="sm" variant="ghost" onClick={() => goToSection("dashboard-insights")}>Xem thống kê <ArrowDown className="size-4" /></Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {ownShortcuts.map(({ title, description, to, icon: Icon, tone }) => (
            <Link key={to} to={to} className="group">
              <Card className="h-full transition duration-300 group-hover:-translate-y-1 group-hover:border-teal-200 group-hover:shadow-lg">
                <CardContent className="flex items-center gap-4">
                  <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}><Icon className="size-6" /></span>
                  <div className="min-w-0 flex-1"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">{description}</p></div>
                  <ArrowRight className="size-5 shrink-0 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-teal-700" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section id="dashboard-insights" className="grid scroll-mt-24 gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <Card>
          <CardHeader><CardTitle>Lượt khám theo chuyên khoa</CardTitle><CardDescription>Phân bố lượt khám trong ngày</CardDescription></CardHeader>
          <CardContent className="flex flex-col gap-4">
            {data?.specialties.length ? data.specialties.map((item) => (
              <div key={item.name} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-3 text-sm">
                <span className="truncate text-muted-foreground">{item.name}</span>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-teal-600 to-cyan-500 transition-all duration-700" style={{ width: `${Math.max(5, item.visits / maxVisits * 100)}%` }} /></div>
                <span className="text-right font-semibold">{item.visits}</span>
              </div>
            )) : <p className="py-4 text-sm text-muted-foreground">Chưa có lượt khám để thống kê.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div><CardTitle>Hoạt động gần đây</CardTitle><CardDescription>Danh sách phiếu khám gần nhất</CardDescription></div>
            <Badge variant="secondary">Hôm nay</Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {data?.recentVisits.length ? data.recentVisits.map((visit) => (
              <div key={visit.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm transition hover:bg-slate-50">
                <div><span className="font-semibold">{visit.specialty}</span><span className="ml-2 text-xs text-muted-foreground">{fmtDateTime(visit.visitDate)}</span></div>
                <Badge variant={visit.status === "Hoàn tất" ? "success" : "secondary"}>{visit.status}</Badge>
              </div>
            )) : <p className="py-4 text-sm text-muted-foreground">Chưa có hoạt động khám gần đây.</p>}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
