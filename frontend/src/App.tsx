import { AppRoutes } from "./routes/AppRoutes";
import { ToastProvider } from "@/components/ui/toast/ToastProvider";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";

function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
