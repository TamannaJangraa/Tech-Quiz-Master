import { useAuth } from "@clerk/react";
import { useCallback } from "react";

const IS_LOCAL = window.location.hostname === "localhost";
const BASE_URL = IS_LOCAL
  ? "http://localhost:8080/api"
  : "https://tech-quiz-master-bcknd.vercel.app/api";

export const apiRequest = async (
  endpoint,
  method = "GET",
  body = null,
  token = null
) => {
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
    },
  };

  if (token) {
    options.headers.Authorization = `Bearer ${token}`;
  }

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, options);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));

    const error = new Error(errorData.message || "Something went wrong");
    error.code = errorData.code;
    error.status = response.status;

    throw error;
  }

  return response.json();
};

export const registerStudent = async (data, token) => {
  return apiRequest("/users/register", "POST", data, token);
};

// Downloads a binary file (e.g. an Excel export) and returns its blob plus the
// server-provided filename, so callers can trigger a browser download.
export const apiDownload = async (endpoint, token) => {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Download failed");
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^";]+)"?/i);

  return { blob, filename: match ? match[1] : "results.xlsx" };
};

// Authenticated request helper (used by the integrated admin panel).
export const useApi = () => {
  const { getToken } = useAuth();

  const request = useCallback(async (endpoint, method = "GET", body = null) => {
    const token = await getToken();
    return apiRequest(endpoint, method, body, token);
  }, [getToken]);

  return { request };
};
