import { useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";

import { appDb, entryStore } from "../app/appDb";
import { setLocationTracking } from "../app/location";
import {
  customItemKeys,
  customItemsOptions,
  enabledSymptomIdsOptions,
  entryKeys,
  errorReportingOptions,
  locationTrackingOptions,
  settingsKeys,
  themeOptions,
} from "../app/queries";
import { reportError, telemetry } from "../app/telemetry";
import { SYMPTOMS } from "../catalog";
import { CUSTOM_KIND_LABELS, type CustomItem } from "../store/customItems";
import {
  optInToErrorReporting,
  optOutOfErrorReporting,
  setEnabledSymptomIds,
  setThemeId,
} from "../store/settings";
import { importEntriesFromJSON } from "../store/swiftImport";
import { toLocalDateString } from "../lib/dates";
import { type ThemeId } from "../lib/themeId";
import { CustomItemSheet } from "./CustomItemSheet";
import { SheetModal } from "./SheetModal";
import { applyThemeColorScheme, useTheme } from "./theme";
import { THEME_OPTIONS } from "./themes";
import { rowDivider, Surface } from "./Surface";
import { Text } from "./Text";

export function SettingsSheet(props: { onClose: () => void }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [importResult, setImportResult] = useState<string | null>(null);
  // null = closed, "new" = creating, otherwise editing that item.
  const [editing, setEditing] = useState<CustomItem | "new" | null>(null);
  const enabled = useQuery(enabledSymptomIdsOptions());
  const enabledSet = new Set(enabled.data ?? []);
  const customItems = useQuery(customItemsOptions());
  const errorReporting = useQuery(errorReportingOptions());
  const locationTracking = useQuery(locationTrackingOptions());

  const toggle = (id: string, on: boolean) => {
    const next = new Set(enabledSet);
    if (on) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setEnabledSymptomIds(appDb, [...next]);
    void queryClient.invalidateQueries({
      queryKey: settingsKeys.enabledSymptomIds,
    });
  };

  // Synchronous store write, then the cache: the whole app switches look in
  // the same frame, behind this sheet.
  const chooseTheme = (id: ThemeId) => {
    setThemeId(appDb, id);
    applyThemeColorScheme(id);
    queryClient.setQueryData(themeOptions().queryKey, id);
  };

  const toggleErrorReporting = (on: boolean) => {
    if (on) {
      optInToErrorReporting(appDb, randomUUID());
    } else {
      optOutOfErrorReporting(appDb);
    }
    void queryClient.invalidateQueries({
      queryKey: settingsKeys.errorReporting,
    });
  };

  const toggleLocationTracking = async (on: boolean) => {
    try {
      await setLocationTracking(on);
    } catch (error) {
      reportError(error, "location");
    }
    // Refetched either way: if access was refused the switch falls back.
    void queryClient.invalidateQueries({
      queryKey: settingsKeys.locationTracking,
    });
  };

  // Shared as a file, not an inline string: Android's share Intent has a
  // ~1 MB transaction limit that a few years of entries would exceed.
  const exportJSON = async () => {
    try {
      const file = new File(
        Paths.cache,
        `health-tracker-export ${toLocalDateString(new Date())}.json`,
      );
      if (file.exists) file.delete();
      file.write(entryStore.exportJSON());
      await Sharing.shareAsync(file.uri, { mimeType: "application/json" });
    } catch (error) {
      reportError(error, "export");
      setImportResult(`Export failed: ${String(error)}`);
    }
  };

  const importJSON = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: "application/json",
      });
      if (picked.canceled) return;
      // On web (the PR-screenshot harness) the asset carries a browser File;
      // expo-file-system can't read blob: URIs there.
      const asset = picked.assets[0];
      const json = asset.file
        ? await asset.file.text()
        : await new File(asset.uri).text();
      const { added, addedLocations, skippedUnknownKinds } =
        importEntriesFromJSON(entryStore, appDb, json);
      // entryKeys.all covers every byKind query and lastDates.
      void queryClient.invalidateQueries({ queryKey: entryKeys.all });
      void queryClient.invalidateQueries({ queryKey: customItemKeys.all });
      const what =
        addedLocations > 0
          ? `${added} entries and ${addedLocations} locations`
          : `${added} entries`;
      setImportResult(
        skippedUnknownKinds > 0
          ? `Imported ${what} (${skippedUnknownKinds} of an unknown type skipped).`
          : `Imported ${what}.`,
      );
    } catch (error) {
      // Import errors quote the file's contents after the first ": ", so
      // only the text before it goes out.
      telemetry.captureError(error, "import", { headlineOnly: true });
      setImportResult(`Import failed: ${String(error)}`);
    }
  };

  return (
    <SheetModal visible title="Settings" onClose={props.onClose}>
      <Text style={[styles.hint, { color: theme.secondaryText }]}>
        Appearance
      </Text>
      <Surface>
        {THEME_OPTIONS.map((option, index) => (
          <Pressable
            key={option.id}
            style={[styles.row, index > 0 && rowDivider(theme)]}
            onPress={() => chooseTheme(option.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: option.id === theme.id }}
          >
            <View style={styles.swatch}>
              {option.swatch.map((color, i) => (
                <View
                  key={i}
                  style={[
                    styles.swatchColor,
                    { backgroundColor: color, borderColor: theme.border },
                  ]}
                />
              ))}
            </View>
            <View style={styles.name}>
              <Text style={{ color: theme.text }}>{option.name}</Text>
              <Text style={[styles.hint, { color: theme.secondaryText }]}>
                {option.description}
              </Text>
            </View>
            {option.id === theme.id && (
              <Text style={{ color: theme.tint, fontWeight: "600" }}>✓</Text>
            )}
          </Pressable>
        ))}
      </Surface>
      <Surface>
        <Pressable style={styles.row} onPress={() => void exportJSON()}>
          <Text style={{ color: theme.tint }}>Export data as JSON</Text>
        </Pressable>
        <Pressable
          style={[
            styles.row,
            {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
            },
          ]}
          onPress={() => void importJSON()}
        >
          <Text style={{ color: theme.tint }}>Import JSON data</Text>
        </Pressable>
      </Surface>
      {importResult && (
        <Text style={[styles.hint, { color: theme.secondaryText }]}>
          {importResult}
        </Text>
      )}
      <Text style={[styles.hint, { color: theme.secondaryText }]}>
        Custom items always appear on the main screen; archive one to remove it
        (its history stays).
      </Text>
      <Surface>
        {(customItems.data ?? []).map((item, index) => (
          <Pressable
            key={item.id}
            style={[
              styles.row,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              },
            ]}
            onPress={() => setEditing(item)}
          >
            <Text style={styles.icon}>{item.icon}</Text>
            <Text style={[styles.name, { color: theme.text }]}>
              {item.name}
            </Text>
            <Text style={{ color: theme.secondaryText }}>
              {CUSTOM_KIND_LABELS[item.kind]}
            </Text>
          </Pressable>
        ))}
        <Pressable
          style={[
            styles.row,
            (customItems.data ?? []).length > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
            },
          ]}
          onPress={() => setEditing("new")}
        >
          <Text style={{ color: theme.tint }}>Add custom item…</Text>
        </Pressable>
      </Surface>
      <Text style={[styles.hint, { color: theme.secondaryText }]}>
        Enabled symptoms appear on the main screen.
      </Text>
      <Surface>
        {SYMPTOMS.map((symptom, index) => (
          <View
            key={symptom.id}
            style={[
              styles.row,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              },
            ]}
          >
            <Text style={styles.icon}>{symptom.icon}</Text>
            <Text style={[styles.name, { color: theme.text }]}>
              {symptom.name}
            </Text>
            <Switch
              trackColor={theme.switchOn ? { true: theme.switchOn } : undefined}
              value={enabledSet.has(symptom.id)}
              onValueChange={(on) => toggle(symptom.id, on)}
            />
          </View>
        ))}
      </Surface>
      <Surface>
        <View style={styles.row}>
          <Text style={[styles.name, { color: theme.text }]}>
            Send error reports
          </Text>
          <Switch
            trackColor={theme.switchOn ? { true: theme.switchOn } : undefined}
            value={errorReporting.data ?? false}
            onValueChange={toggleErrorReporting}
          />
        </View>
      </Surface>
      <Text style={[styles.hint, { color: theme.secondaryText }]}>
        Sends anonymous error reports (scrubbed error messages, app version,
        device OS), a count of app launches and how long each launch took, so
        bugs and slow starts can be fixed. Never your entries, notes, symptoms,
        mood or any other health data.
      </Text>
      {locationTracking.data && (
        <>
          <Surface>
            <View style={styles.row}>
              <Text style={[styles.name, { color: theme.text }]}>
                Record location
              </Text>
              <Switch
                trackColor={
                  theme.switchOn ? { true: theme.switchOn } : undefined
                }
                value={locationTracking.data.enabled}
                onValueChange={(on) => void toggleLocationTracking(on)}
              />
            </View>
          </Surface>
          <Text style={[styles.hint, { color: theme.secondaryText }]}>
            Records the places you stay at and larger moves between them, in the
            background, so they can be set against your entries later. Kept on
            this device and included in your JSON export; never sent anywhere.
            {locationTracking.data.blocked
              ? " Location access is off for this app in iOS Settings, so nothing can be recorded."
              : locationTracking.data.foregroundOnly
                ? " Location access is set to While Using; choose Always in iOS Settings to record in the background."
                : ""}
          </Text>
        </>
      )}
      {editing !== null && (
        <CustomItemSheet
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  icon: { fontSize: 18, width: 24, textAlign: "center" },
  swatch: { flexDirection: "row" },
  swatchColor: { width: 14, height: 28, borderWidth: StyleSheet.hairlineWidth },
  name: { flex: 1 },
});
