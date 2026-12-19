import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ClipboardList, HeartPulse, LayoutDashboard, LogOut, MonitorPlay, ScanLine, Stethoscope, UsersRound, Wallet } from "lucide-react";
import { useAuth } from "@/auth";
import { Button } from "@/components/ui/button";

const ROLE_LABEL = { Admin: "Quản trị viên", Doctor: "Bác sĩ", Cashier: "Quầy thuốc / Thu ngân", Reception: "Tiếp tân" } as const;

export default function StaffLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen bg-slate-50/70">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl print:hidden">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 font-semibold text-primary">
            <HeartPulse className="size-6 shrink-0" /> <span className="hidden sm:inline">eHealthCare</span>
            <span className="truncate rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
              {user && ROLE_LABEL[user.role]}
            </span>
          </div>
          <nav className="flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto px-1 text-sm print:hidden">
            {user?.role === "Admin" && (
              <Link to="/dashboard" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800">
                <LayoutDashboard className="size-4" /><span className="hidden sm:inline">Tổng quan</span>
              </Link>
            )}
            {(user?.role === "Reception" || user?.role === "Admin") && (
              <>
                <Link to="/reception" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800">
                  <ClipboardList className="size-4" /><span className="hidden sm:inline">Tiếp nhận</span>
                </Link>
                <Link to="/kiosk" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800">
                  <ScanLine className="size-4" /><span className="hidden sm:inline">Quét QR / Kiosk</span>
                </Link>
              </>
            )}
            {user?.role === "Doctor" && <Link to="/doctor" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800"><Stethoscope className="size-4" /><span className="hidden sm:inline">Phòng khám & Gọi số</span></Link>}
            {user?.role === "Cashier" && <Link to="/cashier" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800"><Wallet className="size-4" /><span className="hidden sm:inline">Quầy thuốc & Thu ngân</span></Link>}
            {user?.role === "Admin" && <Link to="/admin" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800"><UsersRound className="size-4" /><span className="hidden sm:inline">Quản trị</span></Link>}
            <Link to="/display" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-slate-600 transition hover:bg-teal-50 hover:text-teal-800">
              <MonitorPlay className="size-4" /><span className="hidden sm:inline">Màn hình gọi số</span>
            </Link>
          </nav>
          <div className="flex min-w-0 items-center gap-2 text-sm sm:gap-3">
            <span className="hidden max-w-48 truncate text-muted-foreground md:inline">{user?.fullName}</span>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => {
                logout();
                nav("/login");
              }}
            >
              <LogOut /> Đăng xuất
            </Button>
          </div>
        </div>
      </header>
      <main className="staff-main mx-auto max-w-7xl p-3 sm:p-4 md:p-6">{children}</main>
    </div>
  );
}
