import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, HeartPulse, Home, LoaderCircle, RefreshCw, Users } from "lucide-react";
import { homeFor, useAuth } from "@/auth";
import { Button } from "@/components/ui/button";
import { api, errMsg, type DoctorBoardItem } from "@/lib/api";
import { useQueueUpdates } from "@/lib/signalr";

/** Màn hình số thứ tự đang gọi đặt tại phòng khám. Tự cập nhật qua SignalR. */
export default function Display() {
  const { user } = useAuth();
  const [board, setBoard] = useState<DoctorBoardItem[]>([]);
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setBoard(await api<DoctorBoardItem[]>("/api/display/board"));
      setError("");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useQueueUpdates(load);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const groups = Object.entries(
    board.reduce<Record<string, DoctorBoardItem[]>>((acc, d) => {
      (acc[d.specialtyName] ??= []).push(d);
      return acc;
    }, {}),
  );

  return (
    <div className="min-h-screen bg-slate-900 p-6 text-white">
      <header className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3 text-3xl font-bold text-cyan-300">
          <HeartPulse className="size-9" /> eHealthCare · Số đang khám
        </div>
        <div className="flex items-center gap-4">
          <div className="text-3xl font-semibold tabular-nums">{now.toLocaleTimeString("vi-VN")}</div>
          <Button asChild variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" title={user ? "Quay lại phân hệ nhân viên" : "Trang chủ"}>
            <Link to={user ? homeFor(user.role) : "/"}><Home /></Link>
          </Button>
        </div>
      </header>

      {error && (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-100">
          <span className="flex items-center gap-2"><AlertCircle className="size-4 shrink-0" /> {error}</span>
          <Button variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white" onClick={() => void load()}>
            <RefreshCw /> Thử lại
          </Button>
        </div>
      )}

      {groups.length === 0 && (
        <div className="mt-24 flex flex-col items-center gap-3 text-center text-2xl text-slate-400">
          {loading ? <><LoaderCircle className="size-8 animate-spin" /><span className="text-base">Đang tải bảng gọi số...</span></> :
            error ? <span className="text-base">Chưa thể tải bảng gọi số.</span> : "Hiện chưa có bác sĩ nào đang trực."}
        </div>
      )}

      <div className="space-y-6">
        {groups.map(([name, list]) => (
          <section key={name}>
            <h2 className="mb-3 text-xl font-semibold text-cyan-200">{name}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((d) => (
                <div key={`${d.doctorId}-${d.shiftId}`} className="rounded-2xl border border-white/10 bg-slate-800 p-5">
                  <div className="flex items-baseline justify-between">
                    <div className="text-xl font-semibold">{d.doctorName}</div>
                    <div className="text-slate-400">P.{d.room.replace("P.", "")} · {d.shiftName}</div>
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <div>
                      <div className="text-sm text-slate-400">Đang khám</div>
                      <div key={d.currentNumber ?? "none"} className="animate-in zoom-in-50 text-8xl leading-none font-black text-emerald-400 duration-500">
                        {d.currentNumber ?? "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1 text-sm text-slate-400">
                        <Users className="size-4" /> Đang chờ
                      </div>
                      <div key={d.waitingCount} className="animate-in zoom-in-50 text-5xl font-bold text-amber-300">{d.waitingCount}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
