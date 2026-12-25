import { exportSchema } from "../catalog/exportSchema";
import { parseISOString, toLocalISOString } from "../lib/dates";
import { type CustomItemKind } from "./customItems";
import { type SqlDriver, type SqlParam } from "./driver";
import { exportLocations } from "./locations";
import { migrate } from "./migrations";

// `kind` is either a MetricId ("mood") or a symptom id
// ("HKCategoryTypeIdentifierHeadache").
export interface Entry {
  id: string;
  kind: string;
  value: number;
  /** Free text — quick-note entries (kind "note") and the optional comment
   * on an event entry; null elsewhere. */
  valueText: string | null;
  /** The user-set sample date (may be backdated). */
  date: Date;
  /** When the entry was actually saved — lets analysis down-weight fuzzy
   * backdated entries. */
  loggedAt: Date;
  /** Where this entry was mirrored ("healthkit"), if anywhere. */
  backend: string | null;
  /** The backend's sample id, for dedup and future deletion support. */
  backendId: string | null;
  backendSyncedAt: Date | null;
}

interface EntryRow {
  id: string;
  kind: string;
  value: number;
  value_text: string | null;
  date: string;
  logged_at: string;
  backend: string | null;
  backend_id: string | null;
  backend_synced_at: string | null;
}

function rowToEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    kind: row.kind,
    value: row.value,
    valueText: row.value_text,
    date: parseISOString(row.date),
    loggedAt: parseISOString(row.logged_at),
    backend: row.backend,
    backendId: row.backend_id,
    backendSyncedAt:
      row.backend_synced_at === null
        ? null
        : parseISOString(row.backend_synced_at),
  };
}

// Comparison uses a 2s window, not exact equality, because the Swift app's
// dual writes and a HealthKit backfill of the same entry can differ by the
// save round-trip time.
export const IMPORT_DEDUP_WINDOW_MS = 2000;

// After this many failed mirror attempts an entry is parked (still local,
// still charted — just no longer retried against the backend forever).
export const MAX_MIRROR_ATTEMPTS = 5;

// backend_id value while a write to the backend is in flight. A crash
// mid-write leaves the entry claimed, which means "possibly in the backend"
// — never retried, because a duplicate sample is worse than a missing one.
export const MIRROR_CLAIM = "mirror-in-flight";

// The source of truth for all tracked data. Writes are local-first: callers
// insert here synchronously and mirror to a health backend afterwards
// (markSynced records the outcome).
export class EntryStore {
  private db: SqlDriver;
  private newId: () => string;

  constructor(db: SqlDriver, newId: () => string) {
    this.db = db;
    this.newId = newId;
    migrate(db);
  }

  add(
    kind: string,
    value: number,
    date: Date,
    loggedAt: Date = new Date(),
    valueText: string | null = null,
  ): Entry {
    const entry: Entry = {
      id: this.newId(),
      kind,
      value,
      valueText,
      date,
      loggedAt,
      backend: null,
      backendId: null,
      backendSyncedAt: null,
    };
    this.db.run(
      `INSERT INTO entries (id, kind, value, value_text, date, date_unix_ms, logged_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.kind,
        entry.value,
        entry.valueText,
        toLocalISOString(entry.date),
        entry.date.getTime(),
        toLocalISOString(entry.loggedAt),
      ],
    );
    return entry;
  }

  markSynced(
    id: string,
    backend: string,
    backendId: string,
    at: Date = new Date(),
  ): void {
    this.db.run(
      `UPDATE entries SET backend = ?, backend_id = ?, backend_synced_at = ? WHERE id = ?`,
      [backend, backendId, toLocalISOString(at), id],
    );
  }

  /** Claim an entry before the (slow, non-transactional) backend write. */
  claimForMirror(id: string, backend: string): void {
    this.db.run(`UPDATE entries SET backend = ?, backend_id = ? WHERE id = ?`, [
      backend,
      MIRROR_CLAIM,
      id,
    ]);
  }

  /** Release a claim after a *failed* write, counting the attempt. */
  releaseMirrorClaim(id: string): void {
    this.db.run(
      `UPDATE entries
       SET backend = NULL, backend_id = NULL,
           backend_attempts = backend_attempts + 1
       WHERE id = ?`,
      [id],
    );
  }

  /** Entries that should exist in a backend but were never mirrored —
   * excluding in-flight claims and entries parked after repeated failures. */
  unsynced(kinds: string[]): Entry[] {
    if (kinds.length === 0) return [];
    const placeholders = kinds.map(() => "?").join(", ");
    return this.db
      .all<EntryRow>(
        `SELECT * FROM entries
         WHERE backend IS NULL AND backend_attempts < ?
           AND kind IN (${placeholders})
         ORDER BY date_unix_ms`,
        [MAX_MIRROR_ATTEMPTS, ...kinds],
      )
      .map(rowToEntry);
  }

  /** Change an entry's date and/or text. Only entries that were never
   * mirrored can change (quick notes and events never are): a health
   * backend's copy would keep the old values. Returns whether a row
   * changed. */
  update(
    id: string,
    changes: { date?: Date; valueText?: string | null },
  ): boolean {
    const sets: string[] = [];
    const params: SqlParam[] = [];
    if (changes.date !== undefined) {
      sets.push("date = ?", "date_unix_ms = ?");
      params.push(toLocalISOString(changes.date), changes.date.getTime());
    }
    if (changes.valueText !== undefined) {
      sets.push("value_text = ?");
      params.push(changes.valueText);
    }
    if (sets.length === 0) return false;
    // RETURNING, because SqlDriver.run reports no change count.
    return (
      this.db.all(
        `UPDATE entries SET ${sets.join(", ")}
         WHERE id = ? AND backend IS NULL RETURNING id`,
        [...params, id],
      ).length > 0
    );
  }

  /** Delete an entry. Like update, only an entry that was never mirrored:
   * deleting a mirrored one would leave its health-backend copy behind,
   * and the next backfill could bring it back. Returns whether a row went. */
  delete(id: string): boolean {
    return (
      this.db.all(
        `DELETE FROM entries WHERE id = ? AND backend IS NULL RETURNING id`,
        [id],
      ).length > 0
    );
  }

  byKind(kind: string): Entry[] {
    return this.db
      .all<EntryRow>(
        `SELECT * FROM entries WHERE kind = ? ORDER BY date_unix_ms`,
        [kind],
      )
      .map(rowToEntry);
  }

  /** Most recent user-set date per kind (backdating-aware, like the Swift
   * app's endDate-sorted recency queries). */
  lastDates(): Map<string, Date> {
    const rows = this.db.all<{ kind: string; last: number }>(
      `SELECT kind, MAX(date_unix_ms) AS last FROM entries GROUP BY kind`,
    );
    return new Map(rows.map((r) => [r.kind, new Date(r.last)]));
  }

  count(): number {
    return this.db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM entries`)[0].n;
  }

