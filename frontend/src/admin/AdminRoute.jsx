import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth, useUser } from "@clerk/react";
import { apiRequest } from "../services/api.js";

/**
 * Route guard for every /admin/* route.
 *
 * Authentication comes from Clerk; authorization (the admin role) is verified
 * against the backend via GET /users/me, which reads the role from MongoDB.
 * The backend remains the single source of truth — the frontend only mirrors it.
 */
const AdminRoute = ({ children }) => {
  const { isLoaded, isSignedIn } = useUser();
  const { getToken } = useAuth();

  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;

    const verify = async () => {
      // Clerk has not resolved yet, or the visitor is signed out.
      if (!isLoaded || !isSignedIn) {
        if (active) setChecking(false);
        return;
      }

      try {
        const token = await getToken();
        const data = await apiRequest("/users/me", "GET", null, token);

        if (active) {
          setIsAdmin(data?.profile?.role === "admin");
        }
      } catch (err) {
        if (active) setIsAdmin(false);
      } finally {
        if (active) setChecking(false);
      }
    };

    verify();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn]);

  // Loading state while Clerk resolves and the backend role check runs.
  if (!isLoaded || (isSignedIn && checking)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-11 w-11 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="text-sm font-medium text-slate-500">
            Verifying access…
          </p>
        </div>
      </div>
    );
  }

  // Logged out → send to the login flow (student home).
  if (!isSignedIn) {
    return <Navigate to="/" replace />;
  }

  // Logged in but not an admin → main website with an unauthorized notice.
  if (!isAdmin) {
    return <Navigate to="/" replace state={{ unauthorized: true }} />;
  }

  return children;
};

export default AdminRoute;
