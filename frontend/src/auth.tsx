import { createContext, useContext, useState, type ReactNode } from "react";
import { api, tokenStore, type AuthUser } from "@/lib/api";

interface AuthCtx {
  user: AuthUser | null;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null!);
const USER_KEY = "ehc_user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw && tokenStore.get() ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const login = async (username: string, password: string) => {
    const res = await api<{ token: string; user: AuthUser }>("/api/auth/login", {
      body: { username, password },
    });
    tokenStore.set(res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx);

export const homeFor = (role: AuthUser["role"]) =>
  role === "Admin" ? "/admin" : role === "Doctor" ? "/doctor" : "/cashier";
