import { describe, expect, test } from "bun:test";

import { getUserVersion, setUserVersion } from "./driver";
import { EntryStore } from "./entryStore";
import { migrate, SCHEMA_VERSION } from "./migrations";
import { memoryDriver, sequentialIds } from "./testDriver";

function freshStore(): EntryStore {
  return new EntryStore(memoryDriver(), sequentialIds());
}

describe("migrations", () => {
  test("fresh database migrates to the current schema version", () => {
    const db = memoryDriver();
    migrate(db);
    expect(getUserVersion(db)).toBe(SCHEMA_VERSION);
  });

  test("migrating twice is a no-op", () => {
    const db = memoryDriver();
    migrate(db);
    migrate(db);
    expect(getUserVersion(db)).toBe(SCHEMA_VERSION);
  });

  test("refuses a database from a newer app instead of touching it", () => {
    const db = memoryDriver();
    setUserVersion(db, SCHEMA_VERSION + 1);
    expect(() => migrate(db)).toThrow(/newer than this app/);
  });

  test("v4 folds stress/anxiety zeros into 1 and touches nothing else", () => {
    const db = memoryDriver();
    migrate(db);
    // Simulate a pre-v4 database: rows written under the old 0–10 scale.
    // The v4 UPDATE is schema-compatible with v3, so rewinding user_version
    // and re-running migrate exercises exactly that migration.
    const insert = (id: string, kind: string, value: number) =>
      db.run(
        `INSERT INTO entries (id, kind, value, date, date_unix_ms, logged_at)
         VALUES (?, ?, ?, '2026-07-01T10:00:00+02:00', 0, '2026-07-01T10:00:00+02:00')`,
        [id, kind, value],
      );
    insert("s0", "stress", 0);
    insert("s3", "stress", 3);
    insert("a0", "anxiety", 0);
    // Severity/presence "Present" is raw value 0 — v4 must not touch it.
    insert("h0", "HKCategoryTypeIdentifierHeadache", 0);
    // Rewind to v3: later migrations (v5's and v8's CREATE TABLE, v6's ADD COLUMN)
    // must be undone first or the replay would collide with their previous
    // run.
    db.run("DROP TABLE custom_items");
    db.run("DROP TABLE locations");
    db.run("ALTER TABLE entries DROP COLUMN value_text");
    setUserVersion(db, 3);

    migrate(db);

    const values = new Map(
      db
        .all<{ id: string; value: number }>("SELECT id, value FROM entries")
        .map((row) => [row.id, row.value]),
    );
    expect(values.get("s0")).toBe(1);
    expect(values.get("s3")).toBe(3);
    expect(values.get("a0")).toBe(1);
    expect(values.get("h0")).toBe(0);
  });
});

