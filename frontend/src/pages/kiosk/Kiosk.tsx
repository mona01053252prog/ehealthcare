import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Camera, CheckCircle2, CreditCard, HeartPulse, Home, LoaderCircle, ScanLine, Users } from "lucide-react";
import { homeFor, useAuth } from "@/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ApiError, api, errMsg, type DoctorBoardItem, type Specialty } from "@/lib/api";
import { useQueueUpdates } from "@/lib/signalr";
import { money } from "@/lib/utils";
import QrCameraScanner from "@/components/QrCameraScanner";

type Step = "scan" | "specialty" | "doctor" | "ticket";
interface Patient {
  patientId: number;
  fullName: string;
  greeting: string;
  insurance: string;
  waitingTicket: { number: number; status: string; doctorName: string; room: string } | null;
}
interface Ticket {
  number: number;
  doctorName: string;
  room: string;
  specialty: string;
  shift: string;
  peopleAhead: number;
  currentNumber: number | null;
}

/** Thẻ demo: Alt+1…Alt+7 giả lập việc quẹt thẻ (máy quét thật hoạt động như bàn phím). */
const DEMO_CARDS = ["BH0001", "BH0002", "BH0003", "BH0004", "BH0005", "BH0006", "BH0007"];
const AUTO_RESET_SECONDS = 20;

