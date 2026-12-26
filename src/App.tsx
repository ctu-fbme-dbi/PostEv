import { lazy, Suspense } from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import { Toaster } from "./components/ui/toaster";
import HomePage from "./pages/home";
import WorkspacePage from "./pages/workspace";

const PreprocessPage = lazy(() => import("./pages/preprocess"));

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/:mode" element={<WorkspacePage />} />
        <Route
          path="/preprocess"
          element={
            <Suspense fallback={null}>
              <PreprocessPage />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </>
  );
}

export default App;
