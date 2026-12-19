import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { homeFor, useAuth } from "@/auth";
import { usePatientAuth } from "@/patientAuth";
import type { Role } from "@/lib/api";
import StaffLayout from "@/components/StaffLayout";
import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Kiosk from "@/pages/kiosk/Kiosk";
import Display from "@/pages/display/Display";
import DoctorPage from "@/pages/doctor/DoctorPage";
import CashierPage from "@/pages/cashier/CashierPage";
import AdminPage from "@/pages/admin/AdminPage";
import DashboardPage from "@/pages/DashboardPage";
import ReceptionPage from "@/pages/reception/ReceptionPage";
import AppointmentPage from "@/pages/appointments/AppointmentPage";

function Guard({ role, roles, children }: { role?: Role; roles?: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role ? user.role !== role : !roles?.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <StaffLayout>{children}</StaffLayout>;
}

/** Chặn nhân viên đang đăng nhập quay ra trang bệnh nhân công khai (/ hoặc /appointments) */
function PatientPublicRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}

/** Chặn bệnh nhân đang đăng nhập mở trang đăng nhập nhân viên (/login) khi chưa đăng xuất */
function StaffLoginRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { patient } = usePatientAuth();
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  if (patient) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PatientPublicRoute><Home /></PatientPublicRoute>} />
      <Route path="/login" element={<StaffLoginRoute><Login /></StaffLoginRoute>} />
      <Route path="/kiosk" element={<Kiosk />} />
      <Route path="/appointments" element={<PatientPublicRoute><AppointmentPage /></PatientPublicRoute>} />
      <Route path="/display" element={<Display />} />
      <Route path="/dashboard" element={<Guard roles={["Admin", "Doctor", "Cashier", "Reception"]}><DashboardPage /></Guard>} />
      <Route path="/reception" element={<Guard roles={["Admin", "Reception"]}><ReceptionPage /></Guard>} />
      <Route path="/doctor" element={<Guard role="Doctor"><DoctorPage /></Guard>} />
      <Route path="/cashier" element={<Guard role="Cashier"><CashierPage /></Guard>} />
      <Route path="/admin" element={<Guard role="Admin"><AdminPage /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