export default function Kiosk() {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>("scan");
  const [code, setCode] = useState("");
  const [cardCode, setCardCode] = useState("");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [specialty, setSpecialty] = useState<Specialty | null>(null);
  const [doctors, setDoctors] = useState<DoctorBoardItem[]>([]);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(AUTO_RESET_SECONDS);
  const [cameraOpen, setCameraOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setStep("scan");
    setCode("");
    setCardCode("");
    setPatient(null);
    setSpecialty(null);
    setDoctors([]);
    setTicket(null);
    setError("");
    setCountdown(AUTO_RESET_SECONDS);
  }, []);

  const scan = useCallback(async (raw: string) => {
    const c = raw.trim();
    if (!c) return;
    setBusy(true);
    setError("");
    try {
      const p = await api<Patient>(`/api/kiosk/card/${encodeURIComponent(c)}`);
      setCardCode(c);
      setPatient(p);
      setCode("");
      if (p.waitingTicket) {
        setStep("ticket");
        setTicket(null);
      } else {
        setSpecialties(await api<Specialty[]>("/api/kiosk/specialties"));
        setStep("specialty");
      }
    } catch (e) {
      setError(e instanceof ApiError && e.status === 0 ? errMsg(e) : errMsg(e));
      setCode("");
    } finally {
      setBusy(false);
    }
  }, []);
  const handleQrDetected = useCallback((value: string) => {
    setCameraOpen(false);
    void scan(value);
  }, [scan]);

  // Phím tắt giả lập quét thẻ (Alt+số) và Esc để hủy
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return reset();
      if (step !== "scan" || !e.altKey) return;
      const m = /^Digit([1-7])$/.exec(e.code);
      if (m) {
        e.preventDefault();
        void scan(DEMO_CARDS[Number(m[1]) - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, scan, reset]);

  // Máy quét như bàn phím: luôn giữ con trỏ trong ô nhập ở bước quét
  useEffect(() => {
    if (step === "scan") inputRef.current?.focus();
  }, [step, error]);

  const loadDoctors = useCallback(async () => {
    if (!specialty) return;
    setDoctorsLoading(true);
    try {
      setError("");
      setDoctors(await api<DoctorBoardItem[]>(`/api/kiosk/specialties/${specialty.id}/doctors`));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setDoctorsLoading(false);
    }
  }, [specialty]);

  useEffect(() => {
    if (step === "doctor") void loadDoctors();
  }, [step, loadDoctors]);
  // Số đang khám / số người chờ tự đổi khi bác sĩ gọi số
  useQueueUpdates(() => {
    if (step === "doctor") void loadDoctors();
  });

  const chooseSpecialty = async (s: Specialty) => {
    setSpecialty(s);
    setStep("doctor");
  };

  const takeTicket = async (d: DoctorBoardItem) => {
    setBusy(true);
    setError("");
    try {
      const t = await api<Ticket>("/api/kiosk/tickets", { body: { cardCode, doctorId: d.doctorId } });
      setTicket(t);
      setStep("ticket");
    } catch (e) {
      const message = errMsg(e);
      await loadDoctors();
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  // Tự quay về màn hình chờ sau khi nhận số
  useEffect(() => {
    if (step !== "ticket") return;
    setCountdown(AUTO_RESET_SECONDS);
    const t = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, [step]);
  useEffect(() => {
    if (step === "ticket" && countdown <= 0) reset();
  }, [countdown, step, reset]);

  const stepNo = step === "specialty" ? 1 : step === "doctor" ? 2 : 3;

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-accent via-background to-secondary">
      <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
        <div className="flex items-center gap-2 text-xl font-bold text-primary sm:gap-3 sm:text-3xl">
          <HeartPulse className="size-7 shrink-0 sm:size-9" /> eHealthCare
        </div>
        <div className="flex items-center gap-3">
          {step !== "scan" && step !== "ticket" && (
            <Badge variant="secondary" className="px-4 py-1.5 text-base">
              Bước {stepNo}/3
            </Badge>
          )}
          <Button asChild variant="ghost" size="icon" title={user ? "Quay lại phân hệ nhân viên" : "Trang chủ"}>
            <Link to={user ? homeFor(user.role) : "/"}><Home /></Link>
          </Button>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center px-4 pb-8 sm:px-6">
        {step === "scan" && (
          <div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 py-6 text-center sm:gap-8">
            <div className="flex size-32 items-center justify-center rounded-full bg-primary/10 sm:size-44">
              <ScanLine className="size-16 animate-pulse text-primary sm:size-24" />
            </div>
            <div>
              <h1 className="text-3xl font-bold sm:text-5xl">Vui lòng quét thẻ bảo hiểm</h1>
              <p className="mt-3 text-base text-muted-foreground sm:text-xl">Quét QR trên thẻ hoặc đưa mã vào máy quét</p>
            </div>
            <form
              className="flex w-full max-w-md gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void scan(code);
              }}
            >
              <Input
                ref={inputRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onBlur={() => { if (!cameraOpen) setTimeout(() => inputRef.current?.focus(), 0); }}
                placeholder="Hoặc nhập mã thẻ (VD: BH0001)"
                className="h-14 text-lg"
                autoComplete="off"
                aria-label="Mã thẻ"
              />
              <Button size="lg" className="h-14" disabled={busy || !code.trim()}>
                {busy ? <LoaderCircle className="animate-spin" /> : <CreditCard />} {busy ? "Đang kiểm tra..." : "Xác nhận"}
              </Button>
            </form>
            <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => setCameraOpen(true)}>
              <Camera /> Quét QR bằng camera
            </Button>
            {error && (
              <div className="w-full max-w-md rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-lg text-destructive">
                {error}
                <div className="mt-1 text-sm">Vui lòng quét lại hoặc liên hệ quầy hỗ trợ.</div>
              </div>
            )}
            <div className="rounded-xl border border-dashed bg-card/60 p-4 text-sm text-muted-foreground">
              <div className="mb-2 font-medium">Chế độ demo – phím tắt giả lập quét thẻ</div>
              <div className="flex flex-wrap justify-center gap-2">
                {DEMO_CARDS.map((c, i) => (
                  <Button key={c} type="button" size="sm" variant="outline" disabled={busy} onClick={() => void scan(c)}>
                    Alt+{i + 1} · {c}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step !== "scan" && patient && step !== "ticket" && (
          <div className="mb-6 text-center">
            <h1 className="text-4xl font-bold">{patient.greeting}</h1>
            <p className="mt-1 text-lg text-muted-foreground">{patient.insurance}</p>
          </div>
        )}

        {step === "specialty" && (
          <div className="w-full max-w-5xl">
            <h2 className="mb-4 text-center text-2xl font-semibold">Bạn muốn khám chuyên khoa nào?</h2>
            {specialties.length > 0 ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {specialties.map((s) => (
                <Button
                  key={s.id}
                  variant="outline"
                  className="h-32 flex-col gap-1 rounded-2xl border-2 bg-card text-2xl font-semibold hover:border-primary"
                  onClick={() => void chooseSpecialty(s)}
                >
                  {s.name}
                  <span className="text-base font-normal text-muted-foreground">Tiền khám {money(s.consultationFee)}</span>
                </Button>
              ))}
            </div> : <div className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">Chưa có chuyên khoa để đăng ký. Vui lòng liên hệ quầy hỗ trợ.</div>}
            <div className="mt-6 flex justify-center">
              <Button variant="secondary" size="lg" onClick={reset}>
                <ArrowLeft /> Quay lại
              </Button>
            </div>
          </div>
        )}

        {step === "doctor" && (
          <div className="w-full max-w-5xl">
            <h2 className="mb-4 text-center text-2xl font-semibold">
              Bác sĩ đang trực – {specialty?.name}
            </h2>
            {error && (
              <div className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center text-lg text-destructive">
                {error}
              </div>
            )}
            {doctorsLoading && doctors.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border bg-card p-10 text-muted-foreground">
                <LoaderCircle className="size-5 animate-spin" /> Đang tải danh sách bác sĩ...
              </div>
            ) : doctors.length === 0 ? (
              <div className="rounded-2xl border bg-card p-10 text-center text-xl text-muted-foreground">
                Hiện chưa có bác sĩ chuyên khoa này đang trực.
                <div className="mt-1 text-base">Vui lòng chọn chuyên khoa khác hoặc quay lại sau.</div>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {doctors.map((d) => (
                  <div key={`${d.doctorId}-${d.shiftId}`} className="flex flex-col gap-4 rounded-2xl border-2 bg-card p-5 shadow-sm">
                    <div>
                      <div className="text-2xl font-bold">{d.doctorName}</div>
                      <div className="text-muted-foreground">
                        Phòng {d.room} · Ca {d.shiftName}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-center">
                      <div className="rounded-xl bg-primary/10 p-3">
                        <div className="text-sm text-muted-foreground">Đang khám</div>
                        <div key={d.currentNumber ?? "none"} className="animate-in zoom-in-50 text-5xl font-bold text-primary">
                          {d.currentNumber ?? "—"}
                        </div>
                      </div>
                      <div className="rounded-xl bg-warning/20 p-3">
                        <div className="flex items-center justify-center gap-1 text-sm text-muted-foreground">
                          <Users className="size-4" /> Đang chờ
                        </div>
                        <div key={d.waitingCount} className="animate-in zoom-in-50 text-5xl font-bold">{d.waitingCount}</div>
                      </div>
                    </div>
                    <div className="text-center text-sm text-muted-foreground">
                      Sức chứa còn {d.remainingCapacity}/{d.maxCapacity} lượt
                    </div>
                    <Button size="lg" className="h-14 text-lg" disabled={busy || d.remainingCapacity <= 0} onClick={() => void takeTicket(d)}>
                      {busy ? <LoaderCircle className="animate-spin" /> : null}
                      {busy ? "Đang lấy số..." : d.remainingCapacity <= 0 ? "Đã đủ sức chứa ca này" : "Lấy số thứ tự"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-6 flex justify-center gap-3">
              <Button variant="secondary" size="lg" onClick={() => { setError(""); setStep("specialty"); }}>
                <ArrowLeft /> Chọn chuyên khoa khác
              </Button>
            </div>
          </div>
        )}

        {step === "ticket" && (
          <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 text-center">
            <CheckCircle2 className="size-16 text-success" />
            {ticket ? (
              <>
                <h1 className="text-3xl font-bold">Số thứ tự của bạn</h1>
                <div className="rounded-3xl border-4 border-primary bg-card px-10 py-5 text-7xl leading-none font-black text-primary shadow-lg sm:px-16 sm:py-6 sm:text-[9rem]">
                  {ticket.number}
                </div>
                <div className="space-y-1 text-xl">
                  <div className="font-semibold">{ticket.doctorName}</div>
                  <div className="text-muted-foreground">
                    {ticket.specialty} · Phòng {ticket.room} · Ca {ticket.shift}
                  </div>
                  <div>
                    Trước bạn còn <b>{ticket.peopleAhead}</b> người
                    {ticket.currentNumber != null && <> · Đang khám số <b>{ticket.currentNumber}</b></>}
                  </div>
                </div>
              </>
            ) : (
              <>
                <h1 className="text-3xl font-bold">{patient?.greeting}</h1>
                <p className="text-xl">
                  Bạn đã có số <b className="text-4xl text-primary">{patient?.waitingTicket?.number}</b>
                  {patient?.waitingTicket?.status === "InProgress" ? " đang được khám" : " đang chờ"}
                  <br /> {patient?.waitingTicket?.doctorName} · Phòng {patient?.waitingTicket?.room}
                </p>
              </>
            )}
            <p className="text-muted-foreground">Vui lòng đến phòng khám và chờ gọi số.</p>
            <Button size="lg" className="h-14 px-10 text-lg" onClick={reset}>
              Hoàn tất ({Math.max(countdown, 0)}s)
            </Button>
          </div>
        )}
      </main>
      <Dialog open={cameraOpen} onOpenChange={setCameraOpen}>
        <DialogContent title="Quét QR bệnh nhân" description="Đưa mã QR bệnh nhân vào khung hình hoặc chọn ảnh QR.">
          {cameraOpen && <QrCameraScanner onDetected={handleQrDetected} onClose={() => setCameraOpen(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
