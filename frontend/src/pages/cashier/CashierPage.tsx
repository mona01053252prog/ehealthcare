import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, PackageCheck, Printer, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import QrCameraScanner from "@/components/QrCameraScanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg } from "@/lib/api";
import { useQueueUpdates } from "@/lib/signalr";
import { fmtDateTime, money } from "@/lib/utils";

interface Visit {
  id: number;
  code: string;
  visitDate: string;
  diagnosis: string;
  advice?: string;
  isPaid: boolean;
  dispensedAt: string | null;
  patient: { fullName: string; cardCode: string; insurance: string; coverageRate: number; coverageCap: number; cardExpiry?: string | null; insuranceExpired?: boolean };
  doctor: string;
  specialty: string;
  items: {
    medicine: string;
    unit: string;
    unitPrice: number;
    stockQuantity?: number;
    morning: number;
    noon: number;
    afternoon: number;
    evening: number;
    mealTiming: string;
    quantity: number;
    dispensedQuantity?: number;
    isExternalPurchase?: boolean;
    externalNote?: string | null;
    amount: number;
  }[];
  bill: { consultationFee: number; medicineTotal: number; totalAmount: number; insuranceCovered: number; patientPays: number };
  deposit: { amount: number; status: string | null; applied: number; refunded: number; amountDue: number };
  invoice: { id: number; paidAt: string } | null;
}
interface Pending {
  id: number;
  code: string;
  visitDate: string;
  patient: string;
  doctor: string;
}
interface InsuranceRequestItem {
  patientId: number;
  cardCode: string;
  fullName: string;
  phone: string;
  currentInsurance: string;
  cardExpiry: string | null;
  requestedInsuranceId: number;
  requestedInsurance: string;
  requestedFee: number;
  requestedRate: number;
  requestedCap: number;
  pendingInsuranceRequestedAt: string;
}

