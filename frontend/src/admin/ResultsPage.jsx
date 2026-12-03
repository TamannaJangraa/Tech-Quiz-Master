import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import {
  BarChart3,
  AlertTriangle,
  Download,
  RefreshCw,
  X,
  Eye,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ChevronRight,
  Loader2,
  CalendarClock,
  Inbox,
} from "lucide-react";
import { useApi, apiDownload } from "../services/api.js";

const formatIST = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const modeLabels = {
  instant: "Instant Declaration",
  scheduled: "Scheduled Declaration",
  admin_only: "Admin Only",
};

const statusConfig = {
  Declared: {
    label: "Declared",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  Scheduled: {
    label: "Scheduled",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  "Admin Only": {
    label: "Admin Only",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  "Awaiting Declaration": {
    label: "Awaiting Declaration",
    cls: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

const attemptStatusConfig = {
  declared: {
    label: "Result Declared",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  scheduled: {
    label: "Scheduled",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  confidential: {
    label: "Submitted — Result Confidential",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  awaiting: {
    label: "Awaiting Declaration",
    cls: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

const submissionConfig = {
  cheating_auto_submit: {
    label: "Auto-Submitted",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  time_expired: {
    label: "Time Expired",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  manual: {
    label: "Normal Submission",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

const ResultsPage = () => {
  const { request } = useApi();
  const { getToken } = useAuth();

  const [quizzes, setQuizzes] = useState([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [error, setError] = useState("");

  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [loadingAttempts, setLoadingAttempts] = useState(false);

  const [actionBusy, setActionBusy] = useState(false);
  const [scheduleValue, setScheduleValue] = useState("");

  const [logModal, setLogModal] = useState({ open: false, result: null });
  const [toast, setToast] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(null), 3500);
  };

  const loadQuizzes = useCallback(async () => {
    try {
      setLoadingQuizzes(true);
      setError("");

      const data = await request("/admin/result-management");

      setQuizzes(data.quizzes || []);
    } catch (err) {
      setError(err.message || "Failed to load result management");
    } finally {
      setLoadingQuizzes(false);
    }
  }, [request]);

  useEffect(() => {
    document.title = "Results | Tech Quiz Admin";
    loadQuizzes();
  }, [loadQuizzes]);

  const loadAttempts = useCallback(
    async (quizId) => {
      try {
        setLoadingAttempts(true);

        const data = await request(`/admin/quiz/${quizId}/results`);

        setAttempts(data.data || []);
        setSelectedQuiz(data.quiz || null);
        setScheduleValue("");
      } catch (err) {
        showToast("error", err.message || "Failed to load results");
      } finally {
        setLoadingAttempts(false);
      }
    },
    [request]
  );

  const handleSelectQuiz = (quiz) => {
    const summary = {
      _id: quiz.quizId,
      title: quiz.title,
      technology: quiz.technology,
      level: quiz.level,
      resultVisibilityMode: quiz.resultVisibilityMode,
      declarationScheduledAt: quiz.declarationScheduledAt,
      antiCheatingEnabled: quiz.antiCheatingEnabled,
    };

    setSelectedQuiz(summary);
    setAttempts([]);
    setScheduleValue("");
    loadAttempts(quiz.quizId);
  };

  const applyVisibility = async (mode, declarationAt) => {
    if (!selectedQuiz?._id) return;

    try {
      setActionBusy(true);

      await request(
        `/admin/quiz/${selectedQuiz._id}/result-visibility`,
        "PUT",
        { mode, declarationAt }
      );

      showToast("success", "Result declaration updated");

      await loadQuizzes();
      await loadAttempts(selectedQuiz._id);
    } catch (err) {
      showToast("error", err.message || "Failed to update declaration");
    } finally {
      setActionBusy(false);
    }
  };

  const handleExport = async () => {
    if (!selectedQuiz?._id) return;

    try {
      setActionBusy(true);

      const token = await getToken();
      const { blob, filename } = await apiDownload(
        `/admin/quiz/${selectedQuiz._id}/export`,
        token
      );

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      showToast("success", "Export downloaded");
    } catch (err) {
      showToast("error", err.message || "Export failed");
    } finally {
      setActionBusy(false);
    }
  };

  const currentMode = selectedQuiz?.resultVisibilityMode || "instant";

  return (
    <div className="overflow-x-hidden bg-slate-50">
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* HEADER */}
        <section className="mb-8">
          <div className="flex items-start gap-4">
            <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200 sm:flex">
              <BarChart3 size={27} />
            </div>

            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Results & Declaration
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
                Review every submission, monitor suspicious activity and control
                when students can see their results.
              </p>
            </div>
          </div>
        </section>

        {/* TOAST */}
        {toast && (
          <div className="fixed right-4 top-24 z-[70] w-[calc(100%-2rem)] max-w-sm">
            <div
              className={`flex items-start gap-3 rounded-2xl border p-4 shadow-xl ${
                toast.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="mt-0.5 shrink-0" size={19} />
              ) : (
                <AlertTriangle className="mt-0.5 shrink-0" size={19} />
              )}

              <p className="flex-1 text-sm font-semibold leading-5">
                {toast.message}
              </p>

              <button
                onClick={() => setToast(null)}
                className="rounded-lg p-1 transition hover:bg-black/5"
              >
                <X size={17} />
              </button>
            </div>
          </div>
        )}

        {/* QUIZ LIST */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Quizzes
            </h2>

            <button
              onClick={loadQuizzes}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>

          {loadingQuizzes && (
            <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
              <Loader2 className="animate-spin text-indigo-600" size={26} />
            </div>
          )}

          {!loadingQuizzes && error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center text-sm font-semibold text-red-600">
              {error}
            </div>
          )}

          {!loadingQuizzes && !error && quizzes.length === 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500">
                <Inbox size={30} />
              </div>

              <h3 className="mt-5 text-xl font-bold text-slate-900">
                No quizzes yet
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Create a quiz first, then student submissions will appear here.
              </p>
            </div>
          )}

          {!loadingQuizzes && !error && quizzes.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {quizzes.map((quiz) => {
                const status =
                  statusConfig[quiz.declarationStatus] ||
                  statusConfig.Declared;

                const isSelected =
                  selectedQuiz?._id === quiz.quizId;

                return (
                  <button
                    key={quiz.quizId}
                    onClick={() => handleSelectQuiz(quiz)}
                    className={`flex h-full flex-col rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                      isSelected
                        ? "border-indigo-300 ring-2 ring-indigo-100"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900">
                          {quiz.title}
                        </h3>

                        <p className="mt-0.5 text-xs text-slate-400">
                          {modeLabels[quiz.resultVisibilityMode] ||
                            "Instant Declaration"}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${status.cls}`}
                      >
                        {status.label}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[11px] font-semibold text-slate-400">
                          Attempts
                        </p>
                        <p className="mt-1 text-lg font-extrabold text-slate-900">
                          {quiz.totalAttempts}
                        </p>
                      </div>

                      <div className="rounded-xl bg-rose-50 p-3">
                        <p className="text-[11px] font-semibold text-rose-400">
                          Suspicious
                        </p>
                        <p className="mt-1 text-lg font-extrabold text-rose-600">
                          {quiz.suspiciousAttempts}
                        </p>
                      </div>

                      <div className="rounded-xl bg-amber-50 p-3">
                        <p className="text-[11px] font-semibold text-amber-500">
                          Auto-Submit
                        </p>
                        <p className="mt-1 text-lg font-extrabold text-amber-600">
                          {quiz.autoSubmittedAttempts}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-indigo-600">
                      <span>View submissions</span>
                      <ChevronRight size={16} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* SELECTED QUIZ DETAIL */}
        {selectedQuiz && (
          <section className="mt-10">

            <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">

              {/* DETAIL HEADER */}
              <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {selectedQuiz.title}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {selectedQuiz.antiCheatingEnabled
                      ? "Anti-cheating monitoring enabled"
                      : "Anti-cheating monitoring disabled"}
                    {" · "}
                    {modeLabels[currentMode] || "Instant Declaration"}
                  </p>

                  {currentMode === "scheduled" &&
                    selectedQuiz.declarationScheduledAt && (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                        <CalendarClock size={14} />
                        Declares on {formatIST(selectedQuiz.declarationScheduledAt)}
                      </p>
                    )}
                </div>

                <button
                  onClick={handleExport}
                  disabled={actionBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-100 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download size={17} />
                  Export Excel
                </button>
              </div>

              {/* DECLARATION CONTROLS */}
              <div className="border-b border-slate-100 bg-slate-50/70 p-5 sm:p-6">
                <p className="text-sm font-bold text-slate-800">
                  Result Declaration Control
                </p>

                <p className="mt-0.5 text-xs text-slate-500">
                  Changes apply immediately to every attempt of this quiz.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => applyVisibility("instant", null)}
                    disabled={actionBusy}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                      currentMode === "instant"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Eye size={16} />
                    Declare Now
                  </button>

                  <button
                    onClick={() => applyVisibility("admin_only", null)}
                    disabled={actionBusy}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                      currentMode === "admin_only"
                        ? "border-amber-300 bg-amber-50 text-amber-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Lock size={16} />
                    Keep Confidential
                  </button>

                  <div className="flex items-center gap-2">
                    <input
                      type="datetime-local"
                      value={scheduleValue}
                      onChange={(e) => setScheduleValue(e.target.value)}
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                    />

                    <button
                      onClick={() =>
                        applyVisibility("scheduled", scheduleValue)
                      }
                      disabled={actionBusy || !scheduleValue}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <CalendarClock size={16} />
                      Schedule
                    </button>
                  </div>
                </div>
              </div>

              {/* ATTEMPTS */}
              <div className="p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                    Submissions ({attempts.length})
                  </h3>

                  <button
                    onClick={() => loadAttempts(selectedQuiz._id)}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 transition hover:text-indigo-700"
                  >
                    <RefreshCw size={15} />
                    Reload
                  </button>
                </div>

                {loadingAttempts && (
                  <div className="flex min-h-[160px] items-center justify-center">
                    <Loader2
                      className="animate-spin text-indigo-600"
                      size={24}
                    />
                  </div>
                )}

                {!loadingAttempts && attempts.length === 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm font-medium text-slate-500">
                    No submissions for this quiz yet.
                  </div>
                )}

                {!loadingAttempts && attempts.length > 0 && (
                  <div className="space-y-3">
                    {attempts.map((attempt) => {
                      const submission =
                        submissionConfig[attempt.submissionType] ||
                        submissionConfig.manual;

                      const attemptStatus =
                        attemptStatusConfig[attempt.resultStatus] ||
                        attemptStatusConfig.declared;

                      return (
                        <div
                          key={attempt._id}
                          className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:shadow-sm"
                        >
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">

                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-slate-900">
                                {attempt.fullName}
                              </p>

                              <p className="truncate text-xs text-slate-400">
                                {attempt.email}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${submission.cls}`}
                                >
                                  {submission.label}
                                </span>

                                {attempt.cheatingDetected && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700">
                                    <ShieldAlert size={12} />
                                    Suspicious Activity
                                  </span>
                                )}

                                {attempt.violationCount > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                                    <AlertTriangle size={12} />
                                    Violation Count: {attempt.violationCount}
                                  </span>
                                )}

                                <span
                                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${attemptStatus.cls}`}
                                >
                                  {attemptStatus.label}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <p className="text-lg font-extrabold text-slate-900">
                                  {attempt.correct}
                                  <span className="text-sm font-semibold text-slate-400">
                                    /{attempt.totalQuestions}
                                  </span>
                                </p>

                                <p className="text-xs font-semibold text-indigo-600">
                                  {attempt.percentage}%
                                </p>
                              </div>

                              <button
                                onClick={() =>
                                  setLogModal({
                                    open: true,
                                    result: attempt,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                              >
                                <Eye size={14} />
                                Log
                              </button>
                            </div>

                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          </section>
        )}

      </main>

      {/* VIOLATION LOG MODAL */}
      {logModal.open && logModal.result && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5">
          <div
            className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
            onClick={() => setLogModal({ open: false, result: null })}
          />

          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <ShieldAlert size={20} />
                </div>

                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    Suspicious Activity Detected
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    {logModal.result.fullName} ·{" "}
                    {logModal.result.violationCount} violation
                    {logModal.result.violationCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setLogModal({ open: false, result: null })}
                className="rounded-xl border border-slate-200 p-2.5 text-slate-400 transition hover:bg-slate-50 hover:text-slate-700"
              >
                <X size={19} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
              {logModal.result.autoSubmissionReason && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
                  {logModal.result.autoSubmissionReason}
                </div>
              )}

              {(logModal.result.cheatingEvents || []).length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm font-medium text-slate-500">
                  No violation events recorded for this attempt.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-bold">#</th>
                        <th className="px-4 py-3 font-bold">Event</th>
                        <th className="px-4 py-3 font-bold">Time (IST)</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {logModal.result.cheatingEvents.map((event) => (
                        <tr key={event.violationNumber}>
                          <td className="px-4 py-3 font-semibold text-slate-700">
                            {event.violationNumber}
                          </td>

                          <td className="px-4 py-3 capitalize text-slate-700">
                            {String(event.eventType).replace(/_/g, " ")}
                          </td>

                          <td className="px-4 py-3 text-slate-500">
                            {formatIST(event.timestamp)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
                <Clock size={14} />
                Submitted {formatIST(logModal.result.createdAt)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResultsPage;
