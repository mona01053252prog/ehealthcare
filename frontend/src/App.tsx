import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { homeFor, useAuth } from "@/auth";
import type { Role } from "@/lib/api";
import StaffLayout from "@/components/StaffLayout";
import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Kiosk from "@/pages/kiosk/Kiosk";
import Display from "@/pages/display/Display";
import DoctorPage from "@/pages/doctor/DoctorPage";
import CashierPage from "@/pages/cashier/CashierPage";
import AdminPage from "@/pages/admin/AdminPage";

function Guard({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />;
  return <StaffLayout>{children}</StaffLayout>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/kiosk" element={<Kiosk />} />
      <Route path="/display" element={<Display />} />
      <Route path="/doctor" element={<Guard role="Doctor"><DoctorPage /></Guard>} />
      <Route path="/cashier" element={<Guard role="Cashier"><CashierPage /></Guard>} />
      <Route path="/admin" element={<Guard role="Admin"><AdminPage /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
