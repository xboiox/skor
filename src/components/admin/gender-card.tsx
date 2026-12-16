"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { GenderPicker } from "@/components/ui/gender";
import { useHydrated } from "@/hooks/use-hydrated";
import { apiRequest } from "@/lib/api-client";
import type { Gender } from "@/lib/validation/tournament";

interface GenderCardProps {
  tournamentId: string;
  player: { id: string; name: string; gender: Gender | null };
}

type SaveState = "idle" | "saving" | "saved";

/** Edit players → a player: sets their gender straight away (no preview; the schedule is untouched). */
export function GenderCard({ tournamentId, player }: GenderCardProps) {
  const router = useRouter();
  const isHydrated = useHydrated();
  const [gender, setGender] = useState<Gender | null>(player.gender);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);

  async function save(next: Gender | null) {
    const previous = gender;
    setGender(next);
    setSaveState("saving");
    setError(null);
    const result = await apiRequest<{ gender: Gender | null }>(
      `/api/tournaments/${tournamentId}/players/${player.id}`,
      { method: "PATCH", body: { gender: next } },
    );
    if (!result.success) {
      setGender(previous);
      setSaveState("idle");
      setError(result.error.message);
      return;
    }
    setSaveState("saved");
    router.refresh();
  }

  return (
    <section
      aria-labelledby="gender-heading"
      className="border-border bg-surface flex flex-col gap-3 rounded-xl border p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="gender-heading" className="font-bold">
          Gender
        </h2>
        <span role="status" className="text-success text-sm font-semibold">
          {saveState === "saved" ? "Saved" : ""}
        </span>
      </div>
      <GenderPicker
        name={player.name}
        value={gender}
        disabled={!isHydrated || saveState === "saving"}
        onChange={save}
      />
      <p className="text-muted text-sm">
        Saves straight away. Tap again to clear. Doesn&apos;t change the schedule.
      </p>
      <FieldError message={error ?? undefined} />
    </section>
  );
}