  /** Import entries from elsewhere (Swift-app JSON, HealthKit backfill),
   * skipping any within two seconds of a *pre-existing* same-kind entry so
   * dual-written data doesn't duplicate. The snapshot is taken before the
   * loop (matching the Swift importMood): distinct entries inside one batch
   * that happen to be <2s apart — a log followed by a quick correction —
   * are both kept. Returns how many were added. */
  import(
    entries: {
      kind: string;
      value: number;
      valueText?: string;
      date: Date;
      loggedAt?: Date;
      backend?: string;
      backendId?: string;
    }[],
  ): number {
    const existing = new Map<string, { t: number; text: string | null }[]>();
    for (const kind of new Set(entries.map((e) => e.kind))) {
      existing.set(
        kind,
        this.db
          .all<{ date_unix_ms: number; value_text: string | null }>(
            `SELECT date_unix_ms, value_text FROM entries WHERE kind = ?`,
            [kind],
          )
          .map((r) => ({ t: r.date_unix_ms, text: r.value_text })),
      );
    }
    let added = 0;
    for (const candidate of entries) {
      // Text-carrying entries (notes, commented events) additionally
      // compare their text: kind+time alone would silently drop a
      // *different* thought that happens to sit within the window (the
      // window exists for dual-written health samples, which text entries
      // never are).
      const nearby = (existing.get(candidate.kind) ?? []).some(
        (row) =>
          Math.abs(row.t - candidate.date.getTime()) <=
            IMPORT_DEDUP_WINDOW_MS &&
          (candidate.valueText == null || row.text === candidate.valueText),
      );
      if (nearby) continue;
      this.db.run(
        `INSERT INTO entries (id, kind, value, value_text, date, date_unix_ms, logged_at, backend, backend_id, backend_synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.newId(),
          candidate.kind,
          candidate.value,
          candidate.valueText ?? null,
          toLocalISOString(candidate.date),
          candidate.date.getTime(),
          // Original logging time is often unrecoverable for imports; the
          // sample date is the established convention (Swift mood import).
          toLocalISOString(candidate.loggedAt ?? candidate.date),
          candidate.backend ?? null,
          candidate.backendId ?? null,
          candidate.backend ? toLocalISOString(candidate.date) : null,
        ],
      );
      added++;
    }
    return added;
  }

  /** JSON export — a superset of the Swift app's metric-log.json format
   * (kind/rating/date/loggedAt), so existing tooling keeps working.
   * customItems (archived ones included — their entries are in the file)
   * makes "custom:<id>" entries restorable on a fresh device; locations
   * (opt-in, see locations.ts) ride along the same way. */
  exportJSON(now: Date = new Date()): string {
    const entries = this.db
      .all<EntryRow>(`SELECT * FROM entries ORDER BY date_unix_ms`)
      .map((row) => ({
        id: row.id,
        kind: row.kind,
        rating: row.value,
        ...(row.value_text === null ? {} : { text: row.value_text }),
        date: row.date,
        loggedAt: row.logged_at,
      }));
    const customItems = this.db
      .all<{
        id: string;
        name: string;
        icon: string;
        kind: string;
        high_is_good: number;
        created_at: string;
        archived_at: string | null;
      }>(`SELECT * FROM custom_items ORDER BY name`)
      .map((row) => ({
        id: row.id,
        name: row.name,
        icon: row.icon,
        kind: row.kind,
        highIsGood: row.high_is_good !== 0,
        createdAt: row.created_at,
        archivedAt: row.archived_at,
      }));
    const locations = exportLocations(this.db);
    // The schema sits above the data so someone opening the file reads
    // how to interpret the numbers before the numbers. Import ignores it.
    return JSON.stringify(
      {
        exportedAt: toLocalISOString(now),
        schema: exportSchema(
          customItems.map((i) => ({
            id: i.id,
            name: i.name,
            kind: i.kind as CustomItemKind,
            highIsGood: i.highIsGood,
          })),
        ),
        entries,
        customItems,
        // Only present once location recording has produced something.
        ...(locations.length === 0 ? {} : { locations }),
      },
      null,
      2,
    );
  }
}
