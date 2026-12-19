const TOKEN_KEY = "ehc_token";
const PATIENT_TOKEN_KEY = "ehc_patient_token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const patientTokenStore = {
  get: () => localStorage.getItem(PATIENT_TOKEN_KEY),
  set: (t: string) => localStorage.setItem(PATIENT_TOKEN_KEY, t),
  clear: () => localStorage.removeItem(PATIENT_TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

type Opts = { method?: string; body?: unknown; token?: string | null; isPatient?: boolean };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const token = opts.token !== undefined ? opts.token : opts.isPatient ? patientTokenStore.get() : tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Không kết nối được máy chủ.");
  }

  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && token) {
      if (opts.isPatient) {
        patientTokenStore.clear();
      } else {
        tokenStore.clear();
        window.location.href = "/login";
      }
    }
    const serverMsg =
      data && typeof data === "object" && "message" in data ? String((data as { message: unknown }).message) : "";
    const msg = serverMsg || (res.status === 403 ? "Bạn không có quyền thực hiện thao tác này." : `Lỗi ${res.status}`);
    throw new ApiError(res.status, msg, data);
  }
  return data as T;
}

export function patientApi<T = unknown>(path: string, opts: Omit<Opts, "isPatient"> = {}): Promise<T> {
  return api<T>(path, { ...opts, isPatient: true });
}

// ---------- Types
export type Role = "Admin" | "Doctor" | "Cashier" | "Reception";
export interface AuthUser {
  id: number;
  fullName: string;
  role: Role;
  doctorId: number | null;
  doctorName?: string | null;
  room?: string | null;
}

export interface Specialty {
  id: number;
  name: string;
  consultationFee: number;
}

export interface DoctorBoardItem {
  doctorId: number;
  doctorName: string;
  specialtyId: number;
  specialtyName: string;
  room: string;
  shiftId: number;
  shiftName: string;
  dutyDate: string;
  currentNumber: number | null;
  waitingCount: number;
  lastIssuedNumber: number;
  remainingCapacity: number;
  maxCapacity: number;
}

export interface Medicine {
  id: number;
  name: string;
  unit: string;
  unitPrice: number;
  stockQuantity?: number;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Đã xảy ra lỗi.");
