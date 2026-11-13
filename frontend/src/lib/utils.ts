import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const money = (n: number | null | undefined) =>
  new Intl.NumberFormat("vi-VN").format(n ?? 0) + " đ";

export const fmtDate = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("vi-VN") : "";

export const fmtDateTime = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("vi-VN") : "";
