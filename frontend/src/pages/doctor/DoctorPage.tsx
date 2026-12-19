import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BellRing, FileText, History, LoaderCircle, Plus, Printer, RefreshCw, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errMsg, type Medicine } from "@/lib/api";
import { useQueueUpdates } from "@/lib/signalr";
import { fmtDate, fmtDateTime } from "@/lib/utils";

interface Ticket {
  id: number;
  number: number;
  status: string;
  patient: {
    patientId: number;
    fullName: string;
    cardCode: string;
    dateOfBirth: string;
    age: number;
    gender: string;
    phone: string;
    insurance: string;
  };
}
interface Health {
  bloodType: string;
  rh: string;
  weightKg: number;
  heightCm: number;
  heartRate: number;
  systolicBloodPressure: number | null;
  diastolicBloodPressure: number | null;
  updatedOn: string;
}
interface QueueState {
  doctor: { id: number; fullName: string; room: string; specialty: string };
  onDuty: boolean;
  shifts: string[];
  current: { ticket: Ticket; health: Health | null; hasVisit: boolean } | null;
  waiting: Ticket[];
  staleUnexamined: number;
}
interface Line {
  medicineId: string;
  morning: string;
  noon: string;
  afternoon: string;
  evening: string;
  mealTiming: "BeforeMeal" | "AfterMeal";
  quantity: string;
}
interface HistoryItem {
  id: number;
  code: string;
  visitDate: string;
  diagnosis: string;
  advice: string;
  doctor: string;
  specialty: string;
  items: { medicine: string; unit: string; morning: number; noon: number; afternoon: number; evening: number; mealTiming: string; quantity: number }[];
}

const emptyLine = (): Line => ({ medicineId: "", morning: "0", noon: "0", afternoon: "0", evening: "0", mealTiming: "AfterMeal", quantity: "1" });
const genderVi = (g: string) => (g === "Male" ? "Nam" : "Nữ");

