import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, PackageCheck, Printer, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errMsg } from "@/lib/api";
import { fmtDateTime, money } from "@/lib/utils";

interface Visit {
  id: number;
  code: string;
  visitDate: string;
  diagnosis: string;
  isPaid: boolean;
  dispensedAt: string | null;
  patient: { fullName: string; cardCode: string; insurance: string; coverageRate: number; coverageCap: number };
  doctor: string;
  specialty: string;
  items: { medicine: string; unit: string; unitPrice: number; morning: number; noon: number; afternoon: number; evening: number; mealTiming: string; quantity: number; amount: number }[];
  bill: { consultationFee: number; medicineTotal: number; totalAmount: number; insuranceCovered: number; patientPays: number };
  invoice: { id: number; paidAt: string } | null;
}
interface Pending {
  id: number;
  code: string;
  visitDate: string;
  patient: string;
  doctor: string;
}

export default function CashierPage() {
  const [code, setCode] = useState("");
  const [visit, setVisit] = useState<Visit | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState(false);
  const [change, setChange] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadPending = useCallback(async () => {
    try {
      setPending(await api<Pending[]>("/api/cashier/visits/pending"));
    } catch (e) {
      toast.error(errMsg(e));
    }
  }, []);
  useEffect(() => {
    void loadPending();
    const t = setInterval(() => void loadPending(), 15000);
    return () => clearInterval(t);
  }, [loadPending]);

  const open = (v: Visit) => {
    setVisit(v);
    setReceived(String(v.bill.patientPays));
    setChange(null);
  };

  const lookup = async (c: string) => {
    if (!c.trim()) return;
    try {
      const v = await api<Visit>(`/api/cashier/visits/lookup?code=${encodeURIComponent(c.trim())}`);
      open(v);
      if (v.isPaid) toast.warning("Phiếu này đã thanh toán, không xử lý lại.");
    } catch (e) {
      setVisit(null);
      toast.error(errMsg(e));
    }
    setCode("");
    inputRef.current?.focus();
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
              <Input ref={inputRef} autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã phiếu hoặc mã thẻ..." className="h-11" />
              <Button className="h-11"><Search /> Tìm</Button>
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
                {visit.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Phiếu không có đơn thuốc – chỉ thu tiền khám.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Thuốc</TableHead>
                        <TableHead>Liều (S/T/C/Tối)</TableHead>
                        <TableHead>Uống</TableHead>
                        <TableHead className="text-right">SL</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                        <TableHead className="text-right">Thành tiền</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visit.items.map((it, i) => (
                        <TableRow key={i}>
                          <TableCell>{it.medicine}</TableCell>
                          <TableCell>{it.morning}/{it.noon}/{it.afternoon}/{it.evening}</TableCell>
                          <TableCell>{it.mealTiming === "BeforeMeal" ? "Trước ăn" : "Sau ăn"}</TableCell>
                          <TableCell className="text-right">{it.quantity} {it.unit}</TableCell>
                          <TableCell className="text-right">{money(it.unitPrice)}</TableCell>
                          <TableCell className="text-right">{money(it.amount)}</TableCell>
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
                <div className="flex items-center justify-between border-t pt-3 text-2xl font-bold text-primary">
                  <span>Bệnh nhân đóng</span>
                  <span>{money(visit.bill.patientPays)}</span>
                </div>

                {!visit.isPaid ? (
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {visit.items.length > 0 && (
                      <Button variant={needDispense ? "default" : "outline"} disabled={busy || !needDispense} onClick={() => void dispense()}>
                        <PackageCheck /> {needDispense ? "Xác nhận đã phát thuốc" : "Đã phát thuốc"}
                      </Button>
                    )}
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="rec" className="text-xs">Tiền nhận từ bệnh nhân</Label>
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
                <Row label="Tiền khám" value={money(visit.bill.consultationFee)} />
                <Row label="Tiền thuốc" value={money(visit.bill.medicineTotal)} />
                <Row label="Tổng viện phí" value={money(visit.bill.totalAmount)} />
                <Row label="BH chi trả" value={money(visit.bill.insuranceCovered)} />
                <Row label="BỆNH NHÂN ĐÓNG" value={money(visit.bill.patientPays)} bold />
                <hr className="my-2" />
                <div className="text-center">Cảm ơn quý khách!</div>
              </div>
            </div>
          </>
        )}
      </div>

      <Card className="h-fit print:hidden">
        <CardHeader>
          <CardTitle>Phiếu chờ xử lý</CardTitle>
          <CardDescription>{pending.length} phiếu chưa thanh toán</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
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
