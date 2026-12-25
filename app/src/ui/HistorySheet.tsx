import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  customItemsOptions,
  enabledSymptomIdsOptions,
  entriesByKindOptions,
} from "../app/queries";
import { METRICS, SYMPTOMS, type Metric, type Symptom } from "../catalog";
import { customItemToMetric, customItemToSymptom } from "../catalog/custom";
import { NOTE } from "../catalog/note";
import { chartOptions } from "../catalog/valueKind";
import {
  aggregatePoints,
  CHART_MODES,
  weeklyCounts,
  type ChartMode,
} from "../lib/chartAggregate";
import { numericDomain, type ChartInputPoint } from "../lib/chartGeometry";
import { customEntryKind, type CustomItem } from "../store/customItems";
import { type Entry } from "../store/entryStore";
import { BarChart } from "./BarChart";
import { EntryEditSheet } from "./EntryEditSheet";
import { LineChart } from "./LineChart";
import { SegmentedControl } from "./SegmentedControl";
import { SheetModal } from "./SheetModal";
import { useTheme } from "./theme";
import { rowDivider, Surface } from "./Surface";
import { Text } from "./Text";

// One single-series chart per metric and enabled symptom, all from the local
// store (phase-4 backfill means HealthKit history is already local). Mood's
// high-is-good never shares a plot with stress/anxiety's high-is-bad.

function ChartCard(props: {
  title: string;
  kind: string;
  mode: ChartMode;
  yMin: number;
  yMax: number;
  color: string;
  yLabels?: string[];
  /** Returning undefined drops the entry from the chart. */
  mapValue?: (value: number) => number | undefined;
  /** Entries with no y-position, drawn as a marker row (see LineChart). */
  isMarker?: (value: number) => boolean;
  markerLabel?: string;
}) {
  const theme = useTheme();
  const entries = useQuery(entriesByKindOptions(props.kind));
  // Symptoms map to option indices *before* averaging, so a day-average sits
  // between the labeled gridlines it came from. Markers are never averaged:
  // they have no value, only a date.
  const mapped: ChartInputPoint[] = [];
  const markers: Date[] = [];
  for (const e of entries.data ?? []) {
    if (props.isMarker?.(e.value)) {
      markers.push(e.date);
      continue;
    }
    const value = props.mapValue ? props.mapValue(e.value) : e.value;
    if (value !== undefined) mapped.push({ date: e.date, value });
  }
  const points = aggregatePoints(mapped, props.mode);

  return (
    <Surface style={styles.card}>
      <Text style={[styles.cardTitle, { color: theme.text }]}>
        {props.title}
      </Text>
      {points.length === 0 && markers.length === 0 ? (
        <Text style={[styles.empty, { color: theme.secondaryText }]}>
          Nothing logged yet.
        </Text>
      ) : (
        <LineChart
          points={points}
          yMin={props.yMin}
          yMax={props.yMax}
          color={props.color}
          yLabels={props.yLabels}
          markers={props.isMarker ? markers : undefined}
          markerLabel={props.markerLabel}
        />
      )}
    </Surface>
  );
}

function metricChart(metric: Metric, mode: ChartMode, color: string) {
  return (
    <ChartCard
      key={metric.id}
      title={`${metric.icon} ${metric.name}`}
      kind={metric.id}
      mode={mode}
      yMin={metric.min}
      yMax={metric.max}
      color={color}
    />
  );
}

function symptomChart(symptom: Symptom, mode: ChartMode, color: string) {
  // The y-axis is the index into the on-scale options (display order) — raw
  // HealthKit values don't sort (Present = 0, Not Present = 1). Off-scale
  // entries (severity's "Present") go to the chart's marker row instead.
  const options = chartOptions(symptom.valueKind);
  const indexByValue = new Map(options.map((o, index) => [o.value, index]));
  const offScale = symptom.valueKind.options.filter((o) => o.offScale);
  const offScaleValues = new Set(offScale.map((o) => o.value));
  return (
    <ChartCard
      key={symptom.id}
      title={`${symptom.icon} ${symptom.name}`}
      kind={symptom.id}
      mode={mode}
      yMin={0}
      yMax={options.length - 1}
      color={color}
      yLabels={options.map((o) => o.label)}
      mapValue={(value) => indexByValue.get(value)}
      isMarker={
        offScale.length > 0 ? (value) => offScaleValues.has(value) : undefined
      }
      markerLabel={offScale.map((o) => o.label).join(" / ")}
    />
  );
}

