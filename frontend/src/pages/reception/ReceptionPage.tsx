import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, CalendarCheck2, ClipboardPlus, FilePlus2, HeartPulse, History, KeyRound, LoaderCircle, MonitorPlay, Pencil, QrCode, ScanLine, Search, Ticket, Users, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import PatientQrCard from "@/components/PatientQrCard";
import QrCameraScanner from "@/components/QrCameraScanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errMsg, type DoctorBoardItem, type Specialty } from "@/lib/api";
import { useQueueUpdates } from "@/lib/signalr";
import { fmtDate, fmtDateTime } from "@/lib/utils";

interface PatientRow {
  id: number;
  cardCode: string;
  fullName: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  familyPhone: string;
  address: string;
  cardExpiry: string | null;
  insurance: string;
  insuranceTypeId: number;
  pendingInsuranceTypeId?: number | null;
  pendingInsurance?: string | null;
  pendingInsuranceRequestedAt?: string | null;
}
interface InsuranceOption { id: number; name: string; monthlyFee: number; coverageRate: number; coverageCap: number }
interface HealthForm {
  bloodType: string; rh: string; weightKg: string; heightCm: string; heartRate: string;
  systolicBloodPressure: string; diastolicBloodPressure: string;
}
interface PatientDetail extends PatientRow {
  health: {
    id: number; bloodType: string; rh: string; weightKg: number; heightCm: number; heartRate: number;
    systolicBloodPressure: number | null; diastolicBloodPressure: number | null; updatedOn: string;
  }[];
  visits: { id: number; code: string; visitDate: string; diagnosis: string; doctor: string; specialty: string; isPaid: boolean; dispensedAt: string | null; items: { medicine: string; unit: string; morning: number; noon: number; afternoon: number; evening: number; mealTiming: string; quantity: number }[] }[];
  activeTicket: { number: number; status: string; doctor: string; room: string } | null;
}
interface PatientForm {
  fullName: string; dateOfBirth: string; gender: string; address: string; phone: string;
  familyPhone: string; insuranceTypeId: string; cardExpiry: string;
}
const blankPatient = (): PatientForm => ({ fullName: "", dateOfBirth: "", gender: "Female", address: "", phone: "", familyPhone: "", insuranceTypeId: "", cardExpiry: "" });
const blankHealth = (): HealthForm => ({
  bloodType: "O", rh: "Positive", weightKg: "", heightCm: "", heartRate: "",
  systolicBloodPressure: "", diastolicBloodPressure: "",
});