export default function DoctorPage() {
  const [q, setQ] = useState<QueueState | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [diagnosis, setDiagnosis] = useState("");
  const [advice, setAdvice] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [savedCode, setSavedCode] = useState<Record<number, string>>({});
  const [history, setHistory] = useState<HistoryItem[] | null>(null);
  const [printVisit, setPrintVisit] = useState<HistoryItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [skippingId, setSkippingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setQ(await api<QueueState>("/api/doctor/queue"));
      setLoadError("");
    } catch (e) {
      setLoadError(errMsg(e));
    }
  }, []);

  useEffect(() => {
    void load();
    api<Medicine[]>("/api/doctor/medicines").then(setMedicines).catch((e) => toast.error(errMsg(e)));
  }, [load]);
  useQueueUpdates(load); // có người lấy số mới là danh sách chờ tự cập nhật

  const currentId = q?.current?.ticket.id;
  useEffect(() => {
    setDiagnosis("");
    setAdvice("");
    setLines([]);
  }, [currentId]);

  const callNext = async () => {
    if (q?.current && !q.current.hasVisit && !savedCode[q.current.ticket.id]) {
      if (!confirm("Chưa lập phiếu khám cho bệnh nhân đang khám. Vẫn gọi số tiếp theo?")) return;
    }
    setBusy(true);
    try {
      const r = await api<{ calledNumber: number | null; empty: boolean; queue: QueueState }>("/api/doctor/call-next", { method: "POST" });
      setQ(r.queue);
      if (r.empty) toast.info("Đã hết số, không còn người chờ.");
      else toast.success(`Đã gọi số ${r.calledNumber}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const skip = async (t: Ticket) => {
    if (!confirm(`Bỏ qua số ${t.number} – ${t.patient.fullName} (vắng mặt)?`)) return;
    setSkippingId(t.id);
    try {
      setQ(await api<QueueState>(`/api/doctor/tickets/${t.id}/skip`, { method: "POST" }));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSkippingId(null);
    }
  };

  const save = async () => {
    if (!q?.current) return;
    if (!diagnosis.trim()) return toast.error("Vui lòng nhập bệnh chẩn đoán.");
    if (lines.some((l) => !l.medicineId)) return toast.error("Hãy chọn thuốc cho mọi dòng đơn hoặc xóa dòng trống.");
    if (lines.some((l) => (Number(l.morning) || 0) + (Number(l.noon) || 0) + (Number(l.afternoon) || 0) + (Number(l.evening) || 0) <= 0))
      return toast.error("Mỗi thuốc trong đơn cần có ít nhất một cữ uống (Sáng/Trưa/Chiều/Tối) lớn hơn 0.");
    setBusy(true);
    try {
      const r = await api<{ id: number; code: string }>("/api/doctor/visits", {
        body: {
          ticketId: q.current.ticket.id,
          diagnosis,
          advice,
          items: lines.map((l) => ({
            medicineId: Number(l.medicineId),
            morning: Number(l.morning) || 0,
            noon: Number(l.noon) || 0,
            afternoon: Number(l.afternoon) || 0,
            evening: Number(l.evening) || 0,
            mealTiming: l.mealTiming,
            quantity: Number(l.quantity) || 0,
          })),
        },
      });
      setSavedCode((s) => ({ ...s, [q.current!.ticket.id]: r.code }));
      toast.success(`Đã lưu phiếu khám ${r.code}`);
      void load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async (patientId: number) => {
    try {
      setHistory(await api<HistoryItem[]>(`/api/doctor/patients/${patientId}/history`));
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const printPrescription = async (patientId: number) => {
    try {
      const visits = await api<HistoryItem[]>(`/api/doctor/patients/${patientId}/history`);
      const visit = visits[0];
      if (!visit) return toast.error("Không tìm thấy phiếu khám để in.");
      setPrintVisit(visit);
      window.setTimeout(() => window.print(), 100);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  if (!q) return (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
      {loadError ? (
        <>
          <p className="text-sm text-destructive">{loadError}</p>
          <Button variant="outline" onClick={() => void load()}><RefreshCw /> Thử tải lại</Button>
        </>
      ) : (
        <><LoaderCircle className="size-6 animate-spin text-primary" /><p className="text-sm text-muted-foreground">Đang tải phòng khám...</p></>
      )}
    </div>
  );
  const cur = q.current;
  const code = cur ? savedCode[cur.ticket.id] : undefined;
  const locked = !!cur && (cur.hasVisit || !!code);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-6">
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xl font-semibold">{q.doctor.fullName}</div>
              <div className="text-sm text-muted-foreground">
                {q.doctor.specialty} · Phòng {q.doctor.room} ·{" "}
                {q.onDuty ? <>Ca đang trực: <b>{q.shifts.join(", ")}</b></> : "Hiện không trong ca trực"}
              </div>
            </div>
            <Button size="lg" onClick={() => void callNext()} disabled={busy || !q.onDuty}>
              <BellRing /> Gọi số tiếp theo
            </Button>
          </CardContent>
        </Card>

        {loadError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <span>{loadError} Đang hiển thị dữ liệu gần nhất.</span>
            <Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw /> Tải lại</Button>
          </div>
        )}

        {q.staleUnexamined > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-warning bg-warning/20 p-3 text-sm">
            <AlertTriangle className="size-4" /> Còn <b>{q.staleUnexamined}</b> bệnh nhân chưa khám từ ca trước; hệ thống sẽ tự chuyển sang bác sĩ cùng chuyên khoa khi ca đang trực còn sức chứa.
          </div>
        )}

        {!cur ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              Chưa có bệnh nhân đang khám. Nhấn <b>Gọi số tiếp theo</b> để bắt đầu.
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader className="flex-row items-start justify-between">
                <div>
                  <CardTitle className="flex items-center gap-3 text-2xl">
                    <span className="rounded-lg bg-primary px-3 py-1 text-primary-foreground">{cur.ticket.number}</span>
                    {cur.ticket.patient.fullName}
                  </CardTitle>
                  <CardDescription className="mt-2">
                    {genderVi(cur.ticket.patient.gender)} · {cur.ticket.patient.age} tuổi (sinh {fmtDate(cur.ticket.patient.dateOfBirth)}) · {cur.ticket.patient.insurance} · SĐT {cur.ticket.patient.phone} · Thẻ {cur.ticket.patient.cardCode}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  {locked && <Button variant="outline" size="sm" onClick={() => void printPrescription(cur.ticket.patient.patientId)}><Printer /> In đơn thuốc</Button>}
                  <Button variant="outline" size="sm" onClick={() => void openHistory(cur.ticket.patient.patientId)}><History /> Lịch sử khám</Button>
                </div>
              </CardHeader>
              {cur.health && (
                <CardContent>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 text-sm sm:grid-cols-5">
                    <div>Nhóm máu: <b>{cur.health.bloodType}{cur.health.rh === "Positive" ? "+" : "−"}</b></div>
                    <div>Cân nặng: <b>{cur.health.weightKg} kg</b></div>
                    <div>Chiều cao: <b>{cur.health.heightCm} cm</b></div>
                    <div>Nhịp tim: <b>{cur.health.heartRate} bpm</b></div>
                    {cur.health.systolicBloodPressure != null && cur.health.diastolicBloodPressure != null &&
                      <div>Huyết áp: <b>{cur.health.systolicBloodPressure}/{cur.health.diastolicBloodPressure} mmHg</b></div>}
                    <div className="text-muted-foreground">Cập nhật {fmtDate(cur.health.updatedOn)}</div>
                  </div>
                </CardContent>
              )}
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><FileText className="size-5" /> Phiếu khám bệnh</CardTitle>
                {locked && (
                  <CardDescription>
                    <Badge variant="success">Đã lập phiếu {code ?? ""}</Badge> Bạn có thể gọi số tiếp theo.
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="dx">Bệnh chẩn đoán *</Label>
                  <Textarea id="dx" disabled={locked} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="VD: Viêm họng cấp" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="advice">Lời dặn (tùy chọn)</Label>
                  <Textarea id="advice" maxLength={1000} disabled={locked} value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder="Ví dụ: giảm muối, tái khám sau 30 ngày" />
                </div>

                <div className="flex items-center justify-between">
                  <Label>Đơn thuốc ({lines.length} thuốc)</Label>
                  <Button size="sm" variant="outline" disabled={locked} onClick={() => setLines((l) => [...l, emptyLine()])}>
                    <Plus /> Thêm thuốc
                  </Button>
                </div>
                {lines.length === 0 && <p className="text-sm text-muted-foreground">Chưa có thuốc. Có thể lưu phiếu chỉ có chẩn đoán.</p>}
                {lines.map((l, i) => (
                  <div key={i} className="grid gap-2 rounded-lg border p-3 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <Label className="mb-1 text-xs">Thuốc</Label>
                      <Select disabled={locked} value={l.medicineId} onChange={(e) => setLine(i, { medicineId: e.target.value })}>
                        <option value="">-- Chọn thuốc --</option>
                        {medicines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.unit}) {m.stockQuantity !== undefined ? `· Kho: ${m.stockQuantity}` : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {(["morning", "noon", "afternoon", "evening"] as const).map((k, idx) => (
                      <div key={k} className="md:col-span-1">
                        <Label className="mb-1 text-xs">{["Sáng", "Trưa", "Chiều", "Tối"][idx]}</Label>
                        <Input disabled={locked} type="number" min="0" step="0.5" value={l[k]} onChange={(e) => setLine(i, { [k]: e.target.value })} />
                      </div>
                    ))}
                    <div className="md:col-span-2">
                      <Label className="mb-1 text-xs">Uống</Label>
                      <Select disabled={locked} value={l.mealTiming} onChange={(e) => setLine(i, { mealTiming: e.target.value as Line["mealTiming"] })}>
                        <option value="BeforeMeal">Trước ăn</option>
                        <option value="AfterMeal">Sau ăn</option>
                      </Select>
                    </div>
                    <div className="md:col-span-1">
                      <Label className="mb-1 text-xs">SL</Label>
                      <Input disabled={locked} type="number" min="1" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
                    </div>
                    <div className="flex items-end md:col-span-1">
                      <Button size="icon" variant="ghost" disabled={locked} onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))} title="Xóa dòng">
                        <Trash2 className="text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}

                <div className="flex justify-end">
                  <Button size="lg" disabled={busy || locked} onClick={() => void save()}>Lưu phiếu khám</Button>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Card className="h-fit lg:sticky lg:top-20">
        <CardHeader>
          <CardTitle>Danh sách chờ</CardTitle>
          <CardDescription>{q.waiting.length} người · cập nhật tức thời</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {q.waiting.length === 0 && <p className="text-sm text-muted-foreground">Không có ai đang chờ.</p>}
          {q.waiting.map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-lg border p-2.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-lg font-bold">{t.number}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{t.patient.fullName}</div>
                <div className="text-xs text-muted-foreground">{t.patient.age} tuổi · {t.patient.insurance}</div>
              </div>
              <Button size="icon" variant="ghost" title="Bỏ qua (vắng mặt)" disabled={skippingId !== null} onClick={() => void skip(t)}>
                {skippingId === t.id ? <LoaderCircle className="animate-spin" /> : <UserX />}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={history !== null} onOpenChange={(o) => !o && setHistory(null)}>
        <DialogContent title="Lịch sử khám" description="Các phiếu khám trước đây, mới nhất ở trên." className="sm:max-w-2xl">
          {history?.length === 0 && <p className="text-muted-foreground">Bệnh nhân chưa có lịch sử khám.</p>}
          <div className="flex flex-col gap-3">
            {history?.map((h) => (
              <div key={h.id} className="rounded-lg border p-3 text-sm">
                <div className="flex justify-between font-medium">
                  <span>{h.code} · {h.specialty}</span>
                  <span className="text-muted-foreground">{fmtDateTime(h.visitDate)}</span>
                </div>
                <div className="mt-1">{h.doctor}</div>
                <div className="mt-1"><b>Chẩn đoán:</b> {h.diagnosis}</div>
                {h.advice && <div className="mt-1"><b>Lời dặn:</b> {h.advice}</div>}
                {h.items.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                    {h.items.map((it, i) => (
                      <li key={i}>
                        {it.medicine} – S{it.morning}/T{it.noon}/C{it.afternoon}/Tối{it.evening}, {it.mealTiming === "BeforeMeal" ? "trước ăn" : "sau ăn"}, SL {it.quantity} {it.unit}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {printVisit && cur && (
        <section className="print-area hidden p-8 text-slate-950 print:block">
          <div className="mx-auto max-w-3xl">
            <header className="border-b-2 border-slate-800 pb-4 text-center">
              <p className="text-sm font-semibold uppercase tracking-widest">eHealthCare · Phiếu khám bệnh</p>
              <h1 className="mt-2 text-2xl font-bold">ĐƠN THUỐC</h1>
              <p className="mt-1 text-sm">{fmtDateTime(printVisit.visitDate)}</p>
            </header>
            <div className="grid gap-2 border-b py-4 text-sm sm:grid-cols-2">
              <p><b>Bệnh nhân:</b> {cur.ticket.patient.fullName}</p><p><b>Mã bệnh nhân:</b> {cur.ticket.patient.cardCode}</p>
              <p><b>Ngày sinh:</b> {fmtDate(cur.ticket.patient.dateOfBirth)}</p><p><b>Bác sĩ:</b> {printVisit.doctor}</p>
              <p className="sm:col-span-2"><b>Chẩn đoán:</b> {printVisit.diagnosis}</p>
              {printVisit.advice && <p className="sm:col-span-2"><b>Lời dặn:</b> {printVisit.advice}</p>}
            </div>
            {printVisit.items.length ? <table className="mt-4 w-full border-collapse text-sm">
              <thead><tr className="border-b text-left"><th className="py-2">Thuốc</th><th>Liều dùng sáng / trưa / chiều / tối</th><th>Cách dùng</th><th>Số lượng</th></tr></thead>
              <tbody>{printVisit.items.map((item, index) => <tr key={index} className="border-b align-top">
                <td className="py-2 pr-3 font-medium">{item.medicine}</td>
                <td className="py-2 pr-3">{item.morning} / {item.noon} / {item.afternoon} / {item.evening}</td>
                <td className="py-2 pr-3">{item.mealTiming === "BeforeMeal" ? "Trước ăn" : "Sau ăn"}</td>
                <td className="py-2">{item.quantity} {item.unit}</td>
              </tr>)}</tbody>
            </table> : <p className="mt-4 text-sm">Không kê thuốc.</p>}
            <p className="mt-10 text-right text-sm">Bác sĩ điều trị<br /><br /><b>{printVisit.doctor}</b></p>
          </div>
        </section>
      )}
    </div>
  );
}