describe("EntryStore", () => {
  test("add and read back preserves fields at second precision", () => {
    const store = freshStore();
    const date = new Date("2026-07-12T09:41:00+02:00");
    const loggedAt = new Date("2026-07-15T21:00:00+02:00");
    store.add("mood", 7, date, loggedAt);

    const entries = store.byKind("mood");
    expect(entries.length).toBe(1);
    expect(entries[0].value).toBe(7);
    expect(entries[0].date.getTime()).toBe(date.getTime());
    expect(entries[0].loggedAt.getTime()).toBe(loggedAt.getTime());
    expect(entries[0].backend).toBeNull();
    expect(entries[0].valueText).toBeNull();
  });

  test("near-time notes only dedup when the text matches too", () => {
    const store = freshStore();
    const base = new Date("2026-07-12T10:00:00+02:00");
    store.add("note", 0, base, base, "took ibuprofen");

    const added = store.import([
      // Same text 1s away: the dual-write-style duplicate, skipped.
      {
        kind: "note",
        value: 0,
        valueText: "took ibuprofen",
        date: new Date(base.getTime() + 1000),
      },
      // Different text 1s away: a distinct note, kept.
      {
        kind: "note",
        value: 0,
        valueText: "headache started",
        date: new Date(base.getTime() + 1000),
      },
    ]);
    expect(added).toBe(1);
    expect(store.byKind("note").map((e) => e.valueText)).toEqual([
      "took ibuprofen",
      "headache started",
    ]);
  });

  test("commented event entries dedup by text, like notes", () => {
    const store = freshStore();
    const base = new Date("2026-07-12T10:00:00+02:00");
    store.add("custom:dishes", 1, base, base, "went fine");

    const added = store.import([
      {
        kind: "custom:dishes",
        value: 1,
        valueText: "went fine",
        date: new Date(base.getTime() + 1000),
      },
      {
        kind: "custom:dishes",
        value: 1,
        valueText: "hated every second",
        date: new Date(base.getTime() + 1000),
      },
    ]);
    expect(added).toBe(1);
    expect(store.byKind("custom:dishes").map((e) => e.valueText)).toEqual([
      "went fine",
      "hated every second",
    ]);
  });

  test("v7 turns text items into events and their entries into occurrences", () => {
    const db = memoryDriver();
    migrate(db);
    // The v7 UPDATEs are schema-compatible with v6, so rewinding
    // user_version and re-running migrate exercises exactly that migration.
    const item = (id: string, kind: string) =>
      db.run(
        `INSERT INTO custom_items (id, name, icon, kind, created_at)
         VALUES (?, ?, '✏️', ?, '2026-07-01T10:00:00+02:00')`,
        [id, id, kind],
      );
    const entry = (id: string, kind: string, value: number, text?: string) =>
      db.run(
        `INSERT INTO entries (id, kind, value, value_text, date, date_unix_ms, logged_at)
         VALUES (?, ?, ?, ?, '2026-07-01T10:00:00+02:00', 0, '2026-07-01T10:00:00+02:00')`,
        [id, kind, value, text ?? null],
      );
    item("dishes", "text");
    item("weight", "numeric");
    entry("d", "custom:dishes", 0, "went fine");
    // Quick notes keep value 0; so does a numeric 0.
    entry("n", "note", 0, "hit my head");
    entry("w", "custom:weight", 0);
    // v8's CREATE TABLE has to be undone, or the replay collides with it.
    db.run("DROP TABLE locations");
    setUserVersion(db, 6);

    migrate(db);

    expect(
      db.all<{ id: string; kind: string }>(
        "SELECT id, kind FROM custom_items ORDER BY id",
      ),
    ).toEqual([
      { id: "dishes", kind: "event" },
      { id: "weight", kind: "numeric" },
    ]);
    expect(
      db.all<{ id: string; value: number; value_text: string | null }>(
        "SELECT id, value, value_text FROM entries ORDER BY id",
      ),
    ).toEqual([
      { id: "d", value: 1, value_text: "went fine" },
      { id: "n", value: 0, value_text: "hit my head" },
      { id: "w", value: 0, value_text: null },
    ]);
  });

  test("numeric values keep their decimals through add and export", () => {
    const store = freshStore();
    store.add("custom:weight", 72.4, new Date("2026-07-12T09:41:00+02:00"));
    expect(store.byKind("custom:weight")[0].value).toBe(72.4);
    const exported = JSON.parse(store.exportJSON()) as {
      entries: { rating: number }[];
    };
    expect(exported.entries[0].rating).toBe(72.4);
  });

  test("note entries round-trip their text through add, export, and import", () => {
    const store = freshStore();
    store.add(
      "note",
      0,
      new Date("2026-07-12T09:41:00+02:00"),
      new Date("2026-07-12T09:41:00+02:00"),
      "hit my head on the counter",
    );
    expect(store.byKind("note")[0].valueText).toBe(
      "hit my head on the counter",
    );

    const exported = JSON.parse(store.exportJSON()) as {
      entries: { kind: string; text?: string }[];
    };
    expect(exported.entries[0].text).toBe("hit my head on the counter");

    const restored = freshStore();
    restored.import([
      {
        kind: "note",
        value: 0,
        valueText: "hit my head on the counter",
        date: new Date("2026-07-12T09:41:00+02:00"),
      },
    ]);
    expect(restored.byKind("note")[0].valueText).toBe(
      "hit my head on the counter",
    );
  });

  test("byKind returns oldest first and only the requested kind", () => {
    const store = freshStore();
    store.add("stress", 3, new Date("2026-07-02T10:00:00Z"));
    store.add("stress", 5, new Date("2026-07-01T10:00:00Z"));
    store.add("mood", 8, new Date("2026-07-03T10:00:00Z"));

    const stress = store.byKind("stress");
    expect(stress.map((e) => e.value)).toEqual([5, 3]);
  });

  test("lastDates honors backdating (max user-set date, not insert order)", () => {
    const store = freshStore();
    store.add("mood", 6, new Date("2026-07-10T08:00:00Z"));
    // Backdated entry logged later:
    store.add("mood", 4, new Date("2026-07-05T08:00:00Z"));

    expect(store.lastDates().get("mood")?.getTime()).toBe(
      new Date("2026-07-10T08:00:00Z").getTime(),
    );
  });

  test("update changes date and text, and the new date sorts and counts", () => {
    const store = freshStore();
    const first = store.add(
      "note",
      0,
      new Date("2026-07-10T08:00:00Z"),
      new Date("2026-07-10T08:00:00Z"),
      "first",
    );
    store.add(
      "note",
      0,
      new Date("2026-07-11T08:00:00Z"),
      new Date("2026-07-11T08:00:00Z"),
      "second",
    );

    expect(
      store.update(first.id, {
        date: new Date("2026-07-12T08:00:00Z"),
        valueText: "first, edited",
      }),
    ).toBe(true);

    const notes = store.byKind("note");
    expect(notes.map((e) => e.valueText)).toEqual(["second", "first, edited"]);
    expect(notes[1].id).toBe(first.id);
    // logged_at is when it was saved, not the sample date: untouched.
    expect(notes[1].loggedAt.getTime()).toBe(
      new Date("2026-07-10T08:00:00Z").getTime(),
    );
    expect(store.lastDates().get("note")?.getTime()).toBe(
      new Date("2026-07-12T08:00:00Z").getTime(),
    );
  });

  test("update can clear an event comment and leaves the value alone", () => {
    const store = freshStore();
    const event = store.add(
      "custom:e",
      1,
      new Date("2026-07-10T08:00:00Z"),
      new Date(),
      "comment",
    );
    expect(store.update(event.id, { valueText: null })).toBe(true);
    const [after] = store.byKind("custom:e");
    expect(after.valueText).toBeNull();
    expect(after.value).toBe(1);
    expect(after.date.getTime()).toBe(event.date.getTime());
    expect(store.update(event.id, {})).toBe(false);
  });

  test("delete removes only that entry", () => {
    const store = freshStore();
    const a = store.add("note", 0, new Date("2026-07-10T08:00:00Z"));
    const b = store.add("note", 0, new Date("2026-07-11T08:00:00Z"));
    expect(store.delete(a.id)).toBe(true);
    expect(store.byKind("note").map((e) => e.id)).toEqual([b.id]);
    expect(store.delete(a.id)).toBe(false);
    expect(store.delete("no-such-id")).toBe(false);
  });

  test("mirrored or in-flight entries can't be edited or deleted", () => {
    const store = freshStore();
    const synced = store.add("mood", 5, new Date("2026-07-10T08:00:00Z"));
    store.markSynced(synced.id, "healthkit", "sample-1");
    const claimed = store.add("mood", 6, new Date("2026-07-11T08:00:00Z"));
    store.claimForMirror(claimed.id, "healthkit");

    for (const id of [synced.id, claimed.id]) {
      expect(store.update(id, { date: new Date("2026-07-01T08:00:00Z") })).toBe(
        false,
      );
      expect(store.delete(id)).toBe(false);
    }
    expect(store.byKind("mood").map((e) => e.value)).toEqual([5, 6]);
  });

  test("unsynced/markSynced round-trip", () => {
    const store = freshStore();
    const entry = store.add(
      "HKCategoryTypeIdentifierHeadache",
      2,
      new Date("2026-07-14T12:00:00Z"),
    );
    store.add("stress", 5, new Date("2026-07-14T13:00:00Z"));

    const pending = store.unsynced([
      "HKCategoryTypeIdentifierHeadache",
      "mood",
    ]);
    expect(pending.map((e) => e.id)).toEqual([entry.id]);

    store.markSynced(entry.id, "healthkit", "sample-uuid-1");
    expect(store.unsynced(["HKCategoryTypeIdentifierHeadache"])).toEqual([]);
    const synced = store.byKind("HKCategoryTypeIdentifierHeadache")[0];
    expect(synced.backend).toBe("healthkit");
    expect(synced.backendId).toBe("sample-uuid-1");
  });

  test("unsynced with no kinds is empty (never a malformed IN ())", () => {
    expect(freshStore().unsynced([])).toEqual([]);
  });

  test("claimed entries are invisible to unsynced until released", () => {
    const store = freshStore();
    const entry = store.add("mood", 5, new Date("2026-07-16T08:00:00Z"));
    store.claimForMirror(entry.id, "healthkit");
    expect(store.unsynced(["mood"])).toEqual([]);
    store.releaseMirrorClaim(entry.id);
    expect(store.unsynced(["mood"]).map((e) => e.id)).toEqual([entry.id]);
  });

  test("entries park after MAX_MIRROR_ATTEMPTS failed releases", () => {
    const store = freshStore();
    const entry = store.add("mood", 5, new Date("2026-07-16T08:00:00Z"));
    for (let i = 0; i < 5; i++) {
      store.claimForMirror(entry.id, "healthkit");
      store.releaseMirrorClaim(entry.id);
    }
    expect(store.unsynced(["mood"])).toEqual([]);
    // Still present locally for charts/recency.
    expect(store.byKind("mood").length).toBe(1);
  });

  test("import dedups within ±2s per kind, keeps everything else", () => {
    const store = freshStore();
    const base = new Date("2026-07-12T09:41:00+02:00");
    store.add("mood", 7, base);

    const added = store.import([
      // 1.5s away from the dual-written entry: duplicate, skipped.
      { kind: "mood", value: 7, date: new Date(base.getTime() + 1500) },
      // 3s away: distinct entry.
      { kind: "mood", value: 6, date: new Date(base.getTime() + 3000) },
      // Same instant but different kind: kept.
      { kind: "stress", value: 4, date: base },
    ]);

    expect(added).toBe(2);
    expect(store.count()).toBe(3);
  });

  test("imported backfill entries carry their backend provenance", () => {
    const store = freshStore();
    store.import([
      {
        kind: "HKCategoryTypeIdentifierNausea",
        value: 3,
        date: new Date("2026-06-01T10:00:00Z"),
        backend: "healthkit",
        backendId: "hk-uuid-9",
      },
    ]);
    const entry = store.byKind("HKCategoryTypeIdentifierNausea")[0];
    expect(entry.backend).toBe("healthkit");
    expect(entry.backendId).toBe("hk-uuid-9");
    // Imports use the sample date as loggedAt (original time unrecoverable).
    expect(entry.loggedAt.getTime()).toBe(entry.date.getTime());
  });

  test("exportJSON emits the Swift-compatible shape, oldest first", () => {
    const store = freshStore();
    store.add("mood", 7, new Date("2026-07-12T09:41:00+02:00"));
    store.add("stress", 2, new Date("2026-07-11T09:00:00+02:00"));

    const parsed = JSON.parse(
      store.exportJSON(new Date("2026-07-15T21:00:00+02:00")),
    );
    expect(typeof parsed.exportedAt).toBe("string");
    expect(parsed.entries.length).toBe(2);
    expect(parsed.entries[0].kind).toBe("stress");
    // Swift compatibility: the value field is named "rating".
    expect(parsed.entries[1].rating).toBe(7);
    expect(parsed.entries[1].date).toMatch(/[+-]\d{2}:\d{2}$/);
  });
});