export default function ReceptionPage() {
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [insuranceOptions, setInsuranceOptions] = useState<InsuranceOption[]>([]);
  const [specialtyId, setSpecialtyId] = useState("");
  const [doctors, setDoctors] = useState<DoctorBoardItem[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<PatientForm>(blankPatient());
  const [includeHealth, setIncludeHealth] = useState(false);
  const [health, setHealth] = useState<HealthForm>(blankHealth());
  const [busy, setBusy] = useState(false);
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [appointmentCode, setAppointmentCode] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [scanQrOpen, setScanQrOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [board, setBoard] = useState<DoctorBoardItem[]>([]);
  const [reqInsId, setReqInsId] = useState("");

  const requestInsuranceApproval = async () => {
    if (!patient || !reqInsId) return toast.error("Vui lòng chọn gói bảo hiểm cần đăng ký hộ bệnh nhân.");
    setBusy(true);
    try {
      const res = await api<{ message: string }>(`/api/reception/patients/${patient.id}/request-insurance`, {
        body: { insuranceTypeId: Number(reqInsId) },
      });
      toast.success(res.message);
      await openPatient(patient.id);
      await loadPatients();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const resetPatientPin = async () => {
    if (!patient) return;
    if (!confirm(`Đã xác minh giấy tờ trực tiếp của ${patient.fullName} (${patient.cardCode})? Đặt lại mã PIN về mặc định 000000?`)) return;
    setBusy(true);
    try {
      const res = await api<{ message: string; defaultPin: string }>(`/api/reception/patients/${patient.id}/reset-pin`, {
        method: "POST",
        body: {},
      });
      toast.success(`${res.message} (PIN: ${res.defaultPin})`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const saveHealthRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!patient) return;
    const required = [health.weightKg, health.heightCm, health.heartRate];
    if (required.some((value) => !value.trim())) return toast.error("Điền đủ cân nặng, chiều cao và nhịp tim.");
    if (!!health.systolicBloodPressure !== !!health.diastolicBloodPressure)
      return toast.error("Nhập cả huyết áp tâm thu và tâm trương, hoặc để trống cả hai.");

    setBusy(true);
    try {
      await api(`/api/reception/patients/${patient.id}/health`, {
        body: {
          bloodType: health.bloodType,
          rh: health.rh,
          weightKg: Number(health.weightKg),
          heightCm: Number(health.heightCm),
          heartRate: Number(health.heartRate),
          systolicBloodPressure: health.systolicBloodPressure ? Number(health.systolicBloodPressure) : null,
          diastolicBloodPressure: health.diastolicBloodPressure ? Number(health.diastolicBloodPressure) : null,
        },
      });
      await openPatient(patient.id);
      setHealthOpen(false);
      toast.success("Đã thêm bản ghi sức khỏe mới, lịch sử cũ được giữ nguyên.");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const loadPatients = useCallback(async () => {
    setLoadingPatients(true);
    try { setPatients(await api<PatientRow[]>(`/api/reception/patients${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`)); }
    catch (e) { toast.error(errMsg(e)); }
    finally { setLoadingPatients(false); }
  }, [query]);

  const loadSpecialties = useCallback(async () => {
    try { setSpecialties(await api<Specialty[]>("/api/reception/specialties")); }
    catch (e) { toast.error(errMsg(e)); }
  }, []);
  const loadInsurance = useCallback(async () => {
    try {
      const opts = await api<InsuranceOption[]>("/api/reception/insurance-types");
      setInsuranceOptions(opts);
      const firstPaid = opts.find((o) => o.monthlyFee > 0);
      if (firstPaid) setReqInsId(String(firstPaid.id));
    } catch (e) {
      toast.error(errMsg(e));
    }
  }, []);

  const openPatient = useCallback(async (id: number) => {
    try { setPatient(await api<PatientDetail>(`/api/reception/patients/${id}`)); }
    catch (e) { toast.error(errMsg(e)); }
  }, []);

  const loadBoard = useCallback(async () => {
    try { setBoard(await api<DoctorBoardItem[]>("/api/display/board")); }
    catch { /* ignore background board refresh errors */ }
  }, []);

  const handleQrScanned = useCallback(async (raw: string) => {
    setScanQrOpen(false);
    const cleaned = raw.trim().replace(/^EHC:/i, "").trim();
    if (!cleaned) return;
    setQuery(cleaned);
    setLoadingPatients(true);
    try {
      const rows = await api<PatientRow[]>(`/api/reception/patients?q=${encodeURIComponent(raw.trim())}`);
      setPatients(rows);
      const exact = rows.find((r) => r.cardCode.toUpperCase() === cleaned.toUpperCase()) ?? rows[0];
      if (exact) {
        await openPatient(exact.id);
        toast.success(`Đã quét QR và mở hồ sơ: ${exact.fullName} (${exact.cardCode})`);
      } else {
        toast.error(`Không tìm thấy hồ sơ bệnh nhân với mã QR "${raw}".`);
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoadingPatients(false);
    }
  }, [openPatient]);

  useEffect(() => { void loadPatients(); }, [loadPatients]);
  useEffect(() => { void loadSpecialties(); }, [loadSpecialties]);
  useEffect(() => { void loadInsurance(); }, [loadInsurance]);
  useEffect(() => { void loadBoard(); }, [loadBoard]);
  useQueueUpdates(() => {
    void loadBoard();
    if (patient) void openPatient(patient.id);
  });
  useEffect(() => {
    if (!specialtyId) {
      setDoctors([]);
      setDoctorId("");
      return;
    }
    api<DoctorBoardItem[]>(`/api/reception/specialties/${specialtyId}/doctors`)
      .then((items) => {
        const filtered = items.filter((item) => item.specialtyId === Number(specialtyId));
        setDoctors(filtered);
        setDoctorId((prev) => (filtered.some((d) => String(d.doctorId) === prev) ? prev : ""));
      })
      .catch((e) => toast.error(errMsg(e)));
  }, [specialtyId]);

  const selectedDoctor = useMemo(() => doctors.find((doctor) => doctor.doctorId === Number(doctorId)), [doctors, doctorId]);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const newPatient = () => {
    setEditing(false);
    const noIns = insuranceOptions.find((o) => o.monthlyFee === 0);
    setForm({ ...blankPatient(), insuranceTypeId: noIns ? String(noIns.id) : "" });
    setHealth(blankHealth());
    setIncludeHealth(false);
    setFormOpen(true);
  };
  const editPatient = () => {
    if (!patient) return;
    setForm({
      fullName: patient.fullName, dateOfBirth: patient.dateOfBirth, gender: patient.gender,
      address: patient.address, phone: patient.phone, familyPhone: patient.familyPhone,
      insuranceTypeId: String(patient.insuranceTypeId), cardExpiry: patient.cardExpiry ?? "",
    });
    setEditing(true);
    setIncludeHealth(false);
    setFormOpen(true);
  };

  const savePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.dateOfBirth) return toast.error("Nhập đủ họ tên và ngày sinh.");
    const requiredHealthValues = [health.weightKg, health.heightCm, health.heartRate];
    if (includeHealth && requiredHealthValues.some((value) => !value.trim())) return toast.error("Điền đầy đủ các chỉ số sức khỏe hoặc bỏ chọn mục này.");
    if (includeHealth && (!!health.systolicBloodPressure !== !!health.diastolicBloodPressure))
      return toast.error("Nhập cả huyết áp tâm thu và tâm trương, hoặc để trống cả hai.");
    setBusy(true);
    const body = {
      ...form, fullName: form.fullName.trim(), insuranceTypeId: Number(form.insuranceTypeId) || 0,
      cardExpiry: form.cardExpiry || null,
      health: includeHealth ? {
        bloodType: health.bloodType, rh: health.rh, weightKg: Number(health.weightKg),
        heightCm: Number(health.heightCm), heartRate: Number(health.heartRate),
        systolicBloodPressure: health.systolicBloodPressure ? Number(health.systolicBloodPressure) : null,
        diastolicBloodPressure: health.diastolicBloodPressure ? Number(health.diastolicBloodPressure) : null,
      } : null,
    };
    try {
      if (editing && patient) {
        await api(`/api/reception/patients/${patient.id}`, { method: "PUT", body });
        await openPatient(patient.id);
        toast.success("Đã cập nhật hồ sơ bệnh nhân.");
      } else {
        const created = await api<{ id: number; cardCode: string; pendingInsuranceRequested?: boolean }>("/api/reception/patients", { body });
        await loadPatients();
        await openPatient(created.id);
        setQrOpen(true);
        toast.success(
          created.pendingInsuranceRequested
            ? `Đã tạo hồ sơ ${created.cardCode} (Mặc định chưa có BHYT) và gửi yêu cầu BHYT sang Thu ngân chờ duyệt.`
            : `Đã tạo hồ sơ ${created.cardCode} (Mặc định: Không có bảo hiểm).`
        );
      }
      setFormOpen(false);
    } catch (e) {
      toast.error(errMsg(e));
      if (!editing) void loadPatients();
    } finally { setBusy(false); }
  };

  const issueTicket = async () => {
    if (!patient || !doctorId) return toast.error("Chọn bệnh nhân và bác sĩ trước khi cấp số.");
    setBusy(true);
    try {
      const ticket = await api<{ number: number; doctorName: string; room: string }>("/api/reception/tickets", {
        body: { patientId: patient.id, doctorId: Number(doctorId) },
      });
      toast.success(`Đã cấp số ${ticket.number} · ${ticket.doctorName} · Phòng ${ticket.room}.`);
      await openPatient(patient.id);
    } catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  };

  const checkInAppointment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!appointmentCode.trim()) return;
    setBusy(true);
    try {
      const result = await api<{ ticket: { number: number; doctorName: string; room: string } }>(
        `/api/reception/appointments/${encodeURIComponent(appointmentCode.trim())}/check-in`,
        { body: {} },
      );
      toast.success(`Check-in thành công · số ${result.ticket.number} · ${result.ticket.doctorName} · Phòng ${result.ticket.room}.`);
      setAppointmentCode("");
      if (patient) await openPatient(patient.id);
    } catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-teal-800">NGHIỆP VỤ TIẾP ĐÓN</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Tiếp nhận bệnh nhân & Điều phối gọi số</h1>
          <p className="mt-1 text-sm text-muted-foreground">Tạo hồ sơ, quét mã QR, tra cứu lịch sử, cấp số khám và theo dõi số đang gọi tại các phòng khám.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => setScanQrOpen(true)}>
            <Camera /> Quét mã QR bệnh nhân
          </Button>
          <Button asChild variant="outline">
            <Link to="/kiosk"><ScanLine /> Mở Kiosk quét thẻ</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/display"><MonitorPlay /> Màn hình gọi số</Link>
          </Button>
          <Button onClick={newPatient}><FilePlus2 /> Thêm bệnh nhân</Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2"><MonitorPlay className="size-5 text-teal-700" />Tình hình gọi số & Lịch trực các phòng khám hiện tại</CardTitle>
            <CardDescription>Cập nhật tự động theo thời gian thực khi bác sĩ gọi số. Nhấn vào phòng khám để chọn nhanh bác sĩ khi cấp số.</CardDescription>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/display"><MonitorPlay className="size-4" /> Mở toàn màn hình gọi số</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {board.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">Hiện không có phòng khám nào trong ca trực.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {board.map((item) => {
                const isSelected = Number(specialtyId) === item.specialtyId && Number(doctorId) === item.doctorId;
                return (
                  <button
                    key={`${item.doctorId}-${item.shiftId}`}
                    type="button"
                    onClick={() => {
                      setSpecialtyId(String(item.specialtyId));
                      setDoctorId(String(item.doctorId));
                    }}
                    className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 text-left transition hover:border-teal-400 hover:bg-teal-50/40 ${
                      isSelected ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600" : "border-slate-200 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <Badge variant="secondary" className="text-xs">Phòng {item.room}</Badge>
                        <span className="text-[11px] font-medium text-teal-800">{item.specialtyName}</span>
                      </div>
                      <div className="mt-1.5 font-semibold text-slate-900">{item.doctorName}</div>
                      <div className="text-xs text-muted-foreground">Ca {item.shiftName}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2 text-center">
                      <div>
                        <div className="text-[11px] text-muted-foreground">Đang gọi</div>
                        <div className="text-xl font-black text-teal-800">{item.currentNumber ?? "—"}</div>
                      </div>
                      <div>
                        <div className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                          <Users className="size-3" /> Đang chờ
                        </div>
                        <div className="text-xl font-bold text-slate-900">{item.waitingCount}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Còn {item.remainingCapacity}/{item.maxCapacity} chỗ</span>
                      <span className="font-semibold text-teal-800">Chọn phòng →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarCheck2 className="size-5 text-teal-700" />Check-in lịch hẹn trực tuyến</CardTitle><CardDescription>Nhập mã xác nhận khi bệnh nhân đến trong ca khám đã đặt. Số được cấp sau các lượt trực tiếp đã vào hàng chờ.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={checkInAppointment} className="flex max-w-xl flex-col gap-2 sm:flex-row">
            <Input required maxLength={20} value={appointmentCode} onChange={(e) => setAppointmentCode(e.target.value.toUpperCase())} placeholder="Mã xác nhận, ví dụ AP..." />
            <Button type="submit" disabled={busy || !appointmentCode.trim()}><Ticket /> Check-in</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader><CardTitle>Tra cứu hồ sơ</CardTitle><CardDescription>Tìm thông tin trong hệ thống nhân viên; xác minh giấy tờ trực tiếp trước khi cấp lại mã hoặc thẻ QR.</CardDescription></CardHeader>
          <CardContent>
            <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void loadPatients(); }}>
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tên, mã thẻ (BH0001 / EHC:BH0001), SĐT..." />
              <Button type="submit" size="icon" aria-label="Tìm bệnh nhân" title="Tìm kiếm"><Search /></Button>
              <Button type="button" variant="outline" size="icon" aria-label="Quét mã QR" title="Quét mã QR bệnh nhân" onClick={() => setScanQrOpen(true)}><Camera /></Button>
            </form>
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground"><span>{patients.length} hồ sơ</span>{loadingPatients && <LoaderCircle className="size-4 animate-spin" />}</div>
            <div className="flex max-h-[34rem] flex-col gap-2 overflow-y-auto pr-1">
              {patients.map((item) => (
                <button key={item.id} type="button" onClick={() => void openPatient(item.id)} className={`rounded-xl border p-3 text-left transition hover:border-teal-300 hover:bg-teal-50/50 ${patient?.id === item.id ? "border-teal-500 bg-teal-50" : "border-slate-200"}`}>
                  <span className="flex items-start justify-between gap-2"><span className="font-semibold">{item.fullName}</span><span className="text-xs font-medium text-teal-800">{item.cardCode}</span></span>
                  <span className="mt-1 block text-xs text-muted-foreground">{fmtDate(item.dateOfBirth)} · {item.phone || "Chưa có SĐT"} · {item.insurance}</span>
                </button>
              ))}
              {!loadingPatients && patients.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Không tìm thấy hồ sơ phù hợp.</p>}
            </div>
          </CardContent>
        </Card>

        {!patient ? (
          <Card className="flex min-h-72 items-center justify-center">
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
              <span className="flex size-14 items-center justify-center rounded-full bg-teal-50 text-teal-800"><UserRound className="size-7" /></span>
              <p>Chọn hồ sơ bệnh nhân để xem thông tin và đăng ký khám.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader className="flex-row items-start justify-between">
                <div><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-teal-700" />{patient.fullName}</CardTitle><CardDescription className="mt-2">{patient.cardCode} · {patient.gender === "Male" ? "Nam" : "Nữ"} · Sinh {fmtDate(patient.dateOfBirth)} · {patient.insurance}</CardDescription></div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setQrOpen(true)}><QrCode /> Thẻ QR</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void resetPatientPin()} title="Cấp lại PIN mặc định 000000 sau khi xác minh giấy tờ trực tiếp"><KeyRound /> Đặt lại PIN (000000)</Button>
                  <Button size="sm" variant="outline" onClick={editPatient}><Pencil /> Sửa hồ sơ</Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                <div><span className="text-muted-foreground">Điện thoại:</span> {patient.phone || "—"}</div><div><span className="text-muted-foreground">Người thân:</span> {patient.familyPhone || "—"}</div>
                <div><span className="text-muted-foreground">Địa chỉ:</span> {patient.address || "—"}</div><div><span className="text-muted-foreground">Hạn thẻ BHYT:</span> {patient.cardExpiry ? fmtDate(patient.cardExpiry) : "Không áp dụng / Không giới hạn"}</div>
                <div className="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-teal-950">Đăng ký / Gia hạn Bảo hiểm hộ bệnh nhân (Hiệu lực 1 tháng)</span>
                    {patient.pendingInsurance ? (
                      <Badge variant="warning">Đang chờ Thu ngân duyệt: {patient.pendingInsurance}</Badge>
                    ) : (
                      <span className="text-slate-600">Hiện tại: <b>{patient.insurance}</b></span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      aria-label="Chọn gói bảo hiểm đăng ký hộ"
                      className="h-9 flex-1 bg-white text-xs"
                      value={reqInsId}
                      onChange={(e) => setReqInsId(e.target.value)}
                    >
                      {insuranceOptions.filter((o) => o.monthlyFee > 0).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} · {o.monthlyFee.toLocaleString("vi-VN")}đ/tháng · Giảm {Math.round(o.coverageRate * 100)}% (trần {o.coverageCap.toLocaleString("vi-VN")}đ)
                        </option>
                      ))}
                    </Select>
                    <Button type="button" size="sm" disabled={busy || !reqInsId} onClick={() => void requestInsuranceApproval()}>
                      Gửi Thu ngân duyệt
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Sau khi Lễ tân gửi yêu cầu, Thu ngân bấm <b>Duyệt</b> trên màn hình Thu ngân để kích hoạt gói bảo hiểm 1 tháng. (Nếu nhầm lẫn dữ liệu, Admin có thể sửa trực tiếp ở trang Quản trị).
                  </p>
                </div>
                {patient.health[0] && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 p-2 text-teal-950 sm:col-span-2">
                  <span>Sức khỏe gần nhất ({fmtDate(patient.health[0].updatedOn)}): nhóm máu {patient.health[0].bloodType}{patient.health[0].rh === "Positive" ? "+" : "−"} · {patient.health[0].weightKg} kg · {patient.health[0].heightCm} cm · nhịp tim {patient.health[0].heartRate} bpm{patient.health[0].systolicBloodPressure != null && <> · huyết áp {patient.health[0].systolicBloodPressure}/{patient.health[0].diastolicBloodPressure} mmHg</>}</span>
                  <Button size="sm" variant="outline" onClick={() => { setHealth(blankHealth()); setHealthOpen(true); }}><HeartPulse /> Cập nhật sức khỏe</Button>
                </div>}
                {!patient.health[0] && <Button className="sm:col-span-2" size="sm" variant="outline" onClick={() => { setHealth(blankHealth()); setHealthOpen(true); }}><HeartPulse /> Ghi nhận chỉ số sức khỏe</Button>}
                {patient.activeTicket && <div className="rounded-lg bg-amber-50 p-2 text-amber-900 sm:col-span-2">Đang có số <b>{patient.activeTicket.number}</b> · {patient.activeTicket.doctor} · Phòng {patient.activeTicket.room} ({patient.activeTicket.status === "InProgress" ? "Đang khám" : "Đang chờ"})</div>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><ClipboardPlus className="size-5 text-teal-700" />Đăng ký lượt khám</CardTitle><CardDescription>Chỉ hiển thị bác sĩ có lịch trực ở thời điểm hiện tại.</CardDescription></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-[1fr_1.2fr_auto] sm:items-end">
                <div className="flex flex-col gap-1.5"><Label>Chuyên khoa</Label><Select value={specialtyId} onChange={(e) => setSpecialtyId(e.target.value)}><option value="">Chọn chuyên khoa</option>{specialties.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></div>
                <div className="flex flex-col gap-1.5"><Label>Bác sĩ đang trực</Label><Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} disabled={!specialtyId || doctors.length === 0}><option value="">Chọn bác sĩ</option>{doctors.map((item) => <option key={`${item.doctorId}-${item.shiftId}`} value={item.doctorId} disabled={item.remainingCapacity <= 0}>{item.doctorName} · P.{item.room} · chờ {item.waitingCount} · còn {item.remainingCapacity}/{item.maxCapacity}</option>)}</Select></div>
                <Button onClick={() => void issueTicket()} disabled={busy || !patient || !doctorId || (selectedDoctor?.remainingCapacity ?? 0) <= 0 || !!patient.activeTicket || (!!patient.cardExpiry && patient.cardExpiry < today)}><Ticket /> Cấp số</Button>
                {!!patient.cardExpiry && patient.cardExpiry < today && <p className="text-xs text-destructive sm:col-span-3">Thẻ bảo hiểm đã hết hạn. Hãy cập nhật hạn thẻ trước khi cấp số.</p>}
                {selectedDoctor && <p className="text-xs text-muted-foreground sm:col-span-3">Ca {selectedDoctor.shiftName} · {selectedDoctor.waitingCount} người đang chờ · sức chứa còn {selectedDoctor.remainingCapacity}/{selectedDoctor.maxCapacity} · số gần nhất {selectedDoctor.lastIssuedNumber}</p>}
                {specialtyId && doctors.length === 0 && <p className="text-xs text-amber-700 sm:col-span-3">Hiện không có bác sĩ thuộc chuyên khoa này đang trực.</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><History className="size-5 text-teal-700" />Lịch sử khám</CardTitle><CardDescription>{patient.visits.length} phiếu khám gần đây</CardDescription></CardHeader>
              <CardContent className="flex flex-col gap-3">
                {patient.visits.map((visit) => <div key={visit.id} className="rounded-xl border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2"><b>{visit.code} · {visit.specialty} · {visit.doctor}</b><span className="text-xs text-muted-foreground">{fmtDateTime(visit.visitDate)}</span></div>
                  <p className="mt-1"><span className="text-muted-foreground">Chẩn đoán:</span> {visit.diagnosis}</p>
                  {visit.items.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{visit.items.map((item, index) => <li key={`${visit.id}-${index}`}>{item.medicine} — Sáng {item.morning}, trưa {item.noon}, chiều {item.afternoon}, tối {item.evening}; {item.mealTiming === "BeforeMeal" ? "trước ăn" : "sau ăn"}, SL {item.quantity} {item.unit}</li>)}</ul>}
                </div>)}
                {patient.visits.length === 0 && <p className="py-4 text-sm text-muted-foreground">Bệnh nhân chưa có lịch sử khám.</p>}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent title={`${editing ? "Cập nhật" : "Tạo"} hồ sơ bệnh nhân`} description="Thông tin bệnh nhân và bảo hiểm được lưu vào hồ sơ." className="sm:max-w-3xl">
          <form onSubmit={savePatient} className="grid max-h-[75vh] gap-3 overflow-y-auto px-1 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2"><Label>Họ và tên *</Label><Input autoFocus value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div className="flex flex-col gap-1.5"><Label>Ngày sinh *</Label><Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
            <div className="flex flex-col gap-1.5"><Label>Giới tính</Label><Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option value="Female">Nữ</option><option value="Male">Nam</option></Select></div>
            {!editing && (
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Đăng ký bảo hiểm ban đầu (Mặc định: Không có bảo hiểm)</Label>
                <Select value={form.insuranceTypeId} onChange={(e) => setForm({ ...form, insuranceTypeId: e.target.value })}>
                  {insuranceOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.monthlyFee === 0
                        ? `${item.name} (Mặc định – bệnh nhân tự đăng ký sau)`
                        : `${item.name} (${item.monthlyFee.toLocaleString("vi-VN")}đ/tháng – Gửi yêu cầu sang Thu ngân duyệt)`}
                    </option>
                  ))}
                </Select>
                <span className="text-[11px] text-muted-foreground">
                  Bệnh nhân mới mặc định là <b>Không có bảo hiểm</b>. Nếu chọn gói có phí tại đây, hệ thống sẽ tự gửi yêu cầu sang Thu ngân duyệt kích hoạt 1 tháng.
                </span>
              </div>
            )}
            <div className="flex flex-col gap-1.5"><Label>Số điện thoại</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="flex flex-col gap-1.5"><Label>Điện thoại người thân</Label><Input value={form.familyPhone} onChange={(e) => setForm({ ...form, familyPhone: e.target.value })} /></div>
            <div className="flex flex-col gap-1.5 sm:col-span-2"><Label>Địa chỉ</Label><Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            {!editing && <div className="flex items-center gap-2 sm:col-span-2"><input id="include-health" type="checkbox" checked={includeHealth} onChange={(e) => setIncludeHealth(e.target.checked)} /><Label htmlFor="include-health">Ghi nhận thông tin sức khỏe ban đầu</Label></div>}
            {!editing && includeHealth && <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-2 sm:grid-cols-7">
              <div className="flex flex-col gap-1"><Label className="text-xs">Nhóm máu</Label><Select value={health.bloodType} onChange={(e) => setHealth({ ...health, bloodType: e.target.value })}>{["O", "A", "B", "AB"].map((item) => <option key={item}>{item}</option>)}</Select></div>
              <div className="flex flex-col gap-1"><Label className="text-xs">Rh</Label><Select value={health.rh} onChange={(e) => setHealth({ ...health, rh: e.target.value })}><option value="Positive">Rh+</option><option value="Negative">Rh−</option></Select></div>
              <div className="flex flex-col gap-1"><Label className="text-xs">Cân nặng (kg)</Label><Input type="number" step="0.1" min="1" value={health.weightKg} onChange={(e) => setHealth({ ...health, weightKg: e.target.value })} /></div>
              <div className="flex flex-col gap-1"><Label className="text-xs">Chiều cao (cm)</Label><Input type="number" step="0.1" min="1" value={health.heightCm} onChange={(e) => setHealth({ ...health, heightCm: e.target.value })} /></div>
              <div className="flex flex-col gap-1"><Label className="text-xs">Nhịp tim</Label><Input type="number" min="20" value={health.heartRate} onChange={(e) => setHealth({ ...health, heartRate: e.target.value })} /></div>
              <div className="flex flex-col gap-1"><Label className="text-xs">Huyết áp tâm thu</Label><Input type="number" min="50" max="300" value={health.systolicBloodPressure} onChange={(e) => setHealth({ ...health, systolicBloodPressure: e.target.value })} /></div>
              <div className="flex flex-col gap-1"><Label className="text-xs">Tâm trương</Label><Input type="number" min="30" max="200" value={health.diastolicBloodPressure} onChange={(e) => setHealth({ ...health, diastolicBloodPressure: e.target.value })} /></div>
            </div>}
            <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}><X /> Hủy</Button>
              <Button disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{editing ? "Lưu thay đổi" : "Tạo hồ sơ"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={healthOpen} onOpenChange={setHealthOpen}>
        <DialogContent title={`Ghi nhận sức khỏe – ${patient?.fullName ?? ""}`} description="Bản ghi mới được thêm vào lịch sử; không ghi đè các chỉ số cũ." className="sm:max-w-3xl">
          <form onSubmit={saveHealthRecord} className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1"><Label>Nhóm máu</Label><Select value={health.bloodType} onChange={(e) => setHealth({ ...health, bloodType: e.target.value })}>{["O", "A", "B", "AB"].map((item) => <option key={item}>{item}</option>)}</Select></div>
            <div className="flex flex-col gap-1"><Label>Rh</Label><Select value={health.rh} onChange={(e) => setHealth({ ...health, rh: e.target.value })}><option value="Positive">Rh+</option><option value="Negative">Rh−</option></Select></div>
            <div className="flex flex-col gap-1"><Label>Cân nặng (kg)</Label><Input type="number" min="1" max="500" step="0.1" value={health.weightKg} onChange={(e) => setHealth({ ...health, weightKg: e.target.value })} /></div>
            <div className="flex flex-col gap-1"><Label>Chiều cao (cm)</Label><Input type="number" min="1" max="300" step="0.1" value={health.heightCm} onChange={(e) => setHealth({ ...health, heightCm: e.target.value })} /></div>
            <div className="flex flex-col gap-1"><Label>Nhịp tim (bpm)</Label><Input type="number" min="20" max="250" value={health.heartRate} onChange={(e) => setHealth({ ...health, heartRate: e.target.value })} /></div>
            <div className="flex flex-col gap-1"><Label>Huyết áp tâm thu (mmHg, tùy chọn)</Label><Input type="number" min="50" max="300" value={health.systolicBloodPressure} onChange={(e) => setHealth({ ...health, systolicBloodPressure: e.target.value })} /></div>
            <div className="flex flex-col gap-1"><Label>Huyết áp tâm trương (mmHg, tùy chọn)</Label><Input type="number" min="30" max="200" value={health.diastolicBloodPressure} onChange={(e) => setHealth({ ...health, diastolicBloodPressure: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setHealthOpen(false)}>Hủy</Button>
              <Button disabled={busy}>{busy && <LoaderCircle className="animate-spin" />} Lưu chỉ số</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent title="Thẻ QR bệnh nhân" description="Mã QR chỉ chứa mã định danh (EHC:BHxxxx), không chứa tên, số điện thoại hay dữ liệu sức khỏe.">
          {patient && (
            <div className="flex flex-col gap-3">
              <PatientQrCard cardCode={patient.cardCode} fullName={patient.fullName} qrPayload={`EHC:${patient.cardCode}`} />
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-600">
                Mã PIN mặc định cổng bệnh nhân: <b className="font-mono text-teal-900">000000</b>. Nếu bệnh nhân quên PIN, nhấn <b>Đặt lại PIN (000000)</b> trên hồ sơ sau khi xác minh giấy tờ trực tiếp.
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={scanQrOpen} onOpenChange={setScanQrOpen}>
        <DialogContent title="Quét mã QR bệnh nhân tại quầy Tiếp tân" description="Đưa thẻ QR bệnh nhân vào camera hoặc chọn ảnh QR (.png) để mở nhanh hồ sơ.">
          {scanQrOpen && <QrCameraScanner onDetected={(value) => void handleQrScanned(value)} onClose={() => setScanQrOpen(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
