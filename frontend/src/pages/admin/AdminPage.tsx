import { useCallback, useEffect, useState, type ReactNode } from "react";
import { HeartPulse, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg } from "@/lib/api";
import { cn, fmtDate, money } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Values = Record<string, string>;
interface Opt { value: string | number; label: string }
interface Field {
  name: string;
  label: string;
  type?: "text" | "number" | "time" | "date" | "select" | "password";
  options?: Opt[];
  required?: boolean;
  createOnly?: boolean;
  editOnly?: boolean;
  step?: string;
  min?: number;
  max?: number;
  defaultValue?: string;
}
interface Column { header: string; render: (r: Row) => ReactNode; className?: string }
interface ManagerProps {
  title: string;
  endpoint: string;
  listQuery?: string;
  columns: Column[];
  fields: Field[];
  toForm?: (r: Row) => Values;
  toPayload: (v: Values) => unknown;
  allowEdit?: boolean;
  searchable?: boolean;
  extraActions?: (r: Row) => ReactNode;
}

function ResourceManager(p: ManagerProps) {
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ row: Row | null; values: Values } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = [p.listQuery, p.searchable && q ? `q=${encodeURIComponent(q)}` : ""].filter(Boolean).join("&");
      setRows(await api<Row[]>(`/api/admin/${p.endpoint}${qs ? "?" + qs : ""}`));
    } catch (e) {
      toast.error(errMsg(e));
    }
  }, [p.endpoint, p.listQuery, p.searchable, q]);
  useEffect(() => {
    void load();
  }, [load]);

  const blank = (): Values => Object.fromEntries(p.fields.map((f) => [
    f.name,
    p.endpoint === "users" && f.name === "password" ? "12345678" : f.defaultValue ?? (f.options?.[0] ? String(f.options[0].value) : ""),
  ]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    for (const f of p.fields) {
      if (editing.row && f.createOnly) continue;
      if (!editing.row && f.editOnly) continue;
      if (f.required !== false && f.type !== "select" && !editing.values[f.name]?.trim() && f.required) {
        return toast.error(`Vui lòng nhập: ${f.label}`);
      }
    }
    setBusy(true);
    try {
      if (editing.row) await api(`/api/admin/${p.endpoint}/${editing.row.id}`, { method: "PUT", body: p.toPayload(editing.values) });
      else {
        const result = await api<{ cardCode?: string }>(`/api/admin/${p.endpoint}`, { method: "POST", body: p.toPayload(editing.values) });
        toast.success(result?.cardCode ? `Đã thêm bệnh nhân với mã ${result.cardCode}.` : "Đã lưu.");
      }
      if (editing.row) toast.success("Đã lưu.");
      setEditing(null);
      void load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: Row) => {
    const prompt = p.endpoint === "patients"
      ? "Xóa hồ sơ bệnh nhân này? Hồ sơ đã có lượt đăng ký hoặc lịch sử khám sẽ được giữ lại."
      : "Xóa mục này?";
    if (!confirm(prompt)) return;
    try {
      await api(`/api/admin/${p.endpoint}/${r.id}`, { method: "DELETE" });
      toast.success("Đã xóa.");
      void load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const visibleFields = p.fields.filter((f) => !(editing?.row && f.createOnly) && !(!editing?.row && f.editOnly));

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{p.title}</h2>
          <div className="flex gap-2">
            {p.searchable && <Input placeholder="Tìm theo tên / mã thẻ..." className="w-64" value={q} onChange={(e) => setQ(e.target.value)} />}
            <Button onClick={() => setEditing({ row: null, values: blank() })}><Plus /> Thêm mới</Button>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              {p.columns.map((c) => <TableHead key={c.header} className={c.className}>{c.header}</TableHead>)}
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={p.columns.length + 1} className="py-8 text-center text-muted-foreground">Chưa có dữ liệu</TableCell></TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.id}>
                {p.columns.map((c) => <TableCell key={c.header} className={c.className}>{c.render(r)}</TableCell>)}
                <TableCell className="text-right whitespace-nowrap">
                  {p.extraActions?.(r)}
                  {p.allowEdit !== false && (
                    <Button size="icon" variant="ghost" title="Sửa" onClick={() => setEditing({ row: r, values: p.toForm ? p.toForm(r) : Object.fromEntries(p.fields.map((f) => [f.name, String(r[f.name] ?? "")])) })}>
                      <Pencil />
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" title="Xóa" onClick={() => void remove(r)}><Trash2 className="text-destructive" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={`${editing?.row ? "Sửa" : "Thêm"} – ${p.title}`}>
          {editing && (
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              {visibleFields.map((f) => (
                <div key={f.name} className={cn("flex flex-col gap-1.5", (f.name === "address" || f.name === "fullName") && "sm:col-span-2")}>
                  <Label htmlFor={`f-${f.name}`}>{f.label}{f.required && " *"}</Label>
                  {f.type === "select" ? (
                    <Select id={`f-${f.name}`} value={editing.values[f.name] ?? ""} onChange={(e) => setEditing({ ...editing, values: { ...editing.values, [f.name]: e.target.value } })}>
                      {f.required === false && <option value="">— Không —</option>}
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </Select>
                  ) : (
                    <Input id={`f-${f.name}`} type={f.type ?? "text"} step={f.step} min={f.min} max={f.max} value={editing.values[f.name] ?? ""} onChange={(e) => setEditing({ ...editing, values: { ...editing.values, [f.name]: e.target.value } })} />
                  )}
                </div>
              ))}
              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Hủy</Button>
                <Button disabled={busy}>Lưu</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const num = (s: string) => Number(s) || 0;
const hhmm = (s: string) => (s.length === 5 ? s + ":00" : s);
const cut = (s: string) => String(s ?? "").slice(0, 5);
const genderVi = (g: string) => (g === "Male" ? "Nam" : "Nữ");
const roleVi: Record<string, string> = { Admin: "Quản trị", Doctor: "Bác sĩ", Cashier: "Quầy thuốc/Thu ngân", Reception: "Tiếp tân" };

type TabKey = "patients" | "specialties" | "doctors" | "shifts" | "schedules" | "insurance" | "medicines" | "users";
const TABS: { key: TabKey; label: string }[] = [
  { key: "patients", label: "Bệnh nhân" },
  { key: "specialties", label: "Chuyên khoa" },
  { key: "doctors", label: "Bác sĩ" },
  { key: "shifts", label: "Ca trực" },
  { key: "schedules", label: "Lịch trực" },
  { key: "insurance", label: "Loại bảo hiểm" },
  { key: "medicines", label: "Thuốc" },
  { key: "users", label: "Tài khoản" },
];

export default function AdminPage() {
  const [tab, setTab] = useState<TabKey>("patients");
  const [lk, setLk] = useState<{ specialties: Row[]; doctors: Row[]; shifts: Row[]; insurance: Row[] }>({ specialties: [], doctors: [], shifts: [], insurance: [] });

  useEffect(() => {
    // Nạp lại danh mục tham chiếu mỗi khi đổi tab
    Promise.all([
      api<Row[]>("/api/admin/specialties"),
      api<Row[]>("/api/admin/doctors"),
      api<Row[]>("/api/admin/shifts"),
      api<Row[]>("/api/admin/insurance-types"),
    ]).then(([specialties, doctors, shifts, insurance]) => setLk({ specialties, doctors, shifts, insurance }))
      .catch((e) => toast.error(errMsg(e)));
  }, [tab]);

  const spOpts = lk.specialties.map((s) => ({ value: s.id, label: s.name }));
  const docOpts = lk.doctors.map((d) => ({ value: d.id, label: `${d.fullName} (${d.specialty})` }));
  const shiftOpts = lk.shifts.map((s) => ({ value: s.id, label: `${s.name} ${cut(s.startTime)}–${cut(s.endTime)}` }));
  const insOpts = lk.insurance.map((i) => ({ value: i.id, label: i.name }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Button key={t.key} variant={tab === t.key ? "default" : "outline"} size="sm" onClick={() => setTab(t.key)}>{t.label}</Button>
        ))}
      </div>

      {tab === "specialties" && (
        <ResourceManager key="sp" title="Chuyên khoa" endpoint="specialties"
          columns={[
            { header: "Tên", render: (r) => r.name },
            { header: "Tiền khám", render: (r) => money(r.consultationFee) },
            { header: "Sức chứa/bác sĩ/ca", render: (r) => r.maxPatientsPerDoctorPerShift },
            { header: "Tối đa online", render: (r) => `${r.onlineCapacityPercent}%` },
          ]}
          fields={[
            { name: "name", label: "Tên chuyên khoa", required: true },
            { name: "consultationFee", label: "Tiền khám (đ)", type: "number", required: true, min: 0 },
            { name: "maxPatientsPerDoctorPerShift", label: "Sức chứa mỗi bác sĩ/ca", type: "number", required: true, min: 1, max: 500, defaultValue: "20" },
            { name: "onlineCapacityPercent", label: "Quota tối đa đặt online (%)", type: "number", required: true, min: 0, max: 100, defaultValue: "40" },
          ]}
          toPayload={(v) => ({
            name: v.name,
            consultationFee: num(v.consultationFee),
            maxPatientsPerDoctorPerShift: num(v.maxPatientsPerDoctorPerShift),
            onlineCapacityPercent: num(v.onlineCapacityPercent),
          })} />
      )}

      {tab === "doctors" && (
        <ResourceManager key={`dr${spOpts.length}`} title="Bác sĩ" endpoint="doctors"
          columns={[{ header: "Họ tên", render: (r) => r.fullName }, { header: "Chuyên khoa", render: (r) => r.specialty }, { header: "Phòng", render: (r) => r.room }]}
          fields={[{ name: "fullName", label: "Họ tên", required: true }, { name: "specialtyId", label: "Chuyên khoa", type: "select", options: spOpts, required: true }, { name: "room", label: "Phòng khám" }]}
          toPayload={(v) => ({ fullName: v.fullName, specialtyId: num(v.specialtyId), room: v.room })} />
      )}

      {tab === "shifts" && (
        <ResourceManager key="sh" title="Ca trực (số ca và giờ cấu hình được)" endpoint="shifts"
          columns={[{ header: "Tên ca", render: (r) => r.name }, { header: "Bắt đầu", render: (r) => cut(r.startTime) }, { header: "Kết thúc", render: (r) => cut(r.endTime) }]}
          fields={[{ name: "name", label: "Tên ca", required: true }, { name: "startTime", label: "Giờ bắt đầu", type: "time", required: true }, { name: "endTime", label: "Giờ kết thúc (nhỏ hơn bắt đầu = qua đêm)", type: "time", required: true }]}
          toForm={(r) => ({ name: r.name, startTime: cut(r.startTime), endTime: cut(r.endTime) })}
          toPayload={(v) => ({ name: v.name, startTime: hhmm(v.startTime), endTime: hhmm(v.endTime) })} />
      )}

      {tab === "schedules" && (
        <ResourceManager key={`sc${docOpts.length}${shiftOpts.length}`} title="Lịch trực (14 ngày tới)" endpoint="schedules" allowEdit={false}
          columns={[{ header: "Ngày", render: (r) => fmtDate(r.date) }, { header: "Ca", render: (r) => r.shift }, { header: "Bác sĩ", render: (r) => r.doctor }]}
          fields={[{ name: "doctorId", label: "Bác sĩ", type: "select", options: docOpts, required: true }, { name: "shiftId", label: "Ca trực", type: "select", options: shiftOpts, required: true }, { name: "date", label: "Ngày trực", type: "date", required: true }]}
          toPayload={(v) => ({ doctorId: num(v.doctorId), shiftId: num(v.shiftId), date: v.date })} />
      )}

      {tab === "insurance" && (
        <ResourceManager key="in" title="Loại bảo hiểm" endpoint="insurance-types"
          columns={[{ header: "Tên", render: (r) => r.name }, { header: "Phí hàng tháng", render: (r) => money(r.monthlyFee) }, { header: "Tỷ lệ chi trả", render: (r) => `${Math.round(r.coverageRate * 100)}%` }, { header: "Trần mỗi lần khám", render: (r) => money(r.coverageCap) }]}
          fields={[{ name: "name", label: "Tên loại", required: true }, { name: "monthlyFee", label: "Phí hàng tháng (đ)", type: "number", required: true }, { name: "coveragePercent", label: "Tỷ lệ chi trả (%)", type: "number", required: true }, { name: "coverageCap", label: "Trần chi trả (đ)", type: "number", required: true }]}
          toForm={(r) => ({ name: r.name, monthlyFee: String(r.monthlyFee), coveragePercent: String(Math.round(r.coverageRate * 100)), coverageCap: String(r.coverageCap) })}
          toPayload={(v) => ({ name: v.name, monthlyFee: num(v.monthlyFee), coverageRate: num(v.coveragePercent) / 100, coverageCap: num(v.coverageCap) })} />
      )}

      {tab === "medicines" && (
        <ResourceManager key="me" title="Danh mục và tồn kho thuốc" endpoint="medicines"
          columns={[
            { header: "Tên thuốc", render: (r) => r.name },
            { header: "Đơn vị", render: (r) => r.unit },
            { header: "Đơn giá", render: (r) => money(r.unitPrice) },
            { header: "Tồn kho", render: (r) => (
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", (r.stockQuantity ?? 0) <= 5 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-800")}>
                {r.stockQuantity ?? 0} {r.unit}
              </span>
            ) },
          ]}
          fields={[
            { name: "name", label: "Tên thuốc", required: true },
            { name: "unit", label: "Đơn vị (viên, chai...)" },
            { name: "unitPrice", label: "Đơn giá (đ)", type: "number", required: true },
            { name: "stockQuantity", label: "Số lượng tồn kho", type: "number", required: true, min: 0, defaultValue: "100" },
          ]}
          toPayload={(v) => ({ name: v.name, unit: v.unit, unitPrice: num(v.unitPrice), stockQuantity: num(v.stockQuantity) })} />
      )}

      {tab === "users" && (
        <ResourceManager key={`us${docOpts.length}`} title="Tài khoản nhân viên" endpoint="users" allowEdit={false}
          columns={[{ header: "Tên đăng nhập", render: (r) => r.username }, { header: "Họ tên", render: (r) => r.fullName }, { header: "Vai trò", render: (r) => roleVi[r.role] }]}
          fields={[
            { name: "username", label: "Mã nhân viên (ví dụ: NV013)", required: true },
            { name: "password", label: "Mật khẩu (≥ 6 ký tự)", type: "password", required: true },
            { name: "fullName", label: "Họ tên", required: true },
            { name: "role", label: "Vai trò", type: "select", required: true, options: [{ value: "Doctor", label: "Bác sĩ" }, { value: "Reception", label: "Tiếp tân" }, { value: "Cashier", label: "Quầy thuốc/Thu ngân" }, { value: "Admin", label: "Quản trị" }] },
            { name: "doctorId", label: "Gắn với bác sĩ (nếu vai trò bác sĩ)", type: "select", options: docOpts, required: false },
          ]}
          toPayload={(v) => ({ username: v.username, password: v.password, fullName: v.fullName, role: v.role, doctorId: v.doctorId ? num(v.doctorId) : null })} />
      )}

      {tab === "patients" && <PatientsTab key={`pa${insOpts.length}`} insOpts={insOpts} />}
    </div>
  );
}

const BLOOD = ["O", "A", "B", "AB"].map((b) => ({ value: b, label: b }));
const RH = [{ value: "Positive", label: "Rh+" }, { value: "Negative", label: "Rh−" }];
const healthFields: Field[] = [
  { name: "bloodType", label: "Nhóm máu", type: "select", options: BLOOD, required: true },
  { name: "rh", label: "Rh", type: "select", options: RH, required: true },
  { name: "weightKg", label: "Cân nặng (kg)", type: "number", step: "0.1", required: true },
  { name: "heightCm", label: "Chiều cao (cm)", type: "number", step: "0.1", required: true },
  { name: "heartRate", label: "Nhịp tim (bpm)", type: "number", required: true },
  { name: "systolicBloodPressure", label: "Huyết áp tâm thu (mmHg)", type: "number", required: false },
  { name: "diastolicBloodPressure", label: "Huyết áp tâm trương (mmHg)", type: "number", required: false },
];
const healthPayload = (v: Values) => ({
  bloodType: v.bloodType, rh: v.rh, weightKg: num(v.weightKg), heightCm: num(v.heightCm), heartRate: num(v.heartRate),
  systolicBloodPressure: v.systolicBloodPressure ? num(v.systolicBloodPressure) : null,
  diastolicBloodPressure: v.diastolicBloodPressure ? num(v.diastolicBloodPressure) : null,
});

function PatientsTab({ insOpts }: { insOpts: Opt[] }) {
  const [healthFor, setHealthFor] = useState<Row | null>(null);
  return (
    <>
      <ResourceManager title="Bệnh nhân & thẻ bảo hiểm" endpoint="patients" searchable
        columns={[
          { header: "Mã thẻ", render: (r) => <b>{r.cardCode}</b> },
          { header: "Họ tên", render: (r) => r.fullName },
          { header: "Ngày sinh", render: (r) => fmtDate(r.dateOfBirth) },
          { header: "Giới tính", render: (r) => genderVi(r.gender) },
          { header: "SĐT", render: (r) => r.phone },
          { header: "Bảo hiểm", render: (r) => r.insurance },
          { header: "Hạn thẻ", render: (r) => {
            if (!r.cardExpiry) return <span className="text-muted-foreground">Không thời hạn</span>;
            const expired = String(r.cardExpiry) < new Date().toISOString().slice(0, 10);
            return <span className={cn("rounded-full px-2 py-1 text-xs font-medium", expired ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>
              {expired ? "Đã hết hạn" : "Còn hạn"} · {fmtDate(r.cardExpiry)}
            </span>;
          } },
        ]}
        fields={[
          { name: "cardCode", label: "Mã thẻ (tự tạo khi thêm mới)", required: true, editOnly: true },
          { name: "fullName", label: "Họ tên", required: true },
          { name: "dateOfBirth", label: "Ngày sinh", type: "date", required: true },
          { name: "gender", label: "Giới tính", type: "select", required: true, options: [{ value: "Male", label: "Nam" }, { value: "Female", label: "Nữ" }] },
          { name: "address", label: "Địa chỉ" },
          { name: "phone", label: "SĐT bệnh nhân" },
          { name: "familyPhone", label: "SĐT người nhà" },
          { name: "insuranceTypeId", label: "Loại bảo hiểm", type: "select", options: insOpts, required: true },
          { name: "cardExpiry", label: "Hạn thẻ (bỏ trống = không giới hạn)", type: "date" },
          ...healthFields.map((f) => ({ ...f, createOnly: true })),
        ]}
        toForm={(r) => ({ cardCode: r.cardCode, fullName: r.fullName, dateOfBirth: r.dateOfBirth, gender: r.gender, address: r.address ?? "", phone: r.phone ?? "", familyPhone: r.familyPhone ?? "", insuranceTypeId: String(r.insuranceTypeId), cardExpiry: r.cardExpiry ?? "" })}
        toPayload={(v) => ({
          ...(v.cardCode ? { cardCode: v.cardCode } : {}),
          fullName: v.fullName, dateOfBirth: v.dateOfBirth, gender: v.gender, address: v.address,
          phone: v.phone, familyPhone: v.familyPhone, insuranceTypeId: num(v.insuranceTypeId), cardExpiry: v.cardExpiry || null,
          health: v.weightKg ? healthPayload(v) : null,
        })}
        extraActions={(r) => (
          <Button size="icon" variant="ghost" title="Thông tin y tế" onClick={() => setHealthFor(r)}><HeartPulse className="text-primary" /></Button>
        )} />
      {healthFor && <HealthDialog patient={healthFor} onClose={() => setHealthFor(null)} />}
    </>
  );
}

function HealthDialog({ patient, onClose }: { patient: Row; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [v, setV] = useState<Values>({
    bloodType: "O", rh: "Positive", weightKg: "", heightCm: "", heartRate: "",
    systolicBloodPressure: "", diastolicBloodPressure: "",
  });
  const load = useCallback(async () => {
    try { setRows(await api<Row[]>(`/api/admin/patients/${patient.id}/health`)); } catch (e) { toast.error(errMsg(e)); }
  }, [patient.id]);
  useEffect(() => { void load(); }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.weightKg || !v.heightCm || !v.heartRate) return toast.error("Vui lòng nhập đủ các chỉ số.");
    if (!!v.systolicBloodPressure !== !!v.diastolicBloodPressure)
      return toast.error("Nhập cả hai chỉ số huyết áp hoặc để trống cả hai.");
    try {
      await api(`/api/admin/patients/${patient.id}/health`, { body: healthPayload(v) });
      toast.success("Đã thêm bản ghi mới (giữ lại bản cũ).");
      setV({ bloodType: "O", rh: "Positive", weightKg: "", heightCm: "", heartRate: "", systolicBloodPressure: "", diastolicBloodPressure: "" });
      void load();
    } catch (err) { toast.error(errMsg(err)); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Thông tin y tế – ${patient.fullName}`} description="Mỗi lần cập nhật hằng năm thêm một bản ghi mới." className="sm:max-w-2xl">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-3">
          {healthFields.map((f) => (
            <div key={f.name} className="flex flex-col gap-1.5">
              <Label className="text-xs">{f.label}</Label>
              {f.type === "select" ? (
                <Select value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })}>
                  {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              ) : (
                <Input type="number" step={f.step} value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />
              )}
            </div>
          ))}
          <div className="sm:col-span-3 flex justify-end"><Button>Thêm bản ghi mới</Button></div>
        </form>
        <Table>
          <TableHeader><TableRow><TableHead>Ngày</TableHead><TableHead>Nhóm máu</TableHead><TableHead>Cân nặng</TableHead><TableHead>Chiều cao</TableHead><TableHead>Nhịp tim</TableHead><TableHead>Huyết áp</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{fmtDate(r.updatedOn)}</TableCell>
                <TableCell>{r.bloodType}{r.rh === "Positive" ? "+" : "−"}</TableCell>
                <TableCell>{r.weightKg} kg</TableCell>
                <TableCell>{r.heightCm} cm</TableCell>
                <TableCell>{r.heartRate}</TableCell>
                <TableCell>{r.systolicBloodPressure != null ? `${r.systolicBloodPressure}/${r.diastolicBloodPressure} mmHg` : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DialogContent>
    </Dialog>
  );
}
