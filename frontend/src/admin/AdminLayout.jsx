import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  ListChecks,
  Sparkles,
  Users,
  BarChart3,
  ClipboardList,
} from "lucide-react";
import Navbar from "../components/Navbar";

const tabs = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/quizzes", label: "Manage Quizzes", icon: ListChecks },
  { to: "/admin/results", label: "Results", icon: ClipboardList },
  { to: "/admin/ai-generator", label: "AI Quiz Generator", icon: Sparkles },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
];

/**
 * Shared shell for the admin section: the unified student navbar plus a
 * compact admin sub-navigation so the admin tools stay grouped and never
 * clutter the main student navbar.
 */
const AdminLayout = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav className="flex gap-1 overflow-x-auto py-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;

              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                      isActive
                        ? "bg-indigo-50 text-indigo-600"
                        : "text-slate-600 hover:bg-slate-50 hover:text-indigo-600"
                    }`
                  }
                >
                  <Icon size={18} />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

      {children}
    </div>
  );
};

export default AdminLayout;
