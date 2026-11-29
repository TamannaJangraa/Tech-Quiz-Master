import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Users,
  UserCheck,
  UserX,
  Clock3,
  FileQuestion,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Layers3,
} from "lucide-react";
import { useApi } from "../services/api.js";

const levelColors = {
  basic: "from-emerald-500 to-emerald-400",
  intermediate: "from-amber-500 to-amber-400",
  advanced: "from-rose-500 to-rose-400",
};

const StatCard = ({ icon: Icon, label, value, tone }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex items-center justify-between">
      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
        {label}
      </span>
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}
      >
        <Icon size={18} />
      </span>
    </div>
    <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
      {value}
    </p>
  </div>
);

const AnalyticsPage = () => {
  const { request } = useApi();

  const [stats, setStats] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [statsData, quizData] = await Promise.all([
        request("/admin/stats"),
        request("/admin/quizzes"),
      ]);

      setStats(statsData);

      setQuizzes(
        Array.isArray(quizData?.quizzes) ? quizData.quizzes : []
      );
    } catch (err) {
      setError(err.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.title = "Analytics | Tech Quiz Admin";
    loadData();
  }, []);

  // Questions aggregated per technology.
  const byTechnology = useMemo(() => {
    const map = new Map();

    quizzes.forEach((quiz) => {
      const key = (quiz.technology || "unknown").toUpperCase();
      const count = Array.isArray(quiz.questions)
        ? quiz.questions.length
        : quiz.totalQuestions || 0;

      map.set(key, (map.get(key) || 0) + count);
    });

    return Array.from(map.entries())
      .map(([technology, count]) => ({ technology, count }))
      .sort((a, b) => b.count - a.count);
  }, [quizzes]);

  // Quizzes aggregated per difficulty level.
  const byLevel = useMemo(() => {
    const counts = { basic: 0, intermediate: 0, advanced: 0, other: 0 };

    quizzes.forEach((quiz) => {
      const level = (quiz.level || "").toLowerCase();

      if (level in counts) counts[level] += 1;
      else counts.other += 1;
    });

    return counts;
  }, [quizzes]);

  const maxTechCount = Math.max(1, ...byTechnology.map((t) => t.count));
  const totalLevel = Math.max(
    1,
    byLevel.basic + byLevel.intermediate + byLevel.advanced + byLevel.other
  );

  return (
    <div className="overflow-x-hidden bg-slate-50">
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* HEADER */}
        <section className="mb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
                <BarChart3 size={14} />
                Insights
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Analytics
              </h1>

              <p className="mt-2 max-w-2xl text-sm text-slate-600">
                Platform-wide usage, engagement, and quiz distribution.
              </p>
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-60"
            >
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </section>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20">
            <Loader2 size={26} className="animate-spin text-indigo-600" />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-medium text-rose-700">
            {error}
          </div>
        ) : (
          <>
            {/* STAT CARDS */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                icon={Users}
                label="Total Users"
                value={stats?.totalUsers ?? 0}
                tone="bg-indigo-50 text-indigo-600"
              />
              <StatCard
                icon={UserCheck}
                label="Active Users"
                value={stats?.activeUsers ?? 0}
                tone="bg-emerald-50 text-emerald-600"
              />
              <StatCard
                icon={UserX}
                label="Inactive Users"
                value={stats?.inactiveUsers ?? 0}
                tone="bg-rose-50 text-rose-600"
              />
              <StatCard
                icon={Clock3}
                label="Pending Users"
                value={stats?.pendingUsers ?? 0}
                tone="bg-amber-50 text-amber-600"
              />
              <StatCard
                icon={FileQuestion}
                label="Total Questions"
                value={stats?.totalQuestions ?? 0}
                tone="bg-violet-50 text-violet-600"
              />
              <StatCard
                icon={CheckCircle2}
                label="Quizzes Submitted"
                value={stats?.submittedQuizzes ?? 0}
                tone="bg-emerald-50 text-emerald-600"
              />
              <StatCard
                icon={Clock3}
                label="Quizzes Pending"
                value={stats?.pendingQuizzes ?? 0}
                tone="bg-amber-50 text-amber-600"
              />
              <StatCard
                icon={Layers3}
                label="Activity"
                value={`${stats?.activityPercentage ?? 0}%`}
                tone="bg-indigo-50 text-indigo-600"
              />
            </div>

            {/* CHART ROW */}
            <div className="mt-6 grid gap-5 lg:grid-cols-3">
              {/* QUESTIONS BY TECHNOLOGY */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Questions by Technology
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Total questions available per technology.
                </p>

                {byTechnology.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">
                    No quizzes yet.
                  </p>
                ) : (
                  <div className="mt-6 space-y-4">
                    {byTechnology.map((item) => (
                      <div key={item.technology}>
                        <div className="mb-1.5 flex items-center justify-between text-sm">
                          <span className="font-semibold text-slate-700">
                            {item.technology}
                          </span>
                          <span className="font-bold text-slate-900">
                            {item.count}
                          </span>
                        </div>

                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500"
                            style={{
                              width: `${Math.round(
                                (item.count / maxTechCount) * 100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* QUIZZES BY DIFFICULTY */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="text-lg font-bold text-slate-900">
                  Quizzes by Level
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Distribution across difficulty levels.
                </p>

                <div className="mt-6 space-y-4">
                  {[
                    ["Basic", byLevel.basic, levelColors.basic],
                    ["Intermediate", byLevel.intermediate, levelColors.intermediate],
                    ["Advanced", byLevel.advanced, levelColors.advanced],
                  ].map(([label, count, color]) => (
                    <div key={label}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="font-semibold text-slate-700">
                          {label}
                        </span>
                        <span className="font-bold text-slate-900">
                          {count}
                        </span>
                      </div>

                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${color}`}
                          style={{
                            width: `${Math.round(
                              (count / totalLevel) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <p className="mt-6 text-xs font-medium text-slate-500">
                  {quizzes.length} quiz{quizzes.length === 1 ? "" : "zes"} total
                </p>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default AnalyticsPage;