// Numeric items are the one chart without a fixed y-domain: the values
// share no scale (press-ups vs body weight), so the domain derives from the
// aggregated data. The display-mode control applies as usual.
function NumericChartCard(props: {
  item: CustomItem;
  mode: ChartMode;
  color: string;
}) {
  const theme = useTheme();
  const kind = customEntryKind(props.item.id);
  const entries = useQuery(entriesByKindOptions(kind));
  const points = aggregatePoints(
    (entries.data ?? []).map((e) => ({ date: e.date, value: e.value })),
    props.mode,
  );
  const domain = numericDomain(points.map((p) => p.value));

  return (
    <Surface style={styles.card}>
      <Text style={[styles.cardTitle, { color: theme.text }]}>
        {props.item.icon} {props.item.name}
      </Text>
      {points.length === 0 ? (
        <Text style={[styles.empty, { color: theme.secondaryText }]}>
          Nothing logged yet.
        </Text>
      ) : (
        <LineChart
          points={points}
          yMin={domain.min}
          yMax={domain.max}
          color={props.color}
        />
      )}
    </Surface>
  );
}

// Quick notes and event entries are listed newest first, each row opening
// EntryEditSheet. A list starts with the latest LIST_PREVIEW, so every card
// stays short and the sheet stays browsable; "Show all" expands it.
const LIST_PREVIEW = 5;

interface EditTarget {
  entry: Entry;
  title: string;
  textRequired: boolean;
  placeholder: string;
}

