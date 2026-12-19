import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  History,
  KeyRound,
  LoaderCircle,
  LogOut,
  QrCode,
  ShieldAlert,
  Ticket,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth";
import { usePatientAuth } from "@/patientAuth";
import PatientQrCard from "@/components/PatientQrCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg, patientApi } from "@/lib/api";
import { useQueueUpdates } from "@/lib/signalr";
import { fmtDate, fmtDateTime } from "@/lib/utils";

interface InsurancePackageOption {
  id: number;
  name: string;
  monthlyFee: number;
  coverageRate: number;
  coverageCap: number;
}

interface MeProfile {
  id: number;
  cardCode: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  address: string;
  insuranceTypeId: number;
  insurance: string;
  coverageRate: number;
  coverageCap: number;
  cardExpiry: string | null;
  expired: boolean;
  pendingInsuranceTypeId: number | null;
  pendingInsurance: string | null;
  pendingInsuranceRequestedAt: string | null;
  availablePackages: InsurancePackageOption[];
  qrPayload: string;
  usingDefaultPin: boolean;
  health: {
    bloodType: string;
    rh: string;
    weightKg: number;
    heightCm: number;
    heartRate: number;
    systolicBloodPressure: number | null;
    diastolicBloodPressure: number | null;
    updatedOn: string;
  } | null;
}

interface ActiveQueueTicket {
  number: number;
  status: string;
  doctorName: string;
  room: string;
  specialty: string;
  shift: string;
  issuedAt: string;
  currentNumber: number | null;
  peopleAhead: number;
}

interface MyAppointment {
  code: string;
  appointmentDate: string;
  doctor: string;
  specialty: string;
  room: string;
  shift: string;
  startTime: string;
  endTime: string;
  status: string;
  depositStatus: string;
  depositAmount: number;
  canCancel: boolean;
}

interface MyVisit {
  code: string;
  visitDate: string;
  diagnosis: string;
  advice?: string;
  isPaid: boolean;
  doctor: string;
  specialty: string;
  items: {
    medicine: string;
    unit: string;
    morning: number;
    noon: number;
    afternoon: number;
    evening: number;
    mealTiming: string;
    quantity: number;
  }[];
}

const DEMO_PATIENTS = [
  { code: "BH0001", label: "BH0001 · Nguyễn Thị Mai" },
  { code: "BH0002", label: "BH0002 · Trần Văn Hùng" },
  { code: "BH0003", label: "BH0003 · Lê Hoàng Nam" },
  { code: "BH0004", label: "BH0004 · Phạm Minh Tuấn" },
  { code: "BH0005", label: "BH0005 · Hoàng Thị Lan" },
  { code: "BH0006", label: "BH0006 · Vũ Quang Hải" },
];
const DEFAULT_PIN = "000000";

type TabKey = "profile" | "queue" | "visits" | "pin";

export function PatientHeaderButton() {
  const { user } = useAuth();
  const { patient, setPortalOpen } = usePatientAuth();
  if (user) return null;
  return (
    <button
      type="button"
      onClick={() => setPortalOpen(true)}
      className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-2 text-sm font-semibold text-teal-900 transition hover:border-teal-600 hover:bg-teal-100/80"
      title={patient ? `Hồ sơ bệnh nhân: ${patient.fullName} (${patient.cardCode})` : "Đăng nhập hồ sơ bệnh nhân (Mã BN + PIN)"}
    >
      <span className="flex size-6 items-center justify-center rounded-full bg-teal-700 text-white">
        <UserRound className="size-3.5" />
      </span>
      <span className="max-w-40 truncate">
        {patient ? `${patient.cardCode} · ${patient.fullName}` : "Hồ sơ & Thẻ QR"}
      </span>
    </button>
  );
}

