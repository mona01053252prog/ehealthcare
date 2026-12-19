import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AUTH_SYNC_EVENT } from "@/auth";
import { patientApi, patientTokenStore, tokenStore } from "@/lib/api";

export interface PatientSession {
  patientId: number;
  cardCode: string;
  fullName: string;
}

interface PatientAuthCtx {
  patient: PatientSession | null;
  login: (cardCode: string, pin: string) => Promise<PatientSession>;
  logout: () => void;
  portalOpen: boolean;
  setPortalOpen: (open: boolean) => void;
}

const Ctx = createContext<PatientAuthCtx>(null!);
const PATIENT_KEY = "ehc_patient";
const USER_KEY = "ehc_user";

function readPatientSession(): PatientSession | null {
  try {
    // Nếu đang có phiên nhân viên thì tuyệt đối không giữ phiên bệnh nhân
    if (tokenStore.get() && localStorage.getItem(USER_KEY)) {
      patientTokenStore.clear();
      localStorage.removeItem(PATIENT_KEY);
      return null;
    }
    const raw = localStorage.getItem(PATIENT_KEY);
    return raw && patientTokenStore.get() ? (JSON.parse(raw) as PatientSession) : null;
  } catch {
    return null;
  }
}

export function PatientAuthProvider({ children }: { children: ReactNode }) {
  const [patient, setPatient] = useState<PatientSession | null>(() => readPatientSession());
  const [portalOpen, setPortalOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      const next = readPatientSession();
      setPatient(next);
      if (!next && tokenStore.get()) {
        setPortalOpen(false);
      }
    };
    window.addEventListener("storage", sync);
    window.addEventListener(AUTH_SYNC_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(AUTH_SYNC_EVENT, sync);
    };
  }, []);

  const login = async (cardCode: string, pin: string) => {
    if (tokenStore.get() && localStorage.getItem(USER_KEY)) {
      throw new Error("Bạn đang đăng nhập tài khoản nhân viên. Vui lòng đăng xuất nhân viên trước khi dùng cổng bệnh nhân.");
    }
    const res = await patientApi<{ token: string; patient: PatientSession }>("/api/auth/patient-login", {
      body: { cardCode: cardCode.trim(), pin: pin.trim() },
      token: null,
    });
    // Đảm bảo xóa sạch token nhân viên nếu còn sót
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);

    patientTokenStore.set(res.token);
    localStorage.setItem(PATIENT_KEY, JSON.stringify(res.patient));
    setPatient(res.patient);
    window.dispatchEvent(new Event(AUTH_SYNC_EVENT));
    return res.patient;
  };

  const logout = () => {
    patientTokenStore.clear();
    localStorage.removeItem(PATIENT_KEY);
    setPatient(null);
    window.dispatchEvent(new Event(AUTH_SYNC_EVENT));
  };

  return (
    <Ctx.Provider value={{ patient, login, logout, portalOpen, setPortalOpen }}>
      {children}
    </Ctx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const usePatientAuth = () => useContext(Ctx);
