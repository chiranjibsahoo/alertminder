"use client";

import React from "react";
import {
  Calendar,
  Car,
  CheckSquare,
  CreditCard,
  FileText,
  Landmark,
  Mail,
  Phone,
  RefreshCw,
  Shield,
  Zap,
} from "lucide-react";
import type { CustomAlertType, ReminderCategory } from "@/lib/types";

export function CategoryPillV2({ category }: { category: ReminderCategory }) {
  const label = category === "LIC/Insurance" ? "Insurance Policy" : category;

  let Icon = FileText;
  switch (category) {
    case "Insurance Policy":
    case "LIC/Insurance":
      Icon = Shield;
      break;
    case "Credit Card":
      Icon = CreditCard;
      break;
    case "Electricity/Utility":
      Icon = Zap;
      break;
    case "EMI":
      Icon = Landmark;
      break;
    case "Vehicle/PUC":
      Icon = Car;
      break;
    case "Renewal":
      Icon = RefreshCw;
      break;
    default:
      Icon = FileText;
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f4f8fd] text-[#10233f] border border-[#d5deea] text-xs font-semibold whitespace-nowrap">
      <Icon className="w-3.5 h-3.5 text-[#4a5d7a] shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function AlertTypePillV2({ type }: { type: CustomAlertType }) {
  let Icon = CheckSquare;
  switch (type) {
    case "Meeting":
      Icon = Calendar;
      break;
    case "Call":
      Icon = Phone;
      break;
    case "Email":
      Icon = Mail;
      break;
    default:
      Icon = CheckSquare;
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#f4f8fd] text-[#10233f] border border-[#d5deea] text-xs font-semibold whitespace-nowrap">
      <Icon className="w-3.5 h-3.5 text-[#4a5d7a] shrink-0" aria-hidden="true" />
      <span>{type}</span>
    </span>
  );
}