export default function PatientProfileDialog() {
  const { user } = useAuth();
  const { patient, login, logout, portalOpen, setPortalOpen } = usePatientAuth();
  const [cardCode, setCardCode] = useState("");
  const [pin, setPin] = useState(DEFAULT_PIN);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabKey>("profile");

  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [ticket, setTicket] = useState<ActiveQueueTicket | null>(null);
  const [appointments, setAppointments] = useState<MyAppointment[]>([]);
  const [visits, setVisits] = useState<MyVisit[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [selectedPkgId, setSelectedPkgId] = useState<string>("");

  const loadAll = useCallback(async () => {
    if (!patient) return;
    setLoadingData(true);
    try {
      const [me, statusRes, appts, vis] = await Promise.all([
        patientApi<MeProfile>("/api/me"),
        patientApi<{ ticket: ActiveQueueTicket | null }>("/api/me/status"),
        patientApi<MyAppointment[]>("/api/me/appointments"),
        patientApi<MyVisit[]>("/api/me/visits"),
      ]);
      setProfile(me);
      if (me.availablePackages?.length && !selectedPkgId) {
        setSelectedPkgId(String(me.availablePackages[0].id));
      }
      setTicket(statusRes.ticket);
      setAppointments(appts);
      setVisits(vis);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoadingData(false);
    }
  }, [patient]);

  useEffect(() => {
    if (portalOpen && patient) {
      void loadAll();
    }
  }, [portalOpen, patient, loadAll]);

  useQueueUpdates(() => {
    if (portalOpen && patient) {
      patientApi<{ ticket: ActiveQueueTicket | null }>("/api/me/status")
        .then((r) => setTicket(r.ticket))
        .catch(() => undefined);
    }
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await login(cardCode, pin);
      toast.success(`Xin chào ${p.fullName} (${p.cardCode}).`);
      setTab("profile");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelAppointment = async (code: string) => {
    if (!confirm(`Bạn có chắc muốn hủy lịch hẹn ${code}?`)) return;
    setBusy(true);
    try {
      const res = await patientApi<{ refundedAmount: number }>(`/api/appointments/${encodeURIComponent(code)}/cancel`, {
        method: "POST",
      });
      toast.success(
        res.refundedAmount > 0
          ? `Đã hủy lịch ${code}. Hoàn cọc mô phỏng ${res.refundedAmount.toLocaleString("vi-VN")}đ.`
          : `Đã hủy lịch ${code}. Do hủy trong vòng 24 giờ trước ca khám, tiền cọc không được hoàn.`
      );
      await loadAll();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const handlePurchaseInsurance = async () => {
    if (!selectedPkgId) return toast.error("Vui lòng chọn gói bảo hiểm.");
    const pkg = profile?.availablePackages?.find((x) => String(x.id) === selectedPkgId);
    if (!pkg) return;
    if (!confirm(`Xác nhận thanh toán online ${pkg.monthlyFee.toLocaleString("vi-VN")}đ để đăng ký / gia hạn ${pkg.name} (hiệu lực 1 tháng)?`)) return;
    setBusy(true);
    try {
      const res = await patientApi<{ message: string }>("/api/me/insurance/purchase", {
        body: { insuranceTypeId: Number(selectedPkgId) },
      });
      toast.success(res.message);
      await loadAll();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(newPin)) return toast.error("Mã PIN mới phải gồm đúng 6 chữ số.");
    if (newPin !== confirmPin) return toast.error("Xác nhận PIN mới không khớp.");
    setBusy(true);
    try {
      await patientApi("/api/me/change-pin", { body: { currentPin, newPin } });
      toast.success("Đã đổi mã PIN thành công.");
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setTab("profile");
      await loadAll();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  if (user) return null;

  return (
    <Dialog open={portalOpen} onOpenChange={setPortalOpen}>
      <DialogContent
        title={patient ? `Hồ sơ bệnh nhân · ${patient.fullName}` : "Đăng nhập cổng bệnh nhân"}
        description={
          patient
            ? `Mã bệnh nhân ${patient.cardCode} · Xem thẻ QR, trạng thái chờ khám và lịch sử khám của riêng bạn.`
            : "Nhập Mã bệnh nhân và Mã PIN 6 số (mặc định: 000000) để bảo vệ thông tin cá nhân."
        }
        className="sm:max-w-2xl"
      >
        {!patient ? (
          <div className="flex flex-col gap-4">
            <form onSubmit={handleLogin} className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="portal-card">Mã bệnh nhân</Label>
                <Input
                  id="portal-card"
                  required
                  autoFocus
                  placeholder="Ví dụ: BH0001"
                  value={cardCode}
                  onChange={(e) => setCardCode(e.target.value.toUpperCase())}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="portal-pin">Mã PIN (6 chữ số)</Label>
                <Input
                  id="portal-pin"
                  required
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Mặc định: 000000"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="w-full" disabled={busy || !cardCode.trim() || pin.length !== 6}>
                  {busy && <LoaderCircle className="animate-spin" />} Đăng nhập xem hồ sơ & Thẻ QR
                </Button>
              </div>
            </form>

            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <div className="font-semibold text-slate-800">Tài khoản bệnh nhân demo (PIN mặc định: {DEFAULT_PIN})</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DEMO_PATIENTS.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setCardCode(item.code);
                      setPin(DEFAULT_PIN);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-teal-900 transition hover:border-teal-400 hover:bg-teal-50"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Quên mã bệnh nhân hoặc mã PIN? Vui lòng liên hệ quầy Tiếp tân để xác minh giấy tờ trực tiếp và cấp lại PIN mặc định ({DEFAULT_PIN}).
              </p>
            </div>
          </div>
        ) : (
          <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant={tab === "profile" ? "default" : "outline"} onClick={() => setTab("profile")}>
                  <QrCode className="size-4" /> Thẻ QR & Hồ sơ
                </Button>
                <Button size="sm" variant={tab === "queue" ? "default" : "outline"} onClick={() => setTab("queue")}>
                  <Ticket className="size-4" /> Lượt khám & Lịch hẹn
                </Button>
                <Button size="sm" variant={tab === "visits" ? "default" : "outline"} onClick={() => setTab("visits")}>
                  <History className="size-4" /> Lịch sử khám ({visits.length})
                </Button>
                <Button size="sm" variant={tab === "pin" ? "default" : "outline"} onClick={() => setTab("pin")}>
                  <KeyRound className="size-4" /> Đổi PIN
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  logout();
                  setProfile(null);
                  toast.info("Đã đăng xuất khỏi cổng bệnh nhân.");
                }}
              >
                <LogOut className="size-4" /> Đăng xuất
              </Button>
            </div>

            {loadingData && !profile ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <LoaderCircle className="size-5 animate-spin" /> Đang tải hồ sơ bệnh nhân...
              </div>
            ) : null}

            {tab === "profile" && profile && (
              <div className="grid gap-4 md:grid-cols-[0.95fr_1.05fr]">
                <PatientQrCard cardCode={profile.cardCode} fullName={profile.fullName} qrPayload={profile.qrPayload} />
                <div className="flex flex-col gap-3">
                  {profile.usingDefaultPin && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
                      <div>
                        <b>Đang dùng PIN mặc định (000000).</b> Bạn có thể đổi sang PIN cá nhân trong mục{" "}
                        <button type="button" className="font-semibold underline" onClick={() => setTab("pin")}>
                          Đổi PIN
                        </button>
                        .
                      </div>
                    </div>
                  )}
                  <div className="rounded-2xl border border-slate-200 p-4 text-sm">
                    <div className="font-semibold text-slate-900">Thông tin cá nhân & Bảo hiểm</div>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-slate-500">Họ và tên</dt>
                        <dd className="font-semibold text-slate-900">{profile.fullName}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Mã định danh</dt>
                        <dd className="font-mono font-semibold text-teal-800">{profile.cardCode}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Ngày sinh / Giới tính</dt>
                        <dd className="font-medium">
                          {fmtDate(profile.dateOfBirth)} · {profile.gender === "Male" ? "Nam" : "Nữ"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Điện thoại</dt>
                        <dd className="font-medium">{profile.phone || "—"}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-slate-500">Bảo hiểm hiện tại</dt>
                        <dd className="font-medium">
                          {profile.insurance}{" "}
                          {profile.coverageRate > 0 ? (
                            <>
                              (Giảm {Math.round(profile.coverageRate * 100)}%, trần{" "}
                              {profile.coverageCap.toLocaleString("vi-VN")}đ) · Hạn thẻ:{" "}
                              {profile.cardExpiry ? fmtDate(profile.cardExpiry) : "Không giới hạn"}{" "}
                            </>
                          ) : (
                            <span className="text-slate-500">(Chưa hưởng miễn giảm BHYT) </span>
                          )}
                          {profile.expired && <Badge variant="destructive">Hết hạn</Badge>}
                        </dd>
                        {profile.pendingInsurance && (
                          <dd className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                            Đang chờ Thu ngân duyệt tại quầy: <b>{profile.pendingInsurance}</b>
                          </dd>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-slate-500">Địa chỉ</dt>
                        <dd className="font-medium">{profile.address || "—"}</dd>
                      </div>
                    </dl>
                  </div>

                  {profile.availablePackages && profile.availablePackages.length > 0 && (
                    <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-3.5 text-xs">
                      <div className="font-semibold text-teal-950">
                        Đăng ký / Gia hạn Bảo hiểm trực tuyến (Hiệu lực 1 tháng)
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Chọn gói bảo hiểm và bấm thanh toán online để kích hoạt ngay 1 tháng, hoặc nhờ Lễ tân đăng ký tại quầy.
                      </p>
                      <div className="mt-2.5 flex flex-col gap-2">
                        <select
                          aria-label="Chọn gói bảo hiểm"
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900"
                          value={selectedPkgId}
                          onChange={(e) => setSelectedPkgId(e.target.value)}
                        >
                          {profile.availablePackages.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.name} · {pkg.monthlyFee.toLocaleString("vi-VN")}đ/tháng · Giảm{" "}
                              {Math.round(pkg.coverageRate * 100)}% (trần {pkg.coverageCap.toLocaleString("vi-VN")}đ)
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy || !selectedPkgId}
                          onClick={() => void handlePurchaseInsurance()}
                        >
                          {busy && <LoaderCircle className="animate-spin" />} Thanh toán Online & Kích hoạt (1 tháng)
                        </Button>
                      </div>
                    </div>
                  )}
                  {profile.health && (
                    <div className="rounded-2xl border border-teal-100 bg-teal-50/50 p-3.5 text-xs text-teal-950">
                      <div className="font-semibold">Chỉ số sức khỏe gần nhất ({fmtDate(profile.health.updatedOn)})</div>
                      <p className="mt-1">
                        Nhóm máu {profile.health.bloodType}
                        {profile.health.rh === "Positive" ? "+" : "−"} · Cân nặng {profile.health.weightKg} kg · Chiều cao{" "}
                        {profile.health.heightCm} cm · Nhịp tim {profile.health.heartRate} bpm
                        {profile.health.systolicBloodPressure != null && profile.health.diastolicBloodPressure != null && (
                          <> · Huyết áp {profile.health.systolicBloodPressure}/{profile.health.diastolicBloodPressure} mmHg</>
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "queue" && (
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">Trạng thái lượt khám hôm nay</span>
                    <Button size="sm" variant="ghost" onClick={() => void loadAll()}>
                      Làm mới
                    </Button>
                  </div>
                  {ticket ? (
                    <div className="mt-3 grid gap-3 rounded-xl bg-teal-50 p-4 text-sm sm:grid-cols-3">
                      <div>
                        <div className="text-xs text-slate-500">Số thứ tự của bạn</div>
                        <div className="text-3xl font-black text-teal-800">{ticket.number}</div>
                        <Badge variant={ticket.status === "InProgress" ? "success" : "secondary"}>
                          {ticket.status === "InProgress" ? "Đang khám" : "Đang chờ"}
                        </Badge>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Số đang khám tại phòng</div>
                        <div className="text-2xl font-bold text-slate-900">{ticket.currentNumber ?? "—"}</div>
                        <div className="text-xs text-slate-600">Trước bạn còn {ticket.peopleAhead} người</div>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900">{ticket.doctorName}</div>
                        <div className="text-xs text-slate-600">
                          {ticket.specialty} · Phòng {ticket.room}
                        </div>
                        <div className="text-xs text-slate-500">Ca {ticket.shift}</div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Hiện bạn không có số thứ tự nào đang chờ khám. Khi đến viện, hãy đưa mã QR tại Kiosk để lấy số.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <CalendarDays className="size-4 text-teal-700" /> Lịch hẹn đặt trực tuyến ({appointments.length})
                  </div>
                  <div className="mt-3 flex flex-col gap-2.5">
                    {appointments.map((a) => (
                      <div key={a.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                        <div>
                          <div className="font-semibold">
                            <span className="font-mono text-teal-800">{a.code}</span> · {fmtDate(a.appointmentDate)} · Ca{" "}
                            {a.shift} ({a.startTime.slice(0, 5)}–{a.endTime.slice(0, 5)})
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {a.specialty} · {a.doctor} · Phòng {a.room} · Cọc {a.depositAmount.toLocaleString("vi-VN")}đ ({a.depositStatus})
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={a.status === "Confirmed" ? "secondary" : "outline"}>{a.status}</Badge>
                          {a.canCancel && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void handleCancelAppointment(a.code)}
                            >
                              <XCircle className="size-3.5" /> Hủy
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                    {appointments.length === 0 && (
                      <p className="text-sm text-muted-foreground">Bạn chưa có lịch hẹn trực tuyến nào.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === "visits" && (
              <div className="flex flex-col gap-3">
                {visits.map((v) => (
                  <div key={v.code} className="rounded-xl border p-3.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <b>
                        {v.code} · {v.specialty} · {v.doctor}
                      </b>
                      <span className="text-xs text-muted-foreground">{fmtDateTime(v.visitDate)}</span>
                    </div>
                    <p className="mt-1">
                      <span className="text-muted-foreground">Chẩn đoán:</span> {v.diagnosis}
                    </p>
                    {v.advice && (
                      <p className="mt-1">
                        <span className="text-muted-foreground">Lời dặn của bác sĩ:</span> {v.advice}
                      </p>
                    )}
                    {v.items.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                        {v.items.map((item, idx) => (
                          <li key={`${v.code}-${idx}`}>
                            {item.medicine} — Sáng {item.morning}, trưa {item.noon}, chiều {item.afternoon}, tối{" "}
                            {item.evening}; {item.mealTiming === "BeforeMeal" ? "trước ăn" : "sau ăn"}, SL{" "}
                            {item.quantity} {item.unit}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
                {visits.length === 0 && (
                  <p className="py-6 text-center text-sm text-muted-foreground">Chưa có lịch sử khám bệnh.</p>
                )}
              </div>
            )}

            {tab === "pin" && (
              <form onSubmit={handleChangePin} className="mx-auto flex w-full max-w-md flex-col gap-3 py-2">
                <div className="flex flex-col gap-1.5">
                  <Label>Mã PIN hiện tại (6 số, mặc định 000000)</Label>
                  <Input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Mã PIN mới (6 chữ số)</Label>
                  <Input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Nhập lại mã PIN mới</Label>
                  <Input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={busy}>
                  {busy && <LoaderCircle className="animate-spin" />} Cập nhật mã PIN
                </Button>
              </form>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
