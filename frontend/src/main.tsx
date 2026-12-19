import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
import { Toaster } from "sonner";
import "./index.css";
import App from "./App";
import { AuthProvider } from "./auth";
import { PatientAuthProvider } from "./patientAuth";
import PatientProfileDialog from "./components/PatientProfileDialog";

const initialRoute = (window as unknown as { __INITIAL_ROUTE__?: string }).__INITIAL_ROUTE__;
const RouterComponent = initialRoute ? MemoryRouter : BrowserRouter;
const routerProps = initialRoute ? { initialEntries: [initialRoute] } : {};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterComponent {...routerProps}>
      <AuthProvider>
        <PatientAuthProvider>
          <App />
          <PatientProfileDialog />
          <Toaster richColors position="top-right" />
        </PatientAuthProvider>
      </AuthProvider>
    </RouterComponent>
  </StrictMode>,
);
