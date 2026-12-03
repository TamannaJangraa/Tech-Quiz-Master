import React, { useEffect, useState } from "react";
import {
  SignInButton,
  UserButton,
  useUser,
} from "@clerk/react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Trophy,
  BarChart3,
  Sparkles,
  Menu,
  X,
  ShieldCheck,
  GraduationCap,
} from "lucide-react";
import { useIsAdmin } from "../hooks/useIsAdmin.js";

const Navbar = () => {
  const { isSignedIn, isLoaded } = useUser();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);

  // The admin role is verified against the backend (MongoDB), never hardcoded
  // on the client. The backend stays the single source of truth — the navbar
  // only mirrors the result to render the switcher.
  const { isAdmin } = useIsAdmin();

  // If the user is already inside /admin/*, AdminRoute has already authorized
  // them server-side, so the switcher can show even while the role check is
  // still resolving (avoids hiding it during a transient 500 on /users/me).
  const inAdminPanel = location.pathname.startsWith("/admin");
  const showSwitcher = (isLoaded && isSignedIn && isAdmin) || inAdminPanel;

  // Inside the Admin Workspace the top navbar is reduced to branding, the
  // Student View switcher and the profile avatar. Every student navigation
  // link (My Results / Analysis / Leaderboard) is hidden here only — the
  // student navbar itself is untouched.
  const showStudentNav = !inAdminPanel;

  // A single switcher moves an admin between the student site and the panel.
  const handlePanelSwitch = () => {
    setMobileOpen(false);
    navigate(inAdminPanel ? "/" : "/admin");
  };

  const isActive = (path) => location.pathname === path;

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Close on resize to desktop and lock body scroll while open.
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 768) {
        setMobileOpen(false);
      }
    };

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  const goTo = (path) => {
    setMobileOpen(false);
    navigate(path);
  };

  // Signed-in navigation items (desktop + mobile share the same source).
  const navItems = [
    { label: "My Results", path: "/my-results", icon: BarChart3 },
    { label: "Analysis", path: "/analysis", icon: Sparkles },
    { label: "Leaderboard", path: "/leaderboard", icon: Trophy },
  ];

  const navLinkClass = (path) =>
    `group flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200 sm:px-4 ${
      isActive(path)
        ? "bg-indigo-50 text-indigo-600"
        : "text-slate-600 hover:bg-slate-50 hover:text-indigo-600"
    }`;

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md shadow-sm">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-4 sm:px-8 lg:px-10">

        {/* ================= LOGO / BRAND ================= */}
        <button
          onClick={() => goTo("/")}
          className="group flex min-w-0 items-center gap-3 text-left"
        >
          {/* Website Logo */}
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-md shadow-indigo-200 transition-transform duration-200 group-hover:scale-105">
            <img
              src="/logoquiz.png"
              alt="Tech Quiz Master"
              className="h-full w-full object-cover"
            />
          </div>

          {/* Brand Name */}
          <div className="hidden min-w-0 sm:block">
            <h1 className="truncate text-[19px] font-extrabold leading-tight tracking-tight text-slate-900">
              Tech Quiz <span className="text-indigo-600">Master</span>
            </h1>

            <p className="mt-0.5 truncate text-[11px] font-medium tracking-wide text-slate-500">
              Test • Learn • Improve
            </p>
          </div>
        </button>

        {/* ================= DESKTOP NAVIGATION ================= */}
        <div className="hidden items-center gap-1.5 md:flex lg:gap-3">
          {showStudentNav &&
            isLoaded &&
            isSignedIn &&
            navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  onClick={() => goTo(item.path)}
                  className={navLinkClass(item.path)}
                >
                  <Icon
                    size={18}
                    strokeWidth={2}
                    className="transition-transform group-hover:scale-110"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}

          {showStudentNav && !isSignedIn && isLoaded && (
            <button
              onClick={() => goTo("/leaderboard")}
              className={navLinkClass("/leaderboard")}
            >
              <Trophy
                size={18}
                strokeWidth={2}
                className="transition-transform group-hover:scale-110"
              />
              <span>Leaderboard</span>
            </button>
          )}

          {/* Single Panel Switcher (admins only) */}
          {showSwitcher && (
            <button
              onClick={handlePanelSwitch}
              className={
                inAdminPanel
                  ? "ml-1 inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-600 transition-all duration-200 hover:border-indigo-400 hover:bg-indigo-50 sm:px-5"
                  : "ml-1 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-indigo-300 sm:px-5"
              }
            >
              {inAdminPanel ? (
                <>
                  <GraduationCap size={18} />
                  <span>Student View</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Admin Panel</span>
                </>
              )}
            </button>
          )}

          {/* Register */}
          {isLoaded && !isSignedIn && (
            <button
              onClick={() => goTo("/register")}
              className="ml-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-indigo-300 sm:px-5"
            >
              Register
            </button>
          )}

          {/* Login / User */}
          {!isLoaded ? (
            <div className="ml-2 h-9 w-9 animate-pulse rounded-full bg-slate-200" />
          ) : !isSignedIn ? (
            <SignInButton mode="modal">
              <button className="ml-1 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-600 transition-all duration-200 hover:border-indigo-400 hover:bg-indigo-50 sm:px-5">
                Login
              </button>
            </SignInButton>
          ) : (
            <div className="ml-1 flex items-center rounded-full border border-slate-200 bg-slate-50 p-1 shadow-sm">
              <UserButton
                appearance={{
                  elements: {
                    avatarBox: "h-9 w-9",
                  },
                }}
              />
            </div>
          )}
        </div>

        {/* ================= MOBILE ACTIONS ================= */}
        <div className="flex items-center gap-2 md:hidden">
          {!isLoaded ? (
            <div className="h-9 w-9 animate-pulse rounded-full bg-slate-200" />
          ) : isSignedIn ? (
            <div className="flex items-center rounded-full border border-slate-200 bg-slate-50 p-1 shadow-sm">
              <UserButton
                appearance={{
                  elements: {
                    avatarBox: "h-8 w-8",
                  },
                }}
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            {mobileOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>

      {/* ================= MOBILE MENU ================= */}
      {mobileOpen && (
        <div className="absolute inset-x-0 top-[76px] z-40 border-b border-slate-200 bg-white shadow-xl md:hidden">
          <div className="mx-auto max-w-7xl px-4 py-4">
            <div className="space-y-1.5">
              {showStudentNav &&
                isLoaded &&
                isSignedIn &&
                navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      onClick={() => goTo(item.path)}
                      className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold transition ${
                        isActive(item.path)
                          ? "bg-indigo-50 text-indigo-600"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Icon size={19} />
                      {item.label}
                    </button>
                  );
                })}

              {/* Leaderboard is public — only shown standalone when signed out */}
              {showStudentNav && isLoaded && !isSignedIn && (
                <button
                  onClick={() => goTo("/leaderboard")}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold transition ${
                    isActive("/leaderboard")
                      ? "bg-indigo-50 text-indigo-600"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Trophy size={19} />
                  Leaderboard
                </button>
              )}

              {/* Single Panel Switcher (admins only) */}
              {showSwitcher && (
                <button
                  onClick={handlePanelSwitch}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold ${
                    inAdminPanel
                      ? "border border-indigo-200 bg-white text-indigo-600"
                      : "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200"
                  }`}
                >
                  {inAdminPanel ? (
                    <>
                      <GraduationCap size={19} />
                      Student View
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={19} />
                      Admin Panel
                    </>
                  )}
                </button>
              )}

              {/* Register / Login */}
              {isLoaded && !isSignedIn && (
                <>
                  <button
                    onClick={() => goTo("/register")}
                    className="flex w-full items-center gap-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3.5 text-left text-sm font-semibold text-white shadow-md shadow-indigo-200"
                  >
                    Register
                  </button>

                  <SignInButton mode="modal">
                    <button className="flex w-full items-center gap-3 rounded-xl border border-indigo-200 bg-white px-4 py-3.5 text-left text-sm font-semibold text-indigo-600 transition hover:bg-indigo-50">
                      Login
                    </button>
                  </SignInButton>
                </>
              )}

              {/* Signed-in account row */}
              {isLoaded && isSignedIn && (
                <div className="mt-3 border-t border-slate-100 pt-4">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Account
                  </div>

                  <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
                    <UserButton
                      appearance={{
                        elements: {
                          avatarBox: "h-9 w-9",
                        },
                      }}
                    />
                    <span className="text-sm font-semibold text-slate-700">
                      My Profile
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
