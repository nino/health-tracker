import { QueryClientProvider } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import { AppState } from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from "react-native-safe-area-context";

import { syncAtStartup, syncOnForeground } from "./src/app/health";
import { drainLocations } from "./src/app/location";
import { queryClient } from "./src/app/queryClient";
import { telemetry } from "./src/app/telemetry";
import { MainScreen } from "./src/ui/MainScreen";
import { ThemeProvider, useTheme } from "./src/ui/theme";
import { primeReduceMotion } from "./src/ui/useReduceMotion";
import { useMountEffect } from "./src/ui/useMountEffect";

export function App() {
  useMountEffect(() => {
    telemetry.flushPending();
    primeReduceMotion();
    telemetry.capture({ name: "app_opened" });
    void syncAtStartup(queryClient);
    void drainLocations();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        syncOnForeground();
        void drainLocations();
      }
    });
    return () => subscription.remove();
  });

  return (
    // Without initialMetrics the provider renders nothing until native
    // reports the insets, which costs a cold start a blank frame (and a
    // round trip) before the main screen can mount.
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MainScreen />
          <ThemedStatusBar />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function ThemedStatusBar() {
  const theme = useTheme();
  return <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />;
}
