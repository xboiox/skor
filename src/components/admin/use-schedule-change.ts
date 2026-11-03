"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api-client";
import type { SchedulePreview } from "@/server/tournaments/schedule-plan";

type ChangeResult = { readonly schedule: SchedulePreview | null };
type Busy = "preview" | "confirm" | null;

/**
 * Preview → Shuffle again → Confirm against `endpoint` (+ `/preview`). Each preview without a
 * seed is a new shuffle; Confirm sends the preview's seed and plan hash, and when the schedule
 * changed in the meantime a fresh preview is loaded next to the error.
 */
export function useScheduleChange<T extends ChangeResult>(endpoint: string) {
  const [preview, setPreview] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  async function requestPreview(body: object): Promise<void> {
    setBusy("preview");
    setError(null);
    const result = await apiRequest<T>(`${endpoint}/preview`, { method: "POST", body });
    setBusy(null);
    if (result.success) {
      setPreview(result.data);
      return;
    }
    setPreview(null);
    setError(result.error.message);
  }

  async function confirm(body: object): Promise<boolean> {
    const schedule = preview?.schedule;
    setBusy("confirm");
    setError(null);
    const result = await apiRequest<T>(endpoint, {
      method: "POST",
      body: schedule ? { ...body, seed: schedule.seed, planHash: schedule.planHash } : body,
    });
    setBusy(null);
    if (result.success) return true;
    if (result.error.code === "VERSION_CONFLICT") await requestPreview(body);
    setError(result.error.message);
    return false;
  }

  function reset() {
    setPreview(null);
    setError(null);
  }

  return { preview, error, busy, isBusy: busy !== null, requestPreview, confirm, reset };
}
