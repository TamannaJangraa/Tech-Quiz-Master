import { Routes, Route, Navigate } from "react-router-dom";
import { useUser } from "@clerk/react";

import Home from "./pages/Home";
import Dashboard from "./components/Dashboard";
import ListPage from "./pages/ListPage";

const ADMIN_USER_ID = "user_3GzMxeTh7XrwPpPOEL0ybOpvvYN";

function RequireAdmin({ children }) {
  const { isLoaded, isSignedIn, user } = useUser();

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-11 w-11 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
      </div>
    );
  }

  // Not logged in — send them to the landing/login screen instead of a
  // dead-end page (avoids redirect loops and false auth errors).
  if (!isSignedIn) {
    return <Navigate to="/" replace />;
  }

  // Logged in, but not admin
  if (user?.id !== ADMIN_USER_ID) {
    return <Navigate to="/" replace />;
  }

  return children;
}

const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Home />} />

      <Route
        path="/dashboard"
        element={
          <RequireAdmin>
            <Dashboard />
          </RequireAdmin>
        }
      />

      <Route
        path="/list"
        element={
          <RequireAdmin>
            <ListPage />
          </RequireAdmin>
        }
      />
    </Routes>
  );
};

export default App;