"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { isOn, type UiMode, type V2Feature } from "@/lib/v2/flags";

const UiContext = createContext<UiMode>("classic");

export function UiProvider({
  mode,
  children,
}: {
  mode: UiMode;
  children: ReactNode;
}) {
  useEffect(() => {
    document.documentElement.setAttribute("data-ui", mode);
  }, [mode]);

  return <UiContext.Provider value={mode}>{children}</UiContext.Provider>;
}

export function useUiMode(): UiMode {
  return useContext(UiContext);
}

export function useV2(feature: V2Feature): boolean {
  return isOn(useContext(UiContext), feature);
}
