import { useEffect, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import { apiRequest } from "../services/api.js";

/**
 * Shared, deduplicated admin-role check.
 *
 * Both the Navbar (to render the Panel Switcher) and AdminRoute (to gate
 * /admin/* routes) need the same answer. A single shared in-flight promise
 * avoids firing GET /users/me twice on every /admin page load, which on Vercel
 * can hit a cold-start / DB hiccup and return 500 for one of the two calls.
 *
 * Authorization always comes from the backend (GET /users/me reads the role
 * from MongoDB); this hook only caches and retries the result.
 */

let inFlight = null;
let cached = null;

const fetchRole = async (getToken) => {
  const token = await getToken();
  const data = await apiRequest("/users/me", "GET", null, token);
  return data?.profile?.role === "admin";
};

const fetchWithRetry = async (getToken, retries = 2) => {
  let lastErr = null;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fetchRole(getToken);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 200 * (i + 1)));
    }
  }
  throw lastErr;
};

export const useIsAdmin = () => {
  const { getToken } = useAuth();
  const { isSignedIn, isLoaded } = useUser();
  const [fetchedAdmin, setFetchedAdmin] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Signed out (or Clerk still loading): clear any cached admin state so a
    // previously signed-in admin's role does not leak to the next sign-in.
    if (!isLoaded || !isSignedIn) {
      resetIsAdminCache();
      setFetchedAdmin(false);
      setChecking(false);
      return;
    }

    let active = true;

    const run = async () => {
      try {
        if (cached !== null) {
          if (active) {
            setFetchedAdmin(cached);
            setChecking(false);
          }
          return;
        }

        if (!inFlight) {
          inFlight = fetchWithRetry(getToken).finally(() => {
            inFlight = null;
          });
        }

        const isAdmin = await inFlight;
        cached = isAdmin;
        if (active) {
          setFetchedAdmin(isAdmin);
          setChecking(false);
        }
      } catch {
        cached = false;
        if (active) {
          setFetchedAdmin(false);
          setChecking(false);
        }
      }
    };

    run();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken, isLoaded, isSignedIn]);

  // Signed out (or Clerk still loading): never admin — derived directly.
  if (!isLoaded || !isSignedIn) {
    return { isAdmin: false, checking: false };
  }

  return { isAdmin: fetchedAdmin, checking };
};

// Allow tests / forced re-evaluation (e.g. after sign-out).
export const resetIsAdminCache = () => {
  cached = null;
  inFlight = null;
};
