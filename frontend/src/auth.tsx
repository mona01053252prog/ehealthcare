import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, patientTokenStore, tokenStore, type AuthUser } from "@/lib/api";

interface AuthCtx {
  user: AuthUser | null;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null!);
const USER_KEY = "ehc_user";
const PATIENT_KEY = "ehc_patient";
export const AUTH_SYNC_EVENT = "ehc-auth-sync";

function readStaffUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw && tokenStore.get() ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const u = readStaffUser();
    if (u) {
      // Không bao giờ cho phép tồn tại song song phiên bệnh nhân và nhân viên
      patientTokenStore.clear();
      localStorage.removeItem(PATIENT_KEY);
    }
    return u;
  });

  useEffect(() => {
    const sync = () => setUser(readStaffUser());
    window.addEventListener("storage", sync);
    window.addEventListener(AUTH_SYNC_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(AUTH_SYNC_EVENT, sync);
    };
  }, []);

  const login = async (username: string, password: string) => {
    const res = await api<{ token: string; user: AuthUser }>("/api/auth/login", {
      body: { username, password },
    });
    // Xóa phiên bệnh nhân nếu đang có trước khi lưu phiên nhân viên
    patientTokenStore.clear();
    localStorage.removeItem(PATIENT_KEY);

    tokenStore.set(res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setUser(res.user);
    window.dispatchEvent(new Event(AUTH_SYNC_EVENT));
    return res.user;
  };

  const logout = () => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
    window.dispatchEvent(new Event(AUTH_SYNC_EVENT));
  };

  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx);

export const homeFor = (role: AuthUser["role"]) => {
  switch (role) {
    case "Reception":
      return "/reception";
    case "Doctor":
      return "/doctor";
    case "Cashier":
      return "/cashier";
    case "Admin":
    default:
      return "/admin";
  }
};
