import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { HeartPulse, LogOut } from "lucide-react";
import { useAuth } from "@/auth";
import { Button } from "@/components/ui/button";

const ROLE_LABEL = { Admin: "Quản trị viên", Doctor: "Bác sĩ", Cashier: "Quầy thuốc / Thu ngân" } as const;

export default function StaffLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <HeartPulse className="size-6" /> eHealthCare
            <span className="ml-2 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
              {user && ROLE_LABEL[user.role]}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline text-muted-foreground">{user?.fullName}</span>
            <Button
              variant="outline"
              size="sm"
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
      <main className="mx-auto max-w-7xl p-4 md:p-6">{children}</main>
    </div>
  );
}
