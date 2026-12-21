import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { ThemeProvider } from "./contexts/ThemeContext";
import HomePage from "./pages/HomePage";

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Layout title="Overview">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route
              path="*"
              element={
                <div className="cc-card p-4">
                  <h2 className="h5 fw-semibold mb-2">Page not found</h2>
                  <p className="text-secondary mb-3">
                    This route will be enabled as more CampusConnect features are implemented.
                  </p>
                  <a href="/" className="btn btn-primary btn-sm">
                    Back to Overview
                  </a>
                </div>
              }
            />
          </Routes>
        </Layout>
      </BrowserRouter>
    </ThemeProvider>
  );
}
