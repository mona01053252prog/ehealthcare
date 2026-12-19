import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  HeartPulse,
  KeyRound,
  LoaderCircle,
  LogOut,
  QrCode,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { PatientHeaderButton } from "@/components/PatientProfileDialog";
import { api, errMsg, patientApi } from "@/lib/api";
import { usePatientAuth } from "@/patientAuth";

interface ScheduleOption {
  date: string;
  doctorId: number;
  doctorName: string;
  specialtyId: number;
  specialty: string;
  room: string;
  shiftId: number;
  shift: string;
  startTime: string;
  endTime: string;
  onlineRemaining: number;
}

interface BookingResult {
  code: string;
  appointmentDate: string;
  doctor: string;
  specialty: string;
  room: string;
  shift: string;
  startTime: string;
  endTime: string;
  status: string;
  depositAmount: number;
  depositStatus: string;
}

const DEMO_CODES = ["BH0001", "BH0002", "BH0003", "BH0004", "BH0005", "BH0006"];
const DEFAULT_PIN = "000000";

const localDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const addDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateString(date);
};
const timeLabel = (time: string) => time.slice(0, 5);

export default function AppointmentPage() {
  const today = addDays(0);
  const { patient, login, logout, setPortalOpen } = usePatientAuth();
  const [schedules, setSchedules] = useState<ScheduleOption[]>([]);
  const [patientCode, setPatientCode] = useState("");
  const [pin, setPin] = useState(DEFAULT_PIN);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [date, setDate] = useState(today);
  const [specialtyId, setSpecialtyId] = useState("");
  const [scheduleId, setScheduleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<BookingResult | null>(null);
  const [cancelMessage, setCancelMessage] = useState("");

  useEffect(() => {
    setLoadingSchedules(true);
    setLoadError("");
    api<ScheduleOption[]>("/api/appointments/availability", { token: null })
      .then(setSchedules)
      .catch((e) => setLoadError(errMsg(e)))
      .finally(() => setLoadingSchedules(false));
  }, []);

  const specialties = useMemo(() => {
    const unique = new Map<number, string>();
    schedules.forEach((schedule) => unique.set(schedule.specialtyId, schedule.specialty));
    return [...unique].sort((a, b) => a[1].localeCompare(b[1], "vi"));
  }, [schedules]);

  const options = useMemo(
    () => schedules.filter((schedule) => schedule.date === date && schedule.specialtyId === Number(specialtyId)),
    [date, schedules, specialtyId],
  );
  const selected = options.find((option) => `${option.doctorId}-${option.shiftId}` === scheduleId);
  const onlineRemaining = selected?.onlineRemaining ?? 0;

  const signInPatient = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoggingIn(true);
    setBooking(null);
    setError("");
    try {
      await login(patientCode.trim(), pin.trim());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoggingIn(false);
    }
  };

  const book = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!patient) return setError("Vui lòng đăng nhập bằng Mã bệnh nhân và PIN trước khi đặt lịch.");
    if (!selected) return setError("Vui lòng chọn ca khám.");
    setBusy(true);
    setError("");
    setBooking(null);
    try {
      const result = await patientApi<BookingResult>("/api/appointments", {
        body: { doctorId: selected.doctorId, shiftId: selected.shiftId, date },
      });
      setBooking(result);
      setCancelMessage("");
      setScheduleId("");
      const updated = await api<ScheduleOption[]>("/api/appointments/availability", { token: null });
      setSchedules(updated);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const cancelBooking = async () => {
    if (!booking || !confirm("Bạn muốn hủy lịch hẹn này?")) return;
    setBusy(true);
    try {
      const result = await patientApi<{ refundedAmount: number }>(
        "/api/appointments/" + encodeURIComponent(booking.code) + "/cancel",
        { method: "POST" },
      );
      setCancelMessage(
        result.refundedAmount > 0
          ? `Đã hủy lịch. Tiền cọc mô phỏng ${result.refundedAmount.toLocaleString("vi-VN")}đ được hoàn.`
          : "Đã hủy lịch. Do hủy trong vòng 24 giờ trước ca khám, tiền cọc được giữ lại.",
      );
      setBooking(null);
      const updated = await api<ScheduleOption[]>("/api/appointments/availability", { token: null });
      setSchedules(updated);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4">
          <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="flex size-9 items-center justify-center rounded-xl bg-teal-800 text-white">
              <HeartPulse className="size-5" />
            </span>
            eHealthCare
          </Link>
          <div className="flex items-center gap-3">
            <PatientHeaderButton />
            <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-800">
              <ArrowLeft className="size-4" /> Trang chủ
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 px-5 py-8 md:grid-cols-[1.2fr_0.8fr] md:py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="mb-7">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800">
              <CalendarDays className="size-6" />
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">Đặt lịch khám trực tuyến</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Đăng nhập bằng Mã bệnh nhân và Mã PIN 6 số (mặc định <b>000000</b>) để đặt lịch khám trong 7 ngày tới.
            </p>
          </div>

          {!patient && (
            <form onSubmit={signInPatient} className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Mã bệnh nhân
                  <Input
                    required
                    maxLength={50}
                    value={patientCode}
                    onChange={(e) => setPatientCode(e.target.value.toUpperCase())}
                    placeholder="Ví dụ: BH0001"
                    autoComplete="off"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Mã PIN (6 chữ số)
                  <Input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Mặc định: 000000"
                    autoComplete="off"
                  />
                </label>
              </div>
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <div className="font-semibold text-slate-800">Chọn nhanh bệnh nhân demo (PIN: {DEFAULT_PIN})</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DEMO_CODES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setPatientCode(code);
                        setPin(DEFAULT_PIN);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-teal-900 hover:border-teal-400 hover:bg-teal-50"
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
              {error && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                  {error}
                </p>
              )}
              <Button type="submit" size="lg" disabled={loggingIn || !patientCode.trim() || pin.length !== 6}>
                {loggingIn ? <LoaderCircle className="animate-spin" /> : <KeyRound />} Xác thực hồ sơ & Tiếp tục
              </Button>
            </form>
          )}

          {patient && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
                <span className="flex items-center gap-2 font-medium text-emerald-900">
                  <CheckCircle2 className="size-4" /> Đã xác thực: {patient.fullName} · {patient.cardCode}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold text-teal-800 underline underline-offset-2"
                    onClick={() => setPortalOpen(true)}
                  >
                    <QrCode className="size-3.5" /> Xem thẻ QR / Lịch hẹn
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 underline underline-offset-2 hover:text-slate-900"
                    onClick={() => {
                      logout();
                      setBooking(null);
                    }}
                  >
                    <LogOut className="size-3.5" /> Đổi bệnh nhân
                  </button>
                </div>
              </div>

              <form onSubmit={book} className="flex flex-col gap-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Ngày khám
                    <Input
                      required
                      type="date"
                      min={today}
                      max={addDays(7)}
                      value={date}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setScheduleId("");
                        setBooking(null);
                      }}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Chuyên khoa
                    <Select
                      required
                      value={specialtyId}
                      onChange={(e) => {
                        setSpecialtyId(e.target.value);
                        setScheduleId("");
                        setBooking(null);
                      }}
                    >
                      <option value="">Chọn chuyên khoa</option>
                      {specialties.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Bác sĩ và ca khám
                  <Select
                    required
                    value={scheduleId}
                    onChange={(e) => {
                      setScheduleId(e.target.value);
                      setBooking(null);
                    }}
                    disabled={!specialtyId || options.length === 0 || loadingSchedules}
                  >
                    <option value="">Chọn lịch khám</option>
                    {options
                      .filter((option) => option.onlineRemaining > 0)
                      .map((option) => (
                        <option key={`${option.doctorId}-${option.shiftId}`} value={`${option.doctorId}-${option.shiftId}`}>
                          {option.doctorName} · {option.shift} ({timeLabel(option.startTime)}–{timeLabel(option.endTime)}) · Phòng{" "}
                          {option.room} · Còn {option.onlineRemaining} chỗ online
                        </option>
                      ))}
                  </Select>
                </label>

                {specialtyId && options.length > 0 && options.every((option) => option.onlineRemaining <= 0) && (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Ca này đã hết quota đặt online; vui lòng chọn ngày/ca khác hoặc đến đăng ký trực tiếp nếu còn sức chứa.
                  </p>
                )}
                {loadError && (
                  <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                    {loadError}
                  </p>
                )}
                {!loadError && specialtyId && options.length === 0 && (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Không có lịch trực phù hợp trong ngày đã chọn.
                  </p>
                )}
                {error && (
                  <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                    {error}
                  </p>
                )}
                {selected &&
                  (() => {
                    const appointmentStart = new Date(`${date}T${selected.startTime}`);
                    const hoursUntilStart = (appointmentStart.getTime() - Date.now()) / 3_600_000;
                    return hoursUntilStart < 24 ? (
                      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                        Lịch bắt đầu trong vòng 24 giờ, nếu hủy lịch thì cọc 50.000đ sẽ không được hoàn.
                      </p>
                    ) : null;
                  })()}
                <Button type="submit" size="lg" disabled={busy || !!loadError || !selected || onlineRemaining === 0}>
                  {busy ? <LoaderCircle className="animate-spin" /> : <CalendarDays />} Đặt lịch · cọc 50.000đ
                </Button>
              </form>
            </div>
          )}

          {cancelMessage && (
            <p role="status" className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">
              {cancelMessage}
            </p>
          )}
          {booking && (
            <div role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="size-5" /> Đặt lịch thành công
              </div>
              <p className="mt-2 text-sm">
                Mã xác nhận: <strong className="select-all">{booking.code}</strong>
              </p>
              <p className="mt-1 text-sm">
                {booking.appointmentDate} · {booking.specialty} · {booking.doctor} · Phòng {booking.room}
              </p>
              <p className="mt-1 text-sm">
                Ca {booking.shift}, {timeLabel(booking.startTime)}–{timeLabel(booking.endTime)}.
              </p>
              <p className="mt-2 text-sm font-medium">
                Đã thu cọc mô phỏng {booking.depositAmount.toLocaleString("vi-VN")}đ; số tiền này được trừ vào viện phí khi thanh toán.
              </p>
              <p className="mt-2 text-xs leading-5">
                Hủy trước giờ bắt đầu ca ít nhất 24 giờ được hoàn cọc; hủy trễ hoặc không đến sẽ mất cọc. Lưu mã xác nhận để check-in tại tiếp tân.
              </p>
              <Button type="button" variant="outline" className="mt-3" disabled={busy} onClick={() => void cancelBooking()}>
                <XCircle /> Hủy lịch
              </Button>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <div className="rounded-2xl bg-teal-900 p-6 text-white">
            <Stethoscope className="size-7 text-teal-200" />
            <h2 className="mt-4 text-lg font-semibold">Bảo mật hồ sơ bằng mã PIN</h2>
            <p className="mt-2 text-sm leading-6 text-teal-50/85">
              Mã bệnh nhân chỉ là mã định danh, không phải mật khẩu. Hệ thống yêu cầu cả Mã bệnh nhân và Mã PIN 6 số trước khi hiển thị thông tin cá nhân, thẻ QR hoặc đặt lịch.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 font-semibold">
              <Clock3 className="size-5 text-teal-700" /> Lưu ý khi đặt lịch
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Đặt từ hôm nay đến hết ngày thứ 7.</li>
              <li>PIN mặc định cho hồ sơ mới hoặc hồ sơ demo là <b>000000</b>.</li>
              <li>Quên mã hoặc quên PIN: liên hệ Tiếp tân để xác minh giấy tờ trực tiếp và cấp lại.</li>
              <li>Cọc online 50.000đ được trừ toàn bộ vào viện phí; hủy trước 24 giờ được hoàn cọc.</li>
              <li>Thẻ bảo hiểm hết hạn cần được cập nhật trước khi khám.</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
