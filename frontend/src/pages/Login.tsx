import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, ClipboardList, Eye, EyeOff, HeartHandshake, HeartPulse, ShieldCheck, Stethoscope, Wallet } from "lucide-react";
import { toast } from "sonner";
import { homeFor, useAuth } from "@/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/api";

const DEMO_PASSWORD = "12345678";
const DEMO_ACCOUNTS = [
  { username: "NV001", role: "Quản trị viên", icon: ShieldCheck },
  { username: "NV002", role: "Quầy thuốc / Thu ngân", icon: Wallet },
  { username: "NV013", role: "Tiếp tân", icon: ClipboardList },
  { username: "NV003", role: "BS. Nguyễn Văn An · Nội tổng quát", icon: Stethoscope },
  { username: "NV004", role: "BS. Trần Thị Bình · Nội tổng quát", icon: Stethoscope },
  { username: "NV005", role: "BS. Lê Minh Châu · Nhi khoa", icon: Stethoscope },
  { username: "NV006", role: "BS. Phạm Quốc Dũng · Nhi khoa", icon: Stethoscope },
  { username: "NV007", role: "BS. Hoàng Thu Hà · Tim mạch", icon: Stethoscope },
  { username: "NV008", role: "BS. Vũ Đức Huy · Tim mạch", icon: Stethoscope },
  { username: "NV009", role: "BS. Đặng Ngọc Lan · Da liễu", icon: Stethoscope },
  { username: "NV010", role: "BS. Bùi Quang Minh · Da liễu", icon: Stethoscope },
  { username: "NV011", role: "BS. Ngô Thanh Nga · Tai mũi họng", icon: Stethoscope },
  { username: "NV012", role: "BS. Đỗ Văn Phúc · Tai mũi họng", icon: Stethoscope },
];

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await login(username.trim(), password);
      nav(homeFor(u.role), { replace: true });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f2f8f7] px-4 py-8 sm:px-6">
      <div className="pointer-events-none absolute -left-40 -top-40 size-96 rounded-full bg-teal-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -right-32 size-[32rem] rounded-full bg-cyan-100/60 blur-3xl" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[1.75rem] border border-white bg-white shadow-2xl shadow-slate-900/10 lg:grid-cols-[1fr_0.92fr]">
        <section className="relative flex min-h-64 flex-col justify-between overflow-hidden bg-teal-900 p-7 text-white sm:p-10 lg:min-h-[640px] lg:p-12">
          <div className="pointer-events-none absolute -right-20 top-28 size-72 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-8 top-40 size-48 rounded-full border border-white/10" />
          <div className="relative">
            <Link to="/" className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/10"><HeartPulse className="size-5" /></span>
              eHealthCare
            </Link>
            <div className="mt-10 max-w-md sm:mt-16 lg:mt-24">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-teal-50">
                <HeartHandshake className="size-3.5" /> Cổng thông tin nhân viên
              </div>
              <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                Chung tay chăm sóc, tận tâm phục vụ.
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-6 text-teal-50/80">
                Đăng nhập để quản lý lượt khám, hỗ trợ bệnh nhân và phối hợp công việc tại cơ sở y tế.
              </p>
            </div>
          </div>
          <p className="relative mt-8 text-xs text-teal-100/70">Hệ thống khám bệnh và phát thuốc eHealthCare</p>
        </section>

        <section className="p-6 sm:p-10 lg:p-12">
          <div className="mx-auto max-w-md">
            <div className="mb-7">
              <p className="text-sm font-semibold text-teal-800">Chào mừng trở lại</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Đăng nhập hệ thống</h2>
              <p className="mt-2 text-sm text-slate-500">Dùng mã nhân viên và mật khẩu demo để tiếp tục.</p>
            </div>

            <form onSubmit={submit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="u">Mã nhân viên</Label>
                <Input
                  id="u"
                  autoFocus
                  autoComplete="username"
                  placeholder="Ví dụ: NV001"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-11"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="p">Mật khẩu</Label>
                <div className="relative">
                  <Input
                    id="p"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 transition hover:text-teal-800"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <Button className="mt-1 h-11 w-full bg-teal-800 hover:bg-teal-900" disabled={busy || !username || !password}>
                {busy ? "Đang đăng nhập..." : <>Đăng nhập <ArrowRight className="size-4" /></>}
              </Button>
            </form>

            <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-slate-400">
              <span className="h-px flex-1 bg-slate-100" /> Tài khoản demo <span className="h-px flex-1 bg-slate-100" />
            </div>
            <div className="space-y-2.5">
              {DEMO_ACCOUNTS.map(({ username: account, role, icon: Icon }) => (
                <button
                  key={account}
                  type="button"
                  onClick={() => {
                    setUsername(account);
                    setPassword(DEMO_PASSWORD);
                  }}
                  className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-300 hover:bg-teal-50/50"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-800 group-hover:bg-white">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-800">{account}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{role} · Mật khẩu: {DEMO_PASSWORD}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-teal-800" />
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-400">
              Chọn tài khoản bác sĩ để xem rõ tên và chuyên khoa; mật khẩu demo dùng chung.
            </p>
            <Link to="/" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-teal-800">
              <ArrowLeft className="size-4" /> Về trang chủ
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
