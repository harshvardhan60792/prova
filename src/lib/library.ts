import type { Report } from "./types";

const KEY = "paper-trail-reports-v2";
const LIMIT = 20;

/** Finished reports stay in this browser only. */
export function loadReports(): Report[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((r) => r?.draft?.answer && Array.isArray(r.checks)) : [];
  } catch {
    return [];
  }
}

export function storeReports(list: Report[]): Report[] {
  // Storage can be full: drop the oldest until it fits.
  for (let n = Math.min(LIMIT, list.length); n >= 0; n--) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, n)));
      return list.slice(0, n);
    } catch { /* try fewer */ }
  }
  return list;
}
