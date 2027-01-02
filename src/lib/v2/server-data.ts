import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getProfileById,
  listCustomAlertsForUser,
  listRemindersForUser,
} from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import type { CustomAlert, Reminder, UserProfile } from "@/lib/types";

export interface V2ServerBootstrap {
  user: UserProfile | null;
  reminders: Reminder[] | null;
  alerts: CustomAlert[] | null;
}

export async function getV2ServerBootstrap(options: {
  includeReminders?: boolean;
  includeAlerts?: boolean;
}): Promise<V2ServerBootstrap> {
  try {
    await connection();
    const store = await cookies();
    const token = store.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      return { user: null, reminders: null, alerts: null };
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      return { user: null, reminders: null, alerts: null };
    }
    const user = await getProfileById(payload.uid);
    if (!user || !user.is_active) {
      return { user: null, reminders: null, alerts: null };
    }

    const [reminders, alerts] = await Promise.all([
      options.includeReminders
        ? listRemindersForUser(user.id)
        : Promise.resolve(null),
      options.includeAlerts
        ? listCustomAlertsForUser(user.id)
        : Promise.resolve(null),
    ]);

    return { user, reminders, alerts };
  } catch {
    return { user: null, reminders: null, alerts: null };
  }
}
