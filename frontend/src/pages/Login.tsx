import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { HeartPulse } from "lucide-react";
import { toast } from "sonner";
import { homeFor, useAuth } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/api";

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await login(username.trim(), password);
      nav(homeFor(u.role), { replace: true });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-accent via-background to-secondary p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <HeartPulse className="size-10 text-primary" />
          <CardTitle className="text-xl">Đăng nhập nhân viên</CardTitle>
          <CardDescription>Bác sĩ · Quầy thuốc/Thu ngân · Quản trị</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="u">Tên đăng nhập</Label>
              <Input id="u" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="p">Mật khẩu</Label>
              <Input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button disabled={busy || !username || !password}>{busy ? "Đang đăng nhập..." : "Đăng nhập"}</Button>
            <Link to="/" className="text-center text-sm text-muted-foreground hover:underline">
              ← Về trang chủ
            </Link>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
