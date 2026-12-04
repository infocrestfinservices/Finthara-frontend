/**
 * realEstateService.js — REAL ESTATE ONLY.
 *
 * Asks the backend whether Real Estate is switched on (GET /real-estate/status). The
 * backend's REAL_ESTATE_ENABLED is the single switch: there is no frontend build flag, so
 * the two can never disagree. Any failure (old backend without the endpoint, network
 * error) means OFF, so the page looks exactly as it does without Real Estate.
 */

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://127.0.0.1:8000";

export const REAL_ESTATE_CARD_ID = "real_estate";

// The card shown in the Bank Loan template chooser, only when the switch is ON.
export const REAL_ESTATE_TEMPLATE = {
  id: REAL_ESTATE_CARD_ID,
  label: "Real Estate",
  icon: "🏠",
  color: "#0f766e",
  lightColor: "#f0fdfa",
  description: "Residential (built to sell), commercial (built to lease) or both in one project — a 60-month model",
  examples: ["Flats & villas to sell", "Offices & shops to lease", "Flats + shops (mixed)"],
  contextHint: "This is a real estate DEVELOPMENT project: residential (built to sell), commercial (built to lease) or mixed (both). Do not assume which one; ask, then follow the real estate questions exactly.",
  extraSections: { short: [], long: [] },
};

export async function fetchRealEstateEnabled() {
  try {
    const res = await fetch(`${BACKEND_URL}/real-estate/status`);
    if (!res.ok) return false;
    const body = await res.json();
    return body?.enabled === true;
  } catch {
    return false;
  }
}
