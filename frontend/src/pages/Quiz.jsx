import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useAuth,
  useUser,
  SignInButton,
} from "@clerk/react";

import { useNavigate } from "react-router-dom";

import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Code2,
  FileCode2,
  Layers3,
  Play,
  RotateCcw,
  Sparkles,
  Clock3,
  Trophy,
  AlertTriangle,
} from "lucide-react";

import { apiRequest } from "../services/api";

import Question from "../components/Question";
import Navbar from "../components/Navbar";

const STORAGE_KEY = "techQuizPendingAttempt";

// A single physical action (tab switch) can fire both `blur` and
// `visibilitychange`. Events inside this window are collapsed into one
// violation so a single switch is never double-counted.
const VIOLATION_DEDUP_MS = 1200;

const Quiz = () => {
  const { getToken } = useAuth();

  const { isLoaded, isSignedIn, user } = useUser();

  const navigate = useNavigate();

  // Only treat an actual profile name as a full name. If Clerk has no name,
  // ask the signed-in user instead of silently using an email handle.
  const clerkName = (
    user?.fullName ||
    `${user?.firstName || ""} ${user?.lastName || ""}`.trim()
  ).trim();

  const [quizzes, setQuizzes] = useState([]);

  const [quiz, setQuiz] = useState(null);

  const [playerName, setPlayerName] = useState("");

  // Name saved on the student's profile (from registration). Used as a
  // fallback when Clerk has no usable name, so returning users never have to
  // retype it.
  const [profileName, setProfileName] = useState("");

  const [nameSubmitted, setNameSubmitted] = useState(false);

  const [currentQuestion, setCurrentQuestion] = useState(0);

  const [answers, setAnswers] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [attemptId, setAttemptId] = useState(null);

  const [resumeAvailable, setResumeAvailable] =
    useState(false);

  const [startingAttempt, setStartingAttempt] =
    useState(false);

  const [deadline, setDeadline] = useState(null);

  const [timeRemaining, setTimeRemaining] = useState(null);

  const attemptStartedRef = useRef(false);

  const autoSubmitRef = useRef(false);

  const deadlineRef = useRef(null);

  // ---- Anti-cheating monitoring state ----
  const [violationCount, setViolationCount] = useState(0);
  const [violationWarning, setViolationWarning] = useState(null);

  const violationCountRef = useRef(0);
  const cheatingEventsRef = useRef([]);
  const lastViolationAtRef = useRef(0);
  const submitTriggeredRef = useRef(false);

  // Always-current snapshot used by the (stable) event handlers and the
  // auto-submit navigation so it never reads stale state.
  const answersRef = useRef([]);
  const playerNameRef = useRef("");
  const quizRef = useRef(null);
  const attemptIdRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  useEffect(() => {
    quizRef.current = quiz;
  }, [quiz]);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  // Single navigation path to the Result page — used by the timer and by the
  // anti-cheat auto-submit. Guarded so an attempt is submitted exactly once.
  const goToSubmit = useCallback(
    (reason, extra = {}) => {
      if (submitTriggeredRef.current) return;
      submitTriggeredRef.current = true;
      autoSubmitRef.current = true;

      navigate("/result", {
        state: {
          quiz: quizRef.current,
          answers: answersRef.current,
          playerName: playerNameRef.current,
          attemptId: attemptIdRef.current,
          submissionType: reason,
          cheatingEvents: cheatingEventsRef.current,
          ...extra,
        },
      });
    },
    [navigate]
  );

  // ========================================
  // LOAD QUIZZES
  // ========================================

  useEffect(() => {
    const loadQuizzes = async () => {
      try {
        const token = await getToken();

        const data = await apiRequest(
          "/admin/public-quizzes",
          "GET",
          null,
          token
        );

        console.log("FULL API RESPONSE:", data);

        const availableQuizzes =
          data.quizzes || [];

        console.log(
          "AVAILABLE QUIZZES:",
          availableQuizzes
        );

        if (availableQuizzes.length === 0) {
          setError(
            "No quiz available right now."
          );

          return;
        }

        setQuizzes(availableQuizzes);
      } catch (err) {
        console.error("QUIZ ERROR:", err);

        setError(
          err.message ||
            "Failed to load quizzes"
        );
      } finally {
        setLoading(false);
      }
    };

    loadQuizzes();
  }, [getToken]);

  // ========================================
  // CHECK FOR SAVED QUIZ
  // ========================================

  useEffect(() => {
    if (!isSignedIn) return;

    const savedAttempt =
      localStorage.getItem(STORAGE_KEY);

    if (savedAttempt) {
      try {
        const parsed =
          JSON.parse(savedAttempt);

        if (
          parsed.quiz &&
          parsed.attemptId
        ) {
          setResumeAvailable(true);
        }
      } catch (err) {
        console.error(
          "INVALID SAVED ATTEMPT:",
          err
        );

        localStorage.removeItem(
          STORAGE_KEY
        );
      }
    }
  }, [isSignedIn]);

  // ========================================
  // LOAD PROFILE NAME (fallback when Clerk has none)
  // ========================================

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let cancelled = false;

    const loadProfileName = async () => {
      try {
        const token = await getToken();

        const data = await apiRequest(
          "/users/me",
          "GET",
          null,
          token
        );

        if (!cancelled && data?.profile?.fullName) {
          setProfileName(data.profile.fullName);
        }
      } catch (err) {
        console.error("PROFILE NAME ERROR:", err);
      }
    };

    loadProfileName();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken]);

  // ========================================
  // AUTO-FILL PLAYER NAME
  // ========================================

  // Signed-in users already have a name (Clerk, or their saved profile), so
  // skip the name screen for them. It is only kept when no usable name exists,
  // or when there is a saved attempt to resume (so that option stays reachable).
  const resolvedName = (clerkName || profileName || "").trim();

  useEffect(() => {
    if (!isLoaded || !isSignedIn || nameSubmitted) return;

    if (!resolvedName) return;

    setPlayerName((prev) => prev || resolvedName);

    let hasSavedAttempt = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        hasSavedAttempt = Boolean(
          parsed?.quiz && parsed?.attemptId
        );
      }
    } catch {
      hasSavedAttempt = false;
    }

    if (!hasSavedAttempt) {
      setNameSubmitted(true);
    }
  }, [isLoaded, isSignedIn, resolvedName, nameSubmitted]);

  // ========================================
  // SMART QUIZ TIMER
  // ========================================

  useEffect(() => {
    if (!quiz || !deadline || !attemptId) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeRemaining(remaining);

      if (remaining <= 0) {
        goToSubmit("time_expired", { timedOut: true });
      }
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);
    return () => clearInterval(timerId);
  }, [quiz, deadline, attemptId, goToSubmit]);

  // ========================================
  // ANTI-CHEATING MONITORING
  // ========================================

  useEffect(() => {
    const antiCheating = quiz?.settings?.antiCheating;

    // Monitoring is opt-in per quiz and only runs while an attempt is active.
    if (!quiz || !attemptId || !antiCheating?.enabled) return;

    const maxViolations = Math.max(1, Number(antiCheating.maxViolations) || 3);

    const recordViolation = (eventType) => {
      if (submitTriggeredRef.current) return;

      const now = Date.now();
      if (now - lastViolationAtRef.current < VIOLATION_DEDUP_MS) return;
      lastViolationAtRef.current = now;

      violationCountRef.current += 1;
      const count = violationCountRef.current;
      cheatingEventsRef.current = [
        ...cheatingEventsRef.current,
        { eventType, timestamp: new Date().toISOString() },
      ];
      setViolationCount(count);

      const remaining = Math.max(0, maxViolations - count);

      if (count >= maxViolations && antiCheating.autoSubmitOnLimit !== false) {
        setViolationWarning(null);
        goToSubmit("cheating_auto_submit", { cheatingAutoSubmit: true });
        return;
      }

      if (antiCheating.warningEnabled !== false) {
        setViolationWarning({ count, remaining, eventType });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) recordViolation("tab_switch");
    };

    const handleBlur = () => recordViolation("window_blur");

    const handleFullscreenChange = () => {
      if (antiCheating.fullscreenRequired && !document.fullscreenElement) {
        recordViolation("fullscreen_exit");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [quiz, attemptId, goToSubmit]);

  const formatTime = (seconds) => {
    const safeSeconds = Math.max(0, seconds || 0);
    const minutes = Math.floor(safeSeconds / 60);
    const remainingSeconds = safeSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  };

  // ========================================
  // NAME SUBMIT
  // ========================================

  const handleNameSubmit = () => {
    const trimmedName =
      playerName.trim();

    if (!trimmedName) {
      alert(
        "Please enter your name before starting the quiz."
      );

      return;
    }

    setPlayerName(trimmedName);

    setNameSubmitted(true);
  };

  // ========================================
  // SELECT QUIZ
  // ========================================

  const handleSelectQuiz = async (
    selectedQuiz
  ) => {
    console.log(
      "SELECTED QUIZ:",
      selectedQuiz
    );

    if (startingAttempt) return;

    // Reset any previous attempt state before creating a new one.
    setCurrentQuestion(0);
    setAnswers([]);
    setAttemptId(null);
    setDeadline(null);
    deadlineRef.current = null;
    setTimeRemaining(null);
    autoSubmitRef.current = false;
    submitTriggeredRef.current = false;

    // Reset anti-cheating counters for the new attempt.
    violationCountRef.current = 0;
    cheatingEventsRef.current = [];
    lastViolationAtRef.current = 0;
    setViolationCount(0);
    setViolationWarning(null);

    attemptStartedRef.current = false;

    // The server creates the attempt (with its randomised question + option
    // order) first. We only reveal the questions once that order is fixed, so
    // the sequence never flickers or reshuffles on screen.
    const attempt = await createPendingAttempt(selectedQuiz);

    if (!attempt) return; // error already surfaced to the user

    setQuiz({
      ...selectedQuiz,
      questions: attempt.questions,
    });
  };

  // ========================================
  // START PENDING ATTEMPT
  // ========================================

  const createPendingAttempt = async (
    selectedQuiz
  ) => {
    if (
      attemptStartedRef.current ||
      startingAttempt
    ) {
      return null;
    }

    try {
      setStartingAttempt(true);

      const token = await getToken();

      const data = await apiRequest(
        "/results/start-attempt",
        "POST",
        {
          playerName,
          quizId: selectedQuiz._id,
        },
        token
      );

      const newAttemptId =
        data?.result?._id;

      const serverQuestions = Array.isArray(
        data?.result?.questions
      )
        ? data.result.questions
        : null;

      const serverExpiry = data?.result?.expiresAt
        ? new Date(data.result.expiresAt).getTime()
        : Date.now() + (Number(selectedQuiz.timeLimit || 30) * 60 * 1000);

      if (
        !newAttemptId ||
        !serverQuestions ||
        serverQuestions.length === 0
      ) {
        throw new Error(
          "Attempt was not initialised"
        );
      }

      attemptStartedRef.current = true;

      setAttemptId(newAttemptId);
      deadlineRef.current = serverExpiry;
      setDeadline(serverExpiry);
      setTimeRemaining(Math.max(0, Math.ceil((serverExpiry - Date.now()) / 1000)));

      // Persist the server-authoritative (randomised) question order so a
      // refresh or reconnect resumes the exact same sequence.
      const activeQuiz = {
        ...selectedQuiz,
        questions: serverQuestions,
      };

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          attemptId: newAttemptId,
          quiz: activeQuiz,
          answers: [],
          currentQuestion: 0,
          playerName,
          deadline: serverExpiry,
          cheatingEvents: cheatingEventsRef.current,
          savedAt: new Date().toISOString(),
        })
      );
      setResumeAvailable(true);

      return {
        attemptId: newAttemptId,
        questions: serverQuestions,
        expiresAt: serverExpiry,
      };
    } catch (err) {
      console.error(
        "START ATTEMPT ERROR:",
        err
      );

      alert(
        "Unable to start quiz. Please try again."
      );

      return null;
    } finally {
      setStartingAttempt(false);
    }
  };

  // ========================================
  // ANSWER SELECT
  // ========================================

  const handleAnswer = async (
    answer
  ) => {
    const updatedAnswers = [
      ...answers,
    ];

    updatedAnswers[currentQuestion] =
      answer;

    setAnswers(updatedAnswers);

    let currentAttemptId =
      attemptId;

    if (!currentAttemptId) {
      const createdAttempt =
        await createPendingAttempt(
          quiz
        );

      currentAttemptId =
        createdAttempt?.attemptId ||
        null;

      if (createdAttempt?.questions) {
        setQuiz((prev) =>
          prev
            ? {
                ...prev,
                questions:
                  createdAttempt.questions,
              }
            : prev
        );
      }
    }

    if (currentAttemptId) {
      const progress = {
        attemptId:
          currentAttemptId,

        quiz,

        answers:
          updatedAnswers,

        currentQuestion,

        playerName,

        deadline: deadlineRef.current,

        cheatingEvents: cheatingEventsRef.current,

        savedAt:
          new Date().toISOString(),
      };

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(progress)
      );

      setResumeAvailable(true);
    }

    console.log(
      "SELECTED ANSWER:",
      answer
    );
  };

  // ========================================
  // NEXT QUESTION
  // ========================================

  const handleNext = () => {
    if (
      currentQuestion <
      quiz.questions.length - 1
    ) {
      const nextQuestion =
        currentQuestion + 1;

      setCurrentQuestion(
        nextQuestion
      );

      if (attemptId) {
        const progress = {
          attemptId,
          quiz,
          answers,
          currentQuestion:
            nextQuestion,
          playerName,
          deadline: deadlineRef.current,

          cheatingEvents: cheatingEventsRef.current,

          savedAt:
            new Date().toISOString(),
        };

        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(progress)
        );
      }
    } else {
      // Claim the single submission slot before navigating, so a blur/focus
      // change fired at the same moment cannot trigger a competing auto-submit.
      submitTriggeredRef.current = true;

      navigate("/result", {
        state: {
          quiz,
          answers,
          playerName,
          attemptId,
        },
      });
    }
  };

  // ========================================
  // RESUME QUIZ
  // ========================================

  const handleResumeQuiz = async () => {
    try {
      const savedAttempt =
        localStorage.getItem(
          STORAGE_KEY
        );

      if (!savedAttempt) {
        setResumeAvailable(false);
        return;
      }

      const parsed =
        JSON.parse(savedAttempt);

      if (
        !parsed.quiz ||
        !parsed.attemptId
      ) {
        localStorage.removeItem(
          STORAGE_KEY
        );

        setResumeAvailable(false);

        return;
      }

      let resolvedQuiz = parsed.quiz;

      let savedDeadline = parsed.deadline
        ? Number(parsed.deadline)
        : Date.now() + (Number(parsed.quiz.timeLimit || 30) * 60 * 1000);

      // Prefer the server's persisted attempt: it already holds the randomised
      // question + option order, so refreshing or reconnecting resumes the very
      // same sequence instead of reshuffling it.
      try {
        const token = await getToken();

        const data = await apiRequest(
          `/results/attempt/${parsed.attemptId}`,
          "GET",
          null,
          token
        );

        const attempt = data?.attempt;

        if (attempt?.status === "submitted") {
          localStorage.removeItem(STORAGE_KEY);
          setResumeAvailable(false);
          return;
        }

        if (
          Array.isArray(attempt?.questions) &&
          attempt.questions.length > 0
        ) {
          resolvedQuiz = {
            ...parsed.quiz,
            questions: attempt.questions,
          };
        }

        if (attempt?.expiresAt) {
          savedDeadline = new Date(attempt.expiresAt).getTime();
        }
      } catch (err) {
        // Network issue: fall back to the locally saved (already shuffled) copy.
        console.warn(
          "ATTEMPT RESUME FALLBACK:",
          err
        );
      }

      setPlayerName(
        parsed.playerName || ""
      );

      setQuiz(resolvedQuiz);

      setAnswers(
        parsed.answers || []
      );

      setCurrentQuestion(
        parsed.currentQuestion || 0
      );

      setAttemptId(
        parsed.attemptId
      );

      deadlineRef.current = savedDeadline;
      setDeadline(savedDeadline);
      setTimeRemaining(Math.max(0, Math.ceil((savedDeadline - Date.now()) / 1000)));
      autoSubmitRef.current = false;
      submitTriggeredRef.current = false;

      // Restore any violations already recorded for this attempt.
      const restoredEvents = Array.isArray(parsed.cheatingEvents)
        ? parsed.cheatingEvents
        : [];
      cheatingEventsRef.current = restoredEvents;
      violationCountRef.current = restoredEvents.length;
      lastViolationAtRef.current = 0;
      setViolationCount(restoredEvents.length);
      setViolationWarning(null);

      attemptStartedRef.current =
        true;

      setNameSubmitted(true);

      setResumeAvailable(false);
    } catch (err) {
      console.error(
        "RESUME ERROR:",
        err
      );

      localStorage.removeItem(
        STORAGE_KEY
      );

      setResumeAvailable(false);
    }
  };

  // ========================================
  // TECHNOLOGY ICON
  // ========================================

  const getTechnologyIcon = (
    technology
  ) => {
    const tech =
      technology
        ?.toLowerCase()
        ?.trim();

    if (
      tech === "java" ||
      tech === "javascript" ||
      tech === "python"
    ) {
      return Code2;
    }

    if (
      tech === "html" ||
      tech === "css"
    ) {
      return FileCode2;
    }

    return Brain;
  };

  // ========================================
  // DIFFICULTY STYLE
  // ========================================

  const getDifficultyStyle = (
    level
  ) => {
    const normalizedLevel =
      level
        ?.toLowerCase()
        ?.trim();

    if (
      normalizedLevel ===
      "advanced"
    ) {
      return {
        badge:
          "bg-red-50 text-red-600 border-red-100",
        dot: "bg-red-500",
      };
    }

    if (
      normalizedLevel ===
      "intermediate"
    ) {
      return {
        badge:
          "bg-amber-50 text-amber-600 border-amber-100",
        dot: "bg-amber-500",
      };
    }

    return {
      badge:
        "bg-emerald-50 text-emerald-600 border-emerald-100",
      dot: "bg-emerald-500",
    };
  };

  // ========================================
  // AUTH GUARD
  // ========================================

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">
          Loading...
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <div className="flex min-h-[80vh] flex-col items-center justify-center px-4 text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
            <Brain size={30} />
          </div>

          <h2 className="text-2xl font-bold text-slate-900">
            Login Required
          </h2>

          <p className="mt-2 max-w-md text-slate-500">
            Please sign in before starting
            the quiz.
          </p>

          <SignInButton mode="modal">
            <button className="mt-6 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700">
              Login
            </button>
          </SignInButton>
        </div>
      </div>
    );
  }

  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <div className="flex min-h-[80vh] flex-col items-center justify-center">
          <div className="h-11 w-11 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />

          <p className="mt-4 text-sm font-medium text-slate-500">
            Loading available quizzes...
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

        <div className="flex min-h-[80vh] flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-500">
            <Brain size={30} />
          </div>

          <h2 className="text-xl font-bold text-slate-900">
            {error}
          </h2>

          <button
            onClick={() =>
              navigate("/")
            }
            className="rounded-xl bg-indigo-600 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-700"
          >
            Go Home
          </button>
        </div>
      </div>
    );
  }

  // ========================================
  // NAME SCREEN
  // ========================================

  if (!nameSubmitted) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <div className="flex min-h-[80vh] items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-lg shadow-slate-200/60 sm:p-9">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
              <Sparkles size={26} />
            </div>

            <h1 className="mt-5 text-center text-2xl font-bold text-slate-900 sm:text-3xl">
              Ready for the challenge?
            </h1>

            <p className="mt-2 text-center text-sm leading-6 text-slate-500">
              Enter your name to begin your
              quiz journey.
            </p>

            <div className="mt-7">
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Your Name
              </label>

              <input
                type="text"
                value={playerName}
                onChange={(e) =>
                  setPlayerName(
                    e.target.value
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleNameSubmit();
                  }
                }}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />

              <button
                onClick={
                  handleNameSubmit
                }
                className="group mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 font-semibold text-white shadow-md shadow-indigo-200 transition-all hover:-translate-y-0.5 hover:shadow-lg"
              >
                Continue to Quiz
                <ArrowRight
                  size={18}
                  className="transition-transform group-hover:translate-x-1"
                />
              </button>

              {resumeAvailable && (
                <button
                  onClick={
                    handleResumeQuiz
                  }
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 font-semibold text-indigo-600 transition hover:bg-indigo-100"
                >
                  <RotateCcw size={17} />
                  Resume Previous Quiz
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ========================================
  // QUIZ SELECTION SCREEN
  // ========================================

  if (!quiz) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />

        <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 lg:px-10 lg:py-14">

          {/* Header */}
          <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">

            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 shadow-sm">
                <Sparkles size={14} />
                Quiz Library
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Choose Your Quiz
              </h1>

              <p className="mt-2 text-slate-500">
                Welcome,{" "}
                <span className="font-semibold text-indigo-600">
                  {playerName}
                </span>
                . Pick a technology and
                test your skills.
              </p>
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Trophy
                size={18}
                className="text-amber-500"
              />

              <span>
                {quizzes.length}{" "}
                {quizzes.length === 1
                  ? "quiz"
                  : "quizzes"}{" "}
                available
              </span>
            </div>

          </div>

          {/* Quiz Cards */}
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">

            {quizzes.map((item) => {
              const Icon =
                getTechnologyIcon(
                  item.technology
                );

              const difficulty =
                getDifficultyStyle(
                  item.level
                );

              const questionCount =
                item.questions
                  ?.length || 0;

              return (
                <div
                  key={item._id}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-100/50"
                >
                  {/* Card top */}
                  <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 p-6">

                    <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-indigo-500/20 blur-2xl" />

                    <div className="relative flex items-start justify-between gap-4">

                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-white ring-1 ring-white/10">
                        <Icon size={25} />
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${difficulty.badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${difficulty.dot}`}
                        />

                        {item.level}
                      </span>
                    </div>

                    <div className="relative mt-6">
                      <h2 className="text-2xl font-bold capitalize text-white">
                        {item.technology}
                        {" Quiz"}
                      </h2>

                      <p className="mt-1 text-sm text-indigo-200">
                        Technical Knowledge
                      </p>
                    </div>
                  </div>

                  {/* Card content */}
                  <div className="flex flex-1 flex-col p-6">

                    <div className="grid grid-cols-2 gap-3">

                      <div className="rounded-xl bg-slate-50 p-3.5">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Brain size={16} />

                          <span className="text-xs font-medium">
                            Questions
                          </span>
                        </div>

                        <p className="mt-1 text-lg font-bold text-slate-900">
                          {questionCount}
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 p-3.5">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Clock3 size={16} />

                          <span className="text-xs font-medium">
                            Time Limit
                          </span>
                        </div>

                        <p className="mt-1 text-lg font-bold text-slate-900">
                          {item.timeLimit || 30} min
                        </p>
                      </div>

                    </div>

                    <div className="mt-5 flex items-center gap-2 text-sm text-slate-500">
                      <CheckCircle2
                        size={17}
                        className="text-emerald-500"
                      />

                      <span>
                        Instant performance
                        tracking
                      </span>
                    </div>

                    <button
                      onClick={() =>
                        handleSelectQuiz(
                          item
                        )
                      }
                      disabled={
                        startingAttempt
                      }
                      className="group/btn mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 font-semibold text-white shadow-md shadow-indigo-100 transition-all hover:bg-indigo-700 hover:shadow-lg disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                    >
                      <Play
                        size={17}
                        fill="currentColor"
                      />

                      {startingAttempt
                        ? "Preparing..."
                        : `Start ${item.technology} Quiz`}

                      {!startingAttempt && (
                        <ArrowRight
                          size={17}
                          className="transition-transform group-hover/btn:translate-x-1"
                        />
                      )}
                    </button>

                  </div>
                </div>
              );
            })}

          </div>
        </main>
      </div>
    );
  }

  // ========================================
  // QUIZ QUESTIONS SCREEN
  // ========================================

  const question =
    quiz.questions[currentQuestion];

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">

        <div className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {quiz.technology} Quiz
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                Question{" "}
                {currentQuestion + 1} of{" "}
                {quiz.questions.length}
              </p>

              <p className="mt-1 text-sm font-medium text-indigo-600">
                Player: {playerName}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2 self-start sm:self-auto">
              <div className="flex items-center gap-2 rounded-full bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-600">
                <Layers3 size={16} />
                {quiz.level}
              </div>

              <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold tabular-nums ${timeRemaining <= 60 ? "bg-red-100 text-red-700 animate-pulse" : "bg-emerald-50 text-emerald-700"}`}>
                <Clock3 size={17} />
                {timeRemaining !== null ? formatTime(timeRemaining) : formatTime(Number(quiz.timeLimit || 30) * 60)}
              </div>
            </div>

          </div>

          {/* Progress */}
          <div className="mt-5">
            <div className="mb-2 flex justify-between text-xs font-medium text-slate-500">
              <span>Progress</span>

              <span>
                {Math.round(
                  ((currentQuestion + 1) /
                    quiz.questions.length) *
                    100
                )}
                %
              </span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                style={{
                  width: `${
                    ((currentQuestion + 1) /
                      quiz.questions
                        .length) *
                    100
                  }%`,
                }}
              />
            </div>
          </div>

          {quiz.settings?.antiCheating?.enabled && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-700">
              <AlertTriangle size={15} />
              <span>
                Monitoring enabled · Violations: {violationCount} /{" "}
                {quiz.settings.antiCheating.maxViolations || 3}
              </span>
            </div>
          )}

        </div>

        <Question
          question={question}
          selectedAnswer={
            answers[currentQuestion]
          }
          onAnswer={handleAnswer}
        />

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-between">

          <button
            onClick={() => {
              setQuiz(null);
              setAttemptId(null);
              setDeadline(null);
              deadlineRef.current = null;
              setTimeRemaining(null);
              autoSubmitRef.current = false;
              submitTriggeredRef.current = false;
              violationCountRef.current = 0;
              cheatingEventsRef.current = [];
              lastViolationAtRef.current = 0;
              setViolationCount(0);
              setViolationWarning(null);
              attemptStartedRef.current = false;
              localStorage.removeItem(STORAGE_KEY);
              setResumeAvailable(false);
            }}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 font-semibold text-slate-600 transition hover:bg-slate-100"
          >
            Change Quiz
          </button>

          <button
            onClick={handleNext}
            disabled={
              !answers[currentQuestion] ||
              !attemptId ||
              startingAttempt
            }
            className="rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white shadow-md shadow-indigo-100 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            {currentQuestion ===
            quiz.questions.length - 1
              ? "Finish Quiz"
              : "Next Question"}
          </button>

        </div>

        {attemptId && (
          <p className="mt-5 text-center text-xs text-slate-400">
            Your progress is automatically
            saved.
          </p>
        )}

      </div>

      {violationWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-2xl sm:p-7">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
              <AlertTriangle size={28} />
            </div>

            <h2 className="mt-4 text-center text-xl font-bold text-slate-900">
              Suspicious Activity Detected
            </h2>

            <p className="mt-2 text-center text-sm leading-6 text-slate-600">
              Switching tabs, leaving the quiz window or exiting fullscreen is
              being monitored during this quiz.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-red-50 p-4 text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-red-500">
                  Violations
                </p>
                <p className="mt-1 text-2xl font-extrabold text-red-600">
                  {violationWarning.count}
                </p>
              </div>

              <div className="rounded-xl bg-emerald-50 p-4 text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
                  Remaining
                </p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                  {violationWarning.remaining}
                </p>
              </div>
            </div>

            <p className="mt-4 text-center text-xs text-slate-500">
              Reaching the allowed limit will automatically submit your quiz.
            </p>

            <button
              onClick={() => setViolationWarning(null)}
              className="mt-5 w-full rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white shadow-md shadow-indigo-100 transition hover:bg-indigo-700"
            >
              I Understand, Continue
            </button>

          </div>
        </div>
      )}
    </div>
  );
};

export default Quiz;
