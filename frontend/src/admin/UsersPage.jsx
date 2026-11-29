import React, { useEffect, useMemo, useState } from "react";
import {
  Users,
  RefreshCw,
  Search,
  ShieldCheck,
  Power,
  Loader2,
  Mail,
} from "lucide-react";
import { useApi } from "../services/api.js";

const formatDate = (date) => {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const roleBadge = (role) =>
  role === "admin"
    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
    : "bg-slate-50 text-slate-600 border-slate-200";

const statusBadge = (status) =>
  status === "Inactive"
    ? "bg-rose-50 text-rose-700 border-rose-200"
    : "bg-emerald-50 text-emerald-700 border-emerald-200";

const UsersPage = () => {
  const { request } = useApi();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [reconciling, setReconciling] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, kind = "success") => {
    setToast({ message, kind });
    setTimeout(() => setToast(null), 3000);
  };

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await request("/admin/details?type=totalUsers");

      setUsers(Array.isArray(data.data) ? data.data : []);
    } catch (err) {
      setError(err.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.title = "Users | Tech Quiz Admin";
    loadUsers();
  }, []);

  // Backfills User records for any quiz attempt whose userId has no matching
  // User. Safe: never deletes or modifies quiz attempts.
  const reconcileUsers = async () => {
    try {
      setReconciling(true);
      const result = await request("/admin/reconcile-users", "POST");
      showToast(
        result.message ||
          `Reconciled: ${result.provisioned || 0} provisioned, ${result.failed || 0} failed`
      );
      await loadUsers();
    } catch (err) {
      showToast(err.message || "Reconciliation failed", "error");
    } finally {
      setReconciling(false);
    }
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter(
      (user) =>
        (user.fullName || "").toLowerCase().includes(term) ||
        (user.email || "").toLowerCase().includes(term) ||
        (user.role || "").toLowerCase().includes(term)
    );
  }, [users, search]);

  const toggleStatus = async (user) => {
    try {
      setBusyId(user._id);

      const result = await request(
        `/admin/user/${user._id}/status`,
        "PUT"
      );

      setUsers((prev) =>
        prev.map((u) =>
          u._id === user._id
            ? { ...u, status: result?.user?.status || u.status }
            : u
        )
      );

      showToast(result.message || "User status updated");
    } catch (err) {
      showToast(err.message || "Failed to update status", "error");
    } finally {
      setBusyId(null);
    }
  };

  const promoteToAdmin = async (user) => {
    try {
      setBusyId(user._id);

      const result = await request("/admin/promote-admin", "POST", {
        email: user.email,
      });

      setUsers((prev) =>
        prev.map((u) =>
          u._id === user._id ? { ...u, role: "admin" } : u
        )
      );

      showToast(result.message || "User promoted to admin");
    } catch (err) {
      showToast(err.message || "Failed to promote user", "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="overflow-x-hidden bg-slate-50">
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* HEADER */}
        <section className="mb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
                <Users size={14} />
                User Management
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Users
              </h1>

              <p className="mt-2 max-w-2xl text-sm text-slate-600">
                View registered users, manage their account status, and grant
                admin access.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={reconcileUsers}
                disabled={reconciling}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 disabled:opacity-60"
                title="Backfill User records for quiz attempts whose user is missing"
              >
                <RefreshCw
                  size={17}
                  className={reconciling ? "animate-spin" : ""}
                />
                Reconcile Users
              </button>

              <button
                onClick={loadUsers}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-60"
              >
                <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>
          </div>
        </section>

        {/* SEARCH */}
        <div className="mb-5">
          <div className="relative max-w-md">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or role…"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {/* STATUS */}
        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20">
            <Loader2 size={26} className="animate-spin text-indigo-600" />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-medium text-rose-700">
            {error}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Users size={22} />
            </div>
            <p className="font-semibold text-slate-700">No users found</p>
            <p className="mt-1 text-sm text-slate-500">
              {search
                ? "Try a different search term."
                : "Registered users will appear here."}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Active</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filtered.map((user) => (
                    <tr
                      key={user._id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-800">
                          {user.fullName || "N/A"}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Mail size={13} />
                          {user.email || "N/A"}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${roleBadge(
                            user.role
                          )}`}
                        >
                          {user.role === "admin" && <ShieldCheck size={13} />}
                          {user.role || "student"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadge(
                            user.status
                          )}`}
                        >
                          {user.status || "Active"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        {formatDate(user.lastActiveDate)}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {user.role !== "admin" && (
                            <>
                              <button
                                onClick={() => toggleStatus(user)}
                                disabled={busyId === user._id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-60"
                              >
                                {busyId === user._id ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Power size={14} />
                                )}
                                {user.status === "Inactive"
                                  ? "Activate"
                                  : "Deactivate"}
                              </button>

                              <button
                                onClick={() => promoteToAdmin(user)}
                                disabled={busyId === user._id}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
                              >
                                <ShieldCheck size={14} />
                                Make Admin
                              </button>
                            </>
                          )}

                          {user.role === "admin" && (
                            <span className="text-xs font-medium text-slate-400">
                              Administrator
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TOAST */}
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
              toast.kind === "error" ? "bg-rose-600" : "bg-emerald-600"
            }`}
          >
            {toast.message}
          </div>
        )}
      </main>
    </div>
  );
};

export default UsersPage;
