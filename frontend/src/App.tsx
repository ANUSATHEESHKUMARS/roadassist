import { useEffect } from "react";
import { AppRoutes } from "./routes/AppRoutes";
import { ToastProvider } from "@/components/ui/toast/ToastProvider";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { ensureCsrfToken } from "@/services/csrfService";

function App() {
  useEffect(() => {
    void ensureCsrfToken().catch(() => undefined);
  }, []);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
