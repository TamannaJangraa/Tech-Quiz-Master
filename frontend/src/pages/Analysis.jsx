import React, { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  Target,
  Trophy,
  Gauge,
  TrendingUp,
  TrendingDown,
  Minus,
  Lightbulb,
  AlertTriangle,
  CheckCircle,
  ArrowRight,
  Rocket,
  XCircle,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { apiRequest } from "../services/api";
import Navbar from "../components/Navbar";

// ========================================
// TREND BADGE
// ========================================

const TrendBadge = ({ direction, delta }) => {
  const config = {
    improving: {
      icon: TrendingUp,
      text: "Improving",
      className: "bg-emerald-50 text-emerald-600",
    },
    declining: {
      icon: TrendingDown,
      text: "Needs attention",
      className: "bg-red-50 text-red-600",
    },
    stable: {
      icon: Minus,
      text: "Stable",
      className: "bg-slate-100 text-slate-600",
    },
  };

  const current = config[direction] || config.stable;
  const Icon = current.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${current.className}`}
    >
      <Icon size={14} />
      {current.text}
      {delta !== 0 && (
        <span className="font-semibold">
          ({delta > 0 ? "+" : ""}
          {delta}%)
        </span>
      )}
    </span>
  );
};

// ========================================
// PERFORMANCE TREND CHART (CSS based)
// ========================================

const TrendChart = ({ trend }) => {
  const max = 100;

  return (
    <div className="mt-6">
      <div className="-mx-1 flex items-end gap-2 overflow-x-auto px-1 pb-2 sm:gap-3">
        {trend.map((point) => {
          const height = Math.max(
            5,
            Math.round((point.percentage / max) * 100)
          );

          const barColor =
            point.percentage >= 70
              ? "from-emerald-500 to-emerald-400"
              : point.percentage >= 40
                ? "from-indigo-500 to-violet-500"
                : "from-red-500 to-orange-400";

          return (
            <div
              key={point.index}
              className="flex w-11 shrink-0 flex-col items-center gap-2 sm:w-14"
              title={`Attempt #${point.index}: ${point.percentage}% (${point.technology} • ${point.level})`}
            >
              <span className="text-[11px] font-semibold text-slate-500">
                {point.percentage}%
              </span>

              <div className="flex h-36 w-full items-end overflow-hidden rounded-lg bg-slate-50 sm:h-44">
                <div
                  className={`w-full rounded-lg bg-gradient-to-t ${barColor} transition-all`}
                  style={{ height: `${height}%` }}
                />
              </div>

              <span className="text-[11px] font-medium text-slate-400">
                #{point.index}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ========================================
// ACCURACY BAR
// ========================================

const AccuracyBar = ({ value, tone = "indigo" }) => {
  const toneClass = {
    emerald: "from-emerald-500 to-emerald-400",
    red: "from-red-500 to-orange-400",
    indigo: "from-indigo-500 to-violet-500",
  }[tone];

  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full bg-gradient-to-r ${toneClass} transition-all`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
};

// ========================================
// ANALYSIS PAGE
// ========================================

const Analysis = () => {
  const { getToken } = useAuth();
  const navigate = useNavigate();

  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadAnalysis = async () => {
      try {
        const token = await getToken();

        const data = await apiRequest(
          "/results/analysis",
          "GET",
          null,
          token
        );

        setAnalysis(data.analysis);
      } catch (err) {
        console.error("ANALYSIS ERROR:", err);

        setError(err.message || "Failed to load analysis");
      } finally {
        setLoading(false);
      }
    };

    loadAnalysis();
  }, [getToken]);

  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <div className="flex min-h-[75vh] flex-col items-center justify-center">
          <div className="h-11 w-11 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />

          <p className="mt-4 text-sm font-medium text-slate-500">
            Analyzing your performance...
          </p>
        </div>
      </div>
    );
  }

  // ========================================
  // ERROR
  // ========================================

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <div className="flex min-h-[75vh] flex-col items-center justify-center px-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
            <XCircle size={28} />
          </div>

          <p className="mt-4 font-semibold text-red-600">{error}</p>

          <button
            onClick={() => navigate("/")}
            className="mt-5 flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700"
          >
            Go Home
            <ArrowRight size={17} />
          </button>
        </div>
      </div>
    );
  }

  const overall = analysis?.overall || {};
  const trend = analysis?.trend || [];
  const topics = analysis?.topics || [];
  const strengths = analysis?.strengths || [];
  const weaknesses = analysis?.weaknesses || [];
  const recommendations = analysis?.recommendations || [];
  const recommendedQuizzes = analysis?.recommendedQuizzes || [];

  // ========================================
  // EMPTY STATE
  // ========================================

  if (!overall.totalAttempts) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 shadow-sm">
            <Sparkles size={14} />
            Personalized Insights
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Performance Analysis
          </h1>

          <div className="mt-8 rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Rocket size={30} />
            </div>

            <h2 className="mt-5 text-xl font-bold text-slate-900">
              Your journey starts here
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              Once you complete a quiz, we'll analyze your strengths, spot
              weak topics, and recommend exactly what to practise next.
            </p>

            <button
              onClick={() => navigate("/quiz")}
              className="mt-6 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white shadow-md shadow-indigo-100 transition hover:bg-indigo-700"
            >
              Take Your First Quiz
            </button>
          </div>
        </main>
      </div>
    );
  }

  // ========================================
  // MAIN UI
  // ========================================

  const statCards = [
    {
      label: "Total Attempts",
      value: overall.totalAttempts,
      icon: BarChart3,
      accent: "bg-indigo-50 text-indigo-600",
      valueClass: "text-slate-900",
    },
    {
      label: "Average Score",
      value: `${overall.averageScore}%`,
      icon: Gauge,
      accent: "bg-violet-50 text-violet-600",
      valueClass: "text-violet-600",
    },
    {
      label: "Overall Accuracy",
      value: `${overall.overallAccuracy}%`,
      icon: Target,
      accent: "bg-sky-50 text-sky-600",
      valueClass: "text-sky-600",
    },
    {
      label: "Best Score",
      value: `${overall.bestScore}%`,
      icon: Trophy,
      accent: "bg-emerald-50 text-emerald-600",
      valueClass: "text-emerald-600",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 lg:px-10">
        {/* ================= HEADER ================= */}
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 shadow-sm">
              <Sparkles size={14} />
              Personalized Insights
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Performance Analysis
            </h1>

            <p className="mt-2 text-slate-500">
              A personalized breakdown of your strengths, weak topics, and what
              to practise next.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <TrendBadge
              direction={overall.trendDirection}
              delta={overall.trendDelta}
            />

            <button
              onClick={() => navigate("/my-results")}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:text-indigo-600"
            >
              My Results
              <ArrowRight size={17} />
            </button>
          </div>
        </div>

        {/* ================= OVERALL STATS ================= */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      {stat.label}
                    </p>

                    <p
                      className={`mt-2 text-3xl font-extrabold ${stat.valueClass}`}
                    >
                      {stat.value}
                    </p>
                  </div>

                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.accent}`}
                  >
                    <Icon size={22} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ================= TREND CHART ================= */}
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <TrendingUp size={18} />
              </div>

              <h2 className="text-lg font-bold text-slate-900">
                Performance Trend
              </h2>
            </div>

            <span className="text-sm text-slate-400">
              Recent vs. previous attempts
            </span>
          </div>

          {trend.length > 0 ? (
            <>
              <TrendChart trend={trend} />

              {trend.length < 2 && (
                <p className="mt-4 text-center text-xs text-slate-400">
                  Complete more quizzes to see your progress trend over time.
                </p>
              )}
            </>
          ) : (
            <p className="mt-6 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              Complete more quizzes to see your progress trend over time.
            </p>
          )}
        </div>

        {/* ================= STRENGTHS + WEAKNESSES ================= */}
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {/* STRENGTHS */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle size={18} />
              </div>

              <h2 className="text-lg font-bold text-slate-900">
                Your Strengths
              </h2>
            </div>

            {strengths.length > 0 ? (
              <div className="mt-5 space-y-4">
                {strengths.map((topic) => (
                  <div key={topic.technology}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="font-semibold capitalize text-slate-700">
                        {topic.technology}
                      </span>

                      <span className="font-bold text-emerald-600">
                        {topic.accuracy}%
                      </span>
                    </div>

                    <AccuracyBar
                      value={topic.accuracy}
                      tone="emerald"
                    />

                    <p className="mt-1 text-xs text-slate-400">
                      {topic.correct} / {topic.totalQuestions} correct across{" "}
                      {topic.attempts} attempt(s)
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                Keep practising — you're building up your strengths. Score 70%+
                in a topic to see it here.
              </p>
            )}
          </div>

          {/* WEAK TOPICS */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <AlertTriangle size={18} />
              </div>

              <h2 className="text-lg font-bold text-slate-900">
                Topics To Improve
              </h2>
            </div>

            {weaknesses.length > 0 ? (
              <div className="mt-5 space-y-4">
                {weaknesses.map((topic) => (
                  <div key={topic.technology}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="font-semibold capitalize text-slate-700">
                        {topic.technology}
                      </span>

                      <span className="font-bold text-red-500">
                        {topic.accuracy}%
                      </span>
                    </div>

                    <AccuracyBar value={topic.accuracy} tone="red" />

                    <p className="mt-1 text-xs text-slate-400">
                      {topic.correct} / {topic.totalQuestions} correct across{" "}
                      {topic.attempts} attempt(s)
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                No weak topics detected — great work! Keep practising to stay
                sharp.
              </p>
            )}
          </div>
        </div>

        {/* ================= RECOMMENDATIONS ================= */}
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Lightbulb size={18} />
            </div>

            <h2 className="text-lg font-bold text-slate-900">
              Recommended For You
            </h2>
          </div>

          {recommendations.length > 0 ? (
            <div className="mt-5 space-y-3">
              {recommendations.map((rec) => (
                <div
                  key={rec.technology}
                  className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm">
                    <BookOpen size={17} />
                  </div>

                  <p className="text-sm leading-6 text-slate-700">
                    {rec.message}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              You're performing well across all attempted topics. Try a new
              technology to expand your skills.
            </p>
          )}

          {/* RECOMMENDED QUIZZES */}
          {recommendedQuizzes.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-slate-600">
                Practise these quizzes next:
              </p>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {recommendedQuizzes.map((quiz) => (
                  <div
                    key={quiz._id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold capitalize text-slate-900">
                          {quiz.technology}
                        </h3>

                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-600">
                          {quiz.level}
                        </span>
                      </div>

                      <p className="mt-2 text-xs text-slate-500">
                        {quiz.totalQuestions} questions •{" "}
                        {quiz.timeLimit} min
                      </p>
                    </div>

                    <button
                      onClick={() => navigate("/quiz")}
                      className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                    >
                      Start Quiz
                      <ArrowRight size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Analysis;