export default function CashierPage() {
  const [code, setCode] = useState("");
  const [visit, setVisit] = useState<Visit | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [insRequests, setInsRequests] = useState<InsuranceRequestItem[]>([]);
  const [pendingError, setPendingError] = useState("");
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState(false);
  const [change, setChange] = useState<number | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadPending = useCallback(async () => {
    try {
      const [vis, reqs] = await Promise.all([
        api<Pending[]>("/api/cashier/visits/pending"),
        api<InsuranceRequestItem[]>("/api/cashier/insurance-requests"),
      ]);
      setPending(vis);
      setInsRequests(reqs);
      setPendingError("");
    } catch (e) {
      setPendingError(errMsg(e));
    }
  }, []);

  const approveInsurance = async (patientId: number) => {
    setBusy(true);
    try {
      const res = await api<{ message: string }>(`/api/cashier/insurance-requests/${patientId}/approve`, { method: "POST" });
      toast.success(res.message);
      await loadPending();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const rejectInsurance = async (patientId: number) => {
    setBusy(true);
    try {
      const res = await api<{ message: string }>(`/api/cashier/insurance-requests/${patientId}/reject`, { method: "POST" });
      toast.info(res.message);
      await loadPending();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void loadPending();
    const t = setInterval(() => void loadPending(), 15000);
    return () => clearInterval(t);
  }, [loadPending]);
  useQueueUpdates(loadPending);

  const open = (v: Visit) => {
    setVisit(v);
    setReceived(String(v.deposit.amountDue));
    setChange(null);
  };

  const lookup = async (c: string) => {
    if (!c.trim()) return;
    setBusy(true);
    try {
      const v = await api<Visit>(`/api/cashier/visits/lookup?code=${encodeURIComponent(c.trim())}`);
      open(v);
      if (v.isPaid) toast.warning("Phiếu này đã thanh toán, không xử lý lại.");
    } catch (e) {
      setVisit(null);
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      setCode("");
      inputRef.current?.focus();
    }
  };

  const dispense = async () => {
    if (!visit) return;
    setBusy(true);
    try {
      const v = await api<Visit>(`/api/cashier/visits/${visit.id}/dispense`, { method: "POST" });
      setVisit(v);
      toast.success("Đã xác nhận phát thuốc.");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    if (!visit) return;
    setBusy(true);
    try {
      const r = await api<{ receiptChange: number; visit: Visit }>(`/api/cashier/visits/${visit.id}/pay`, {
        body: { amountReceived: Number(received) || 0 },
      });
      setVisit(r.visit);
      setChange(r.receiptChange);
      toast.success("Đã thu tiền. Có thể in biên lai.");
      void loadPending();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const needDispense = !!visit && visit.items.length > 0 && !visit.dispensedAt;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-6">
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>Tra cứu phiếu khám</CardTitle>
            <CardDescription>Quét mã thẻ bảo hiểm hoặc nhập mã phiếu khám (VD: PK2611130001).</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void lookup(code);
              }}
            >
              <Input ref={inputRef} autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã phiếu hoặc mã thẻ (BH0001 / EHC:BH0001)..." className="h-11" />
              <Button className="h-11" disabled={busy || !code.trim()}><Search /> {busy ? "Đang tìm..." : "Tìm"}</Button>
              <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => setScanOpen(true)} title="Quét mã QR bệnh nhân">
                <Camera /> Quét QR
              </Button>
            </form>
          </CardContent>
        </Card>

        {visit && (
          <>
            <Card className="print:hidden">
              <CardHeader className="flex-row items-start justify-between">
                <div>
                  <CardTitle className="text-xl">{visit.patient.fullName}</CardTitle>
                  <CardDescription className="mt-1">
                    Phiếu {visit.code} · {visit.specialty} · {visit.doctor} · {fmtDateTime(visit.visitDate)}
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Badge variant="secondary">{visit.patient.insurance}</Badge>
                  {visit.isPaid ? <Badge variant="success">Đã thanh toán</Badge> : <Badge variant="warning">Chưa thanh toán</Badge>}
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div><b>Chẩn đoán:</b> {visit.diagnosis}</div>
                {visit.advice && <div><b>Lời dặn của bác sĩ:</b> {visit.advice}</div>}
                {visit.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Phiếu không có đơn thuốc – chỉ thu tiền khám.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Thuốc</TableHead>
                        <TableHead>Liều (S/T/C/Tối)</TableHead>
                        <TableHead>Uống</TableHead>
                        <TableHead className="text-right">SL kê</TableHead>
                        <TableHead className="text-right">Kho</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                        <TableHead className="text-right">Thành tiền / Trạng thái</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visit.items.map((it, i) => (
                        <TableRow key={i} className={it.isExternalPurchase ? "bg-amber-50/70" : ""}>
                          <TableCell className="font-medium">{it.medicine}</TableCell>
                          <TableCell>{it.morning}/{it.noon}/{it.afternoon}/{it.evening}</TableCell>
                          <TableCell>{it.mealTiming === "BeforeMeal" ? "Trước ăn" : "Sau ăn"}</TableCell>
                          <TableCell className="text-right">{it.quantity} {it.unit}</TableCell>
                          <TableCell className="text-right">
                            {it.stockQuantity !== undefined ? `${it.stockQuantity} ${it.unit}` : "—"}
                          </TableCell>
                          <TableCell className="text-right">{money(it.unitPrice)}</TableCell>
                          <TableCell className="text-right">
                            {it.isExternalPurchase ? (
                              <div className="flex flex-col items-end">
                                <span className="font-semibold text-amber-900">0 ₫</span>
                                <span className="text-[11px] font-medium text-amber-800">
                                  Mua ngoài tiệm thuốc khác đúng loại này
                                </span>
                              </div>
                            ) : (
                              <span className="font-medium">{money(it.amount)}</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card className="print:hidden">
              <CardHeader><CardTitle>Viện phí</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-2 text-base">
                <Row label="Tiền khám" value={money(visit.bill.consultationFee)} />
                <Row label="Tiền thuốc" value={money(visit.bill.medicineTotal)} />
                <Row label="Tổng viện phí" value={money(visit.bill.totalAmount)} bold />
                <Row
                  label={`Bảo hiểm chi trả (${Math.round(visit.patient.coverageRate * 100)}%, trần ${money(visit.patient.coverageCap)})`}
                  value={"− " + money(visit.bill.insuranceCovered)}
                />
                <Row label="Bệnh nhân chịu trước cọc" value={money(visit.bill.patientPays)} />
                {visit.deposit.amount > 0 && (
                  <Row label={`Cọc online (${visit.deposit.status ?? "đã thu"})`} value={"− " + money(visit.deposit.applied)} />
                )}
                {visit.deposit.refunded > 0 && <Row label="Hoàn lại phần cọc dư" value={money(visit.deposit.refunded)} />}
                <div className="flex items-center justify-between border-t pt-3 text-2xl font-bold text-primary">
                  <span>Còn phải thanh toán</span>
                  <span>{money(visit.deposit.amountDue)}</span>
                </div>

                {!visit.isPaid ? (
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {visit.items.length > 0 && (
                      <Button variant={needDispense ? "default" : "outline"} disabled={busy || !needDispense} onClick={() => void dispense()}>
                        <PackageCheck /> {needDispense ? "Xác nhận đã phát thuốc" : "Đã phát thuốc"}
                      </Button>
                    )}
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="rec" className="text-xs">Tiền nhận từ bệnh nhân (sau cọc)</Label>
                      <Input id="rec" type="number" min="0" className="w-44" value={received} onChange={(e) => setReceived(e.target.value)} />
                    </div>
                    <Button variant="success" size="lg" disabled={busy || needDispense} onClick={() => void pay()}>
                      <Wallet /> Thu tiền
                    </Button>
                    {needDispense && <span className="text-sm text-muted-foreground">Phát thuốc trước khi thu tiền.</span>}
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-2 text-success"><CheckCircle2 className="size-5" /> Đã thanh toán lúc {fmtDateTime(visit.invoice?.paidAt)}</span>
                    {change != null && change > 0 && <Badge variant="warning">Tiền thừa trả khách: {money(change)}</Badge>}
                    <Button variant="outline" onClick={() => window.print()}><Printer /> In biên lai</Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Biên lai: chỉ hiển thị khi in */}
            <div className="print-area hidden print:block">
              <div className="mx-auto max-w-sm p-4 font-mono text-sm">
                <div className="text-center text-lg font-bold">BỆNH VIỆN eHEALTHCARE</div>
                <div className="text-center">BIÊN LAI THU TIỀN</div>
                <hr className="my-2" />
                <div>Phiếu: {visit.code}</div>
                <div>Bệnh nhân: {visit.patient.fullName}</div>
                <div>Bảo hiểm: {visit.patient.insurance}</div>
                <div>Chuyên khoa: {visit.specialty}</div>
                <div>Ngày thu: {fmtDateTime(visit.invoice?.paidAt)}</div>
                <hr className="my-2" />
                {visit.items.length > 0 && (
                  <>
                    <div className="font-semibold">Chi tiết đơn thuốc:</div>
                    {visit.items.map((it, idx) => (
                      <div key={idx} className="my-1 text-xs">
                        <div>• {it.medicine} (SL: {it.quantity} {it.unit})</div>
                        <div className="pl-2">
                          {it.isExternalPurchase
                            ? "0 ₫ — Hết thuốc trong kho (Mua ngoài tiệm thuốc khác đúng loại này)"
                            : `${money(it.unitPrice)} × ${it.quantity} = ${money(it.amount)}`}
                        </div>
                      </div>
                    ))}
                    <hr className="my-2" />
                  </>
                )}
                <Row label="Tiền khám" value={money(visit.bill.consultationFee)} />
                <Row label="Tiền thuốc" value={money(visit.bill.medicineTotal)} />
                <Row label="Tổng viện phí" value={money(visit.bill.totalAmount)} />
                <Row label="BH chi trả" value={money(visit.bill.insuranceCovered)} />
                <Row label="Trừ cọc online" value={money(visit.deposit.applied)} />
                <Row label="Hoàn lại phần cọc dư" value={money(visit.deposit.refunded)} />
                <Row label="BỆNH NHÂN CÒN PHẢI TRẢ" value={money(visit.deposit.amountDue)} bold />
                <hr className="my-2" />
                <div className="text-center">Cảm ơn quý khách!</div>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-6 print:hidden">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Duyệt đăng ký Bảo hiểm</CardTitle>
            <CardDescription>{insRequests.length} yêu cầu từ quầy Lễ tân (hiệu lực 1 tháng)</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            {insRequests.length === 0 && (
              <p className="text-sm text-muted-foreground">Không có yêu cầu đăng ký bảo hiểm nào chờ duyệt.</p>
            )}
            {insRequests.map((req) => (
              <div key={req.patientId} className="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{req.fullName}</div>
                    <div className="text-xs font-mono text-teal-800">{req.cardCode} · {req.phone || "Chưa có SĐT"}</div>
                  </div>
                  <Badge variant="warning">Chờ duyệt</Badge>
                </div>
                <div className="rounded-lg bg-white p-2 text-xs">
                  <div>Hiện tại: <span className="text-muted-foreground">{req.currentInsurance}</span></div>
                  <div className="mt-0.5 font-semibold text-teal-900">
                    Đăng ký: {req.requestedInsurance} ({money(req.requestedFee)}/tháng · Giảm {Math.round(req.requestedRate * 100)}%)
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1" disabled={busy} onClick={() => void approveInsurance(req.patientId)}>
                    Duyệt (1 tháng)
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void rejectInsurance(req.patientId)}>
                    Từ chối
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Phiếu chờ xử lý</CardTitle>
            <CardDescription>{pending.length} phiếu chưa thanh toán</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {pendingError && <p role="alert" className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">{pendingError}</p>}
            {pending.length === 0 && <p className="text-sm text-muted-foreground">Không có phiếu nào.</p>}
            {pending.map((p) => (
              <button key={p.id} onClick={() => void lookup(p.code)} className="cursor-pointer rounded-lg border p-2.5 text-left hover:bg-accent">
                <div className="font-medium">{p.patient}</div>
                <div className="text-xs text-muted-foreground">{p.code} · {p.doctor}</div>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent title="Quét QR bệnh nhân tại Quầy thuốc / Thu ngân" description="Đưa thẻ QR bệnh nhân vào camera hoặc chọn ảnh QR (.png) để tra cứu phiếu khám.">
          {scanOpen && (
            <QrCameraScanner
              onDetected={(val) => {
                setScanOpen(false);
                void lookup(val);
              }}
              onClose={() => setScanOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${bold ? "font-semibold" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}