function formatWhen(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function EntryList(props: {
  /** Oldest first, as byKind returns them. */
  entries: Entry[];
  /** Shown for an entry without text (an event logged with no comment). */
  noTextLabel: string;
  onSelect: (entry: Entry) => void;
}) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const newestFirst = [...props.entries].reverse();
  const shown = showAll ? newestFirst : newestFirst.slice(0, LIST_PREVIEW);
  return (
    <View>
      {shown.map((entry, index) => (
        <Pressable
          key={entry.id}
          onPress={() => props.onSelect(entry)}
          accessibilityRole="button"
          accessibilityHint="Edit or delete"
          style={({ pressed }) => [
            styles.row,
            index > 0 && rowDivider(theme),
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.rowDate, { color: theme.secondaryText }]}>
            {formatWhen(entry.date)}
          </Text>
          {entry.valueText !== null ? (
            <Text style={{ color: theme.text }}>{entry.valueText}</Text>
          ) : (
            <Text style={[styles.noText, { color: theme.secondaryText }]}>
              {props.noTextLabel}
            </Text>
          )}
        </Pressable>
      ))}
      {newestFirst.length > LIST_PREVIEW && (
        <Pressable onPress={() => setShowAll(!showAll)} hitSlop={8}>
          <Text style={[styles.showAll, { color: theme.tint }]}>
            {showAll
              ? `Show the latest ${LIST_PREVIEW}`
              : `Show all ${newestFirst.length}`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

// Event items chart as occurrences per week — the display-mode control
// doesn't apply (a raw scatter of "1" carries no information). Every
// occurrence is listed under the chart, with its comment if it has one.
function EventChartCard(props: {
  item: CustomItem;
  color: string;
  onEdit: (target: EditTarget) => void;
}) {
  const theme = useTheme();
  const kind = customEntryKind(props.item.id);
  const entries = useQuery(entriesByKindOptions(kind));
  const all = entries.data ?? [];
  const points = weeklyCounts(
    all.map((e) => e.date),
    new Date(),
  );
  const title = `${props.item.icon} ${props.item.name}`;

  return (
    <Surface style={styles.card}>
      <Text style={[styles.cardTitle, { color: theme.text }]}>
        {title} · per week
      </Text>
      {points.length === 0 ? (
        <Text style={[styles.empty, { color: theme.secondaryText }]}>
          Nothing logged yet.
        </Text>
      ) : (
        <BarChart points={points} color={props.color} />
      )}
      <EntryList
        entries={all}
        noTextLabel="No comment"
        onSelect={(entry) =>
          props.onEdit({
            entry,
            title,
            textRequired: false,
            placeholder: "Comment (optional)",
          })
        }
      />
    </Surface>
  );
}

// Quick notes have no chart, only the list.
function NotesCard(props: { onEdit: (target: EditTarget) => void }) {
  const theme = useTheme();
  const entries = useQuery(entriesByKindOptions(NOTE.id));
  const all = entries.data ?? [];
  const title = `${NOTE.icon} ${NOTE.name}s`;

  return (
    <Surface style={styles.card}>
      <Text style={[styles.cardTitle, { color: theme.text }]}>{title}</Text>
      {all.length === 0 ? (
        <Text style={[styles.empty, { color: theme.secondaryText }]}>
          Nothing logged yet.
        </Text>
      ) : (
        <EntryList
          entries={all}
          noTextLabel=""
          onSelect={(entry) =>
            props.onEdit({
              entry,
              title: `${NOTE.icon} ${NOTE.name}`,
              textRequired: true,
              placeholder: "What happened?",
            })
          }
        />
      )}
    </Surface>
  );
}

export function HistorySheet(props: { onClose: () => void }) {
  const theme = useTheme();
  const [mode, setMode] = useState<ChartMode>("raw");
  const enabledIds = useQuery(enabledSymptomIdsOptions());
  const customItems = useQuery(customItemsOptions());
  const custom = customItems.data ?? [];
  const enabledSymptoms = [
    ...SYMPTOMS.filter((s) => (enabledIds.data ?? []).includes(s.id)),
    ...custom
      .filter((item) => item.kind === "severity")
      .map(customItemToSymptom),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const customRating = custom.filter((item) => item.kind === "rating");
  const [editing, setEditing] = useState<EditTarget | null>(null);

  return (
    <SheetModal visible title="History" onClose={props.onClose}>
      <SegmentedControl
        segments={CHART_MODES}
        value={mode}
        onChange={setMode}
      />
      {/* Mood is high-is-good; stress/anxiety are high-is-bad.
          Custom ratings follow their own high-is-good switch. */}
      {METRICS.map((metric) =>
        metricChart(
          metric,
          mode,
          metric.id === "mood" ? theme.series.good : theme.series.bad,
        ),
      )}
      {customRating.map((item) =>
        metricChart(
          customItemToMetric(item),
          mode,
          item.highIsGood ? theme.series.good : theme.series.bad,
        ),
      )}
      {custom
        .filter((item) => item.kind === "numeric")
        .map((item) => (
          <NumericChartCard
            key={item.id}
            item={item}
            mode={mode}
            color={theme.series.neutral}
          />
        ))}
      {enabledSymptoms.map((symptom) =>
        symptomChart(symptom, mode, theme.series.neutral),
      )}
      {custom
        .filter((item) => item.kind === "event")
        .map((item) => (
          <EventChartCard
            key={item.id}
            item={item}
            color={theme.series.neutral}
            onEdit={setEditing}
          />
        ))}
      <NotesCard onEdit={setEditing} />
      {editing !== null && (
        <EntryEditSheet
          key={editing.entry.id}
          entry={editing.entry}
          title={editing.title}
          textRequired={editing.textRequired}
          placeholder={editing.placeholder}
          onClose={() => setEditing(null)}
        />
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 8 },
  cardTitle: { fontWeight: "600" },
  empty: { fontSize: 13 },
  row: { gap: 1, paddingVertical: 8 },
  rowDate: { fontSize: 11 },
  noText: { fontStyle: "italic" },
  pressed: { opacity: 0.6 },
  showAll: { paddingTop: 8, fontSize: 15 },
});
