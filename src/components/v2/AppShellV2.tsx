"use client";

import React from "react";
import { AppShell } from "@/components/AppShell";

export function AppShellV2({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
