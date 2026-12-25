import { type QueryClient } from "@tanstack/react-query";

import {
  activeBackend,
  ensureAuthorization,
  importBackendHistory,
  mirrorPending,
} from "../backends";
import { type Entry } from "../store/entryStore";
import { entryCategory } from "../telemetry/events";
import { appDb, entryStore } from "./appDb";
import { entryKeys } from "./queries";
import { reportError, telemetry } from "./telemetry";

// Mirror failures are the hard part to debug from a bug report, so each one
// is reported (when the user opted in) with its backend and entry category.
function reportMirrorFailure(error: unknown, kind: string): void {
  telemetry.captureError(error, "mirror", {
    extra: { backend: activeBackend.name, entry_category: entryCategory(kind) },
  });
}

function mirror(): Promise<number> {
  return mirrorPending(entryStore, activeBackend, reportMirrorFailure);
}

// Startup sync: authorization (status-gated, so it only ever prompts once),
// the one-time backfill of pre-existing backend history, then write-through
// mirroring of anything still queued. Errors are swallowed — entries stay
// queued and retry on the next run; the local store never depends on this.
export async function syncAtStartup(queryClient: QueryClient): Promise<void> {
  try {
    await ensureAuthorization(appDb, activeBackend);
    const imported = await importBackendHistory(
      appDb,
      entryStore,
      activeBackend,
    );
    await mirror();
    if (imported > 0) {
      // entryKeys.all covers every byKind query and lastDates.
      void queryClient.invalidateQueries({ queryKey: entryKeys.all });
    }
  } catch (error) {
    console.warn("health backend sync failed", error);
    reportError(error, "startup-sync");
  }
}

/** Foreground retry: drain any entries whose mirror failed earlier. */
export function syncOnForeground(): void {
  void mirror().catch((error) => reportError(error, "mirror"));
}

/** The one save path for the UI: local write first (source of truth), then
 * fire-and-forget mirroring to the platform backend. */
export function saveEntry(
  queryClient: QueryClient,
  kind: string,
  value: number,
  date: Date,
  valueText: string | null = null,
): void {
  entryStore.add(kind, value, date, new Date(), valueText);
  invalidateKind(queryClient, kind);
  void mirror().catch((error) => reportError(error, "mirror"));
}

function invalidateKind(queryClient: QueryClient, kind: string): void {
  void queryClient.invalidateQueries({ queryKey: entryKeys.byKind(kind) });
  void queryClient.invalidateQueries({ queryKey: entryKeys.lastDates() });
}

/** Edit a quick note's or event's date and text. Those never mirror, so
 * there is no backend copy to update (the store refuses mirrored entries). */
export function updateEntry(
  queryClient: QueryClient,
  entry: Entry,
  changes: { date: Date; valueText: string | null },
): void {
  entryStore.update(entry.id, changes);
  invalidateKind(queryClient, entry.kind);
}

/** Delete a quick note or event entry (see updateEntry). */
export function deleteEntry(queryClient: QueryClient, entry: Entry): void {
  entryStore.delete(entry.id);
  invalidateKind(queryClient, entry.kind);
}
