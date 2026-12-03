import React from "react";
import { Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Quiz from "./pages/Quiz";
import Result from "./pages/Result";
import MyResults from "./pages/MyResults";
import Analysis from "./pages/Analysis";
import Leaderboard from "./pages/leaderboard";
import Register from "./pages/Register";

import AdminRoute from "./admin/AdminRoute";
import AdminLayout from "./admin/AdminLayout";
import AdminDashboard from "./admin/Dashboard";
import AdminListPage from "./admin/ListPage";
import AdminAIGenerator from "./admin/AIGenerator";
import AdminUsersPage from "./admin/UsersPage";
import AdminAnalyticsPage from "./admin/AnalyticsPage";
import AdminResultsPage from "./admin/ResultsPage";

// Shared shell for every /admin/* route: the student navbar, the admin
// sub-navigation, and the backend-verified admin guard.
const AdminShell = ({ children }) => (
  <AdminRoute>
    <AdminLayout>{children}</AdminLayout>
  </AdminRoute>
);

const App = () => {
  return (
    <Routes>
      {/* ================= STUDENT ================= */}
      <Route path="/" element={<Home />} />
      <Route path="/quiz" element={<Quiz />} />
      <Route path="/result" element={<Result />} />
      <Route path="/my-results" element={<MyResults />} />
      <Route path="/analysis" element={<Analysis />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/register" element={<Register />} />

      {/* ================= ADMIN ================= */}
      <Route
        path="/admin"
        element={
          <AdminShell>
            <AdminDashboard />
          </AdminShell>
        }
      />
      <Route
        path="/admin/quizzes"
        element={
          <AdminShell>
            <AdminListPage />
          </AdminShell>
        }
      />
      <Route
        path="/admin/results"
        element={
          <AdminShell>
            <AdminResultsPage />
          </AdminShell>
        }
      />
      <Route
        path="/admin/ai-generator"
        element={
          <AdminShell>
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              <AdminAIGenerator />
            </main>
          </AdminShell>
        }
      />
      <Route
        path="/admin/users"
        element={
          <AdminShell>
            <AdminUsersPage />
          </AdminShell>
        }
      />
      <Route
        path="/admin/analytics"
        element={
          <AdminShell>
            <AdminAnalyticsPage />
          </AdminShell>
        }
      />
    </Routes>
  );
};

export default App;
