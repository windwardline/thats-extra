import type { Trade } from "@/lib/office/jobs";

export const TRADE_LABELS: Record<Trade, string> = { electrical: "Electrical", hvac: "HVAC" };

export const TIME_ZONES: Record<string, string> = {
  "America/New_York": "Eastern",
  "America/Chicago": "Central",
  "America/Denver": "Mountain",
  "America/Phoenix": "Arizona",
  "America/Los_Angeles": "Pacific",
  "America/Anchorage": "Alaska",
  "Pacific/Honolulu": "Hawaii",
};

/** "Eastern", or "America/Boise" as "Boise" for a zone not listed above. */
export const zoneLabel = (zone: string): string =>
  TIME_ZONES[zone] ?? zone.slice(zone.lastIndexOf("/") + 1).replaceAll("_", " ");
