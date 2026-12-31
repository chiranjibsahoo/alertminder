"use client";

import React from "react";
import AlertsClassic from "@/app/alerts/AlertsClassic";
import type { CustomAlert } from "@/lib/types";

export interface AlertsV2Props {
  initialAlerts?: CustomAlert[] | null;
}

export function AlertsV2(_props: AlertsV2Props) {
  return <AlertsClassic />;
}
