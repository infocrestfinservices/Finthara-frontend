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
  label: "Real Estate (Residential)",
  icon: "🏠",
  color: "#0f766e",
  lightColor: "#f0fdfa",
  description: "Flats, villas, row houses and plotted projects built to sell — a 60-month model",
  examples: ["Residential apartment project", "Villa project", "Row houses", "Plotted development"],
  contextHint: "This is a residential real estate DEVELOPMENT project built to sell. Follow the real estate questions exactly.",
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
