"use client";

import React from "react";
import DashboardClassic from "@/app/DashboardClassic";
import type { CustomAlert, Reminder, UserProfile } from "@/lib/types";

export interface DashboardV2Props {
  initialUser?: UserProfile | null;
  initialReminders?: Reminder[] | null;
  initialAlerts?: CustomAlert[] | null;
}

export function DashboardV2(_props: DashboardV2Props) {
  return <DashboardClassic />;
}
