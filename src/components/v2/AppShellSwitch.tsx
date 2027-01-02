"use client";

import React from "react";
import { useUiMode } from "@/components/v2/UiProvider";
import { AppShellV2 } from "@/components/v2/AppShellV2";

export function AppShellSwitch({
  classic,
  children,
}: {
  classic: React.ReactNode;
  children: React.ReactNode;
}) {
  const mode = useUiMode();
  if (mode === "v2") {
    return <AppShellV2>{children}</AppShellV2>;
  }
  return <>{classic}</>;
}
