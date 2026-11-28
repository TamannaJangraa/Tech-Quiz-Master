// AIGenerator.jsx
import React, { useState } from "react";
import { useApi } from "../services/api/api.js";

import {
  Sparkles,
  Wand2,
  Loader2,
  AlertCircle,
  Trash2,
  Save,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Clock,
} from "lucide-react";

const levels = ["Basic", "Intermediate", "Advanced"];
const OPTION_KEYS = ["A", "B", "C", "D"];

const AIGenerator = () => {
  const { request } = useApi();

  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("Basic");
  const [count, setCount] = useState(5);
  const [timeLimit, setTimeLimit] = useState(15);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notConfigured, setNotConfigured] = useState(false);
  const [questions, setQuestions] = useState([]);

  // =========================================================
  // GENERATE
  // =========================================================
  const handleGenerate = async () => {
    const trimmedTopic = topic.trim();

    if (!trimmedTopic) {
      setError("Please enter a topic or technology.");
      return;
    }

    setGenerating(true);

    try {
      setError("");

      setNotConfigured(false);

      const data = await request("/admin/ai/generate", "POST", {
        technology: trimmedTopic,
        level,
        count: Number(count),
      });

      setQuestions(data.questions || []);
    } catch (err) {
      if (err.code === "AI_NOT_CONFIGURED") {
        setNotConfigured(true);
        setError("");
      } else {
        setError(err.message || "Failed to generate questions");
      }
    } finally {
      setGenerating(false);
    }
  };

  // =========================================================
  // EDIT HELPERS
  // =========================================================
  const updateQuestion = (index, patch) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q))
    );
  };

  const updateOption = (index, optionIndex, value) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q;

        const options = [...q.options];

        options[optionIndex] = value;

        return { ...q, options };
      })
    );
  };

  const removeQuestion = (index) => {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  // =========================================================
  // SAVE (reuses the existing /admin/upload-quiz endpoint)
  // =========================================================
  const validateBeforeSave = () => {
    if (!topic.trim()) return "Please enter a technology name.";
    if (questions.length === 0) return "Generate at least one question first.";
    if (!timeLimit || Number(timeLimit) < 1) return "Time limit must be at least 1 minute.";

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];

      if (!q.question?.trim()) return `Question ${i + 1} is missing text.`;
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        return `Question ${i + 1} must have exactly 4 options.`;
      }
      if (q.options.some((opt) => !opt?.trim())) {
        return `Question ${i + 1} has an empty option.`;
      }
      if (!OPTION_KEYS.includes(q.answerKey)) {
        return `Question ${i + 1} has an invalid correct answer.`;
      }
    }

    return "";
  };

  const handleSave = async () => {
    const validationMessage = validateBeforeSave();

    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    try {
      setSaving(true);
      setError("");

      await request("/admin/upload-quiz", "POST", {
        technology: topic.trim(),
        level,
        timeLimit: parseInt(timeLimit, 10),
        questions: questions.map((q) => ({
          question: q.question.trim(),
          options: q.options.map((opt) => opt.trim()),
          answerKey: q.answerKey,
          explanation: q.explanation || "",
        })),
        totalQuestions: questions.length,
      });

      setQuestions([]);

      // Surface success to the user without adding a second toast system.
      alert(
        `AI quiz "${topic.trim()} (${level})" saved with ${questions.length} questions.`
      );
    } catch (err) {
      setError(err.message || "Failed to save the generated quiz");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      {/* HEADER */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-violet-50 via-white to-indigo-50 px-5 py-6 sm:px-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-md shadow-violet-200">
              <Wand2 size={23} />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-violet-600">
                AI Assistant
              </p>

              <h2 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
                AI Quiz Generator
              </h2>

              <p className="mt-1 max-w-xl text-sm leading-6 text-slate-500">
                Generate questions with AI, review and edit them, then save as a
                regular quiz.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm">
            <Sparkles size={14} className="text-violet-500" />
            Powered by AI
          </div>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-7">
        {/* CONTROLS */}
        <div className="grid gap-5 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Topic / Technology
            </label>

            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. React Hooks, SQL Joins, Java OOP"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Difficulty
            </label>

            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100"
            >
              {levels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Questions
            </label>

            <input
              type="number"
              min={3}
              max={20}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Clock size={16} className="text-slate-400" />
              Time limit
            </label>

            <input
              type="number"
              min={1}
              value={timeLimit}
              onChange={(e) => setTimeLimit(e.target.value)}
              className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100"
            />

            <span className="text-sm text-slate-400">min</span>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-violet-200 transition-all hover:-translate-y-0.5 hover:bg-violet-700 hover:shadow-lg disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            {generating ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Wand2 size={18} />
                {questions.length > 0 ? "Regenerate" : "Generate Questions"}
              </>
            )}
          </button>
        </div>

        {/* SETUP MESSAGE */}
        {notConfigured && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-amber-600 shadow-sm">
              <KeyRound size={20} />
            </div>

            <div>
              <h3 className="font-bold text-amber-800">
                AI is not configured yet
              </h3>

              <p className="mt-1 text-sm leading-6 text-amber-700">
                Add <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">OPENAI_API_KEY</code>{" "}
                to your backend environment variables (and optionally{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">AI_MODEL</code> /{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">AI_BASE_URL</code>),
                then restart the server. The key stays on the backend and is
                never exposed to the browser.
              </p>
            </div>
          </div>
        )}

        {/* GENERIC ERROR */}
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            <AlertCircle size={17} />
            {error}
          </div>
        )}

        {/* GENERATED QUESTIONS */}
        {questions.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-bold text-slate-800">
                <CheckCircle2 size={18} className="text-emerald-500" />
                {questions.length} generated question
                {questions.length === 1 ? "" : "s"}
              </h3>

              <span className="text-xs text-slate-400">
                Edit any field before saving
              </span>
            </div>

            {questions.map((question, index) => (
              <div
                key={index}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5"
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-xs font-bold text-violet-600">
                    {index + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeQuestion(index)}
                    className="flex items-center gap-1.5 rounded-lg border border-red-100 bg-white px-3 py-1.5 text-xs font-bold text-red-500 transition hover:bg-red-50"
                  >
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>

                <textarea
                  value={question.question}
                  onChange={(e) =>
                    updateQuestion(index, { question: e.target.value })
                  }
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                />

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {question.options.map((option, optionIndex) => {
                    const letter = OPTION_KEYS[optionIndex];
                    const isCorrect = question.answerKey === letter;

                    return (
                      <label
                        key={optionIndex}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                          isCorrect
                            ? "border-emerald-200 bg-emerald-50"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`correct-${index}`}
                          checked={isCorrect}
                          onChange={() =>
                            updateQuestion(index, { answerKey: letter })
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />

                        <span className="text-xs font-bold text-slate-500">
                          {letter}.
                        </span>

                        <input
                          type="text"
                          value={option}
                          onChange={(e) =>
                            updateOption(index, optionIndex, e.target.value)
                          }
                          className="w-full bg-transparent text-sm text-slate-700 outline-none"
                        />
                      </label>
                    );
                  })}
                </div>

                <textarea
                  value={question.explanation || ""}
                  onChange={(e) =>
                    updateQuestion(index, { explanation: e.target.value })
                  }
                  rows={2}
                  placeholder="Explanation (shown after submission)"
                  className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                />
              </div>
            ))}

            {/* SAVE */}
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={() => setQuestions([])}
                disabled={saving}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Discard
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-200 transition-all hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
              >
                {saving ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save size={18} />
                    Save Quiz to Database
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* EMPTY GUIDE */}
        {questions.length === 0 && !generating && !notConfigured && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-600">
              <RefreshCw size={22} />
            </div>

            <p className="mt-3 text-sm text-slate-500">
              Enter a topic, choose a difficulty and the number of questions,
              then generate. You can edit or delete each question before saving.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AIGenerator;
