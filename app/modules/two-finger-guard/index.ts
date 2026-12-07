import { requireNativeView } from "expo";
import { Platform, View, type ViewProps } from "react-native";
import type { ComponentType } from "react";

// iOS only (see ios/TwoFingerGuardModule.swift); elsewhere a plain View.
export const TwoFingerGuard: ComponentType<ViewProps> =
  Platform.OS === "ios" ? requireNativeView("ExpoTwoFingerGuard") : View;
