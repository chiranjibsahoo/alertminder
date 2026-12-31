"use client";

import React from "react";
import RecordsClassic from "@/app/records/RecordsClassic";
import type { Reminder } from "@/lib/types";

export interface RecordsV2Props {
  initialReminders?: Reminder[] | null;
}

export function RecordsV2(_props: RecordsV2Props) {
  return <RecordsClassic />;
}
