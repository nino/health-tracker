import { describe, expect, test } from "bun:test";

import { DEFAULT_ENABLED_SYMPTOM_IDS } from "../catalog";
import { migrate } from "./migrations";
import {
  discardPendingCrashReport,
  getEnabledSymptomIds,
  getErrorReportingId,
  getSetting,
  getThemeId,
  optInToErrorReporting,
  optOutOfErrorReporting,
  savePendingCrashReport,
  setEnabledSymptomIds,
  setSetting,
  setThemeId,
  peekPendingCrashReport,
} from "./settings";
import { memoryDriver } from "./testDriver";

function freshDb() {
  const db = memoryDriver();
  migrate(db);
  return db;
}

describe("settings", () => {
  test("get/set round-trips and upserts", () => {
    const db = freshDb();
    expect(getSetting(db, "x")).toBeNull();
    setSetting(db, "x", "1");
    setSetting(db, "x", "2");
    expect(getSetting(db, "x")).toBe("2");
  });

  test("enabled symptoms default to the Swift app's six", () => {
    const ids = getEnabledSymptomIds(freshDb());
    expect(ids.length).toBe(6);
    expect([...ids].sort()).toEqual([...DEFAULT_ENABLED_SYMPTOM_IDS].sort());
  });

  test("enabled symptoms round-trip sorted, empty list stays empty", () => {
    const db = freshDb();
    setEnabledSymptomIds(db, [
      "HKCategoryTypeIdentifierNausea",
      "HKCategoryTypeIdentifierAcne",
    ]);
    expect(getEnabledSymptomIds(db)).toEqual([
      "HKCategoryTypeIdentifierAcne",
      "HKCategoryTypeIdentifierNausea",
    ]);
    // Explicitly-empty must not fall back to the defaults.
    setEnabledSymptomIds(db, []);
    expect(getEnabledSymptomIds(db)).toEqual([]);
  });

  test("error reporting is off by default; the id exists only while opted in", () => {
    const db = freshDb();
    expect(getErrorReportingId(db)).toBeNull();
    optInToErrorReporting(db, "id-1");
    expect(getErrorReportingId(db)).toBe("id-1");
    // Opting in again keeps the existing id.
    optInToErrorReporting(db, "id-2");
    expect(getErrorReportingId(db)).toBe("id-1");
    optOutOfErrorReporting(db);
    expect(getErrorReportingId(db)).toBeNull();
    expect(getSetting(db, "errorReportingId")).toBeNull();
  });

  test("a pending crash report stays until discarded, and opting out discards it", () => {
    const db = freshDb();
    savePendingCrashReport(db, "{}");
    expect(peekPendingCrashReport(db)).toBe("{}");
    expect(peekPendingCrashReport(db)).toBe("{}");
    discardPendingCrashReport(db, "{other}");
    expect(peekPendingCrashReport(db)).toBe("{}");
    savePendingCrashReport(db, "{}");
    discardPendingCrashReport(db, "{}");
    expect(peekPendingCrashReport(db)).toBeNull();
    savePendingCrashReport(db, "{}");
    optOutOfErrorReporting(db);
    expect(peekPendingCrashReport(db)).toBeNull();
  });

  test("theme defaults to standard and round-trips", () => {
    const db = freshDb();
    expect(getThemeId(db)).toBe("standard");
    setThemeId(db, "console");
    expect(getThemeId(db)).toBe("console");
    setSetting(db, "theme", "something-removed");
    expect(getThemeId(db)).toBe("standard");
  });
});
