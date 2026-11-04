"use client";

import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@/components/ui/styles";
import { useHydrated } from "@/hooks/use-hydrated";
import { useHostAction } from "./use-host-action";

interface ResetAdminLinkProps {
  tournamentId: string;
}

/** Replaces the admin link after an in-page confirmation (the old link stops working). */
export function ResetAdminLink({ tournamentId }: ResetAdminLinkProps) {
  const isHydrated = useHydrated();
  const { run, error, isBusy } = useHostAction();
  const [isConfirming, setIsConfirming] = useState(false);

  async function reset() {
    if (await run("reset", `/api/tournaments/${tournamentId}/admin-link/reset`, "POST")) {
      setIsConfirming(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <FieldError message={error ?? undefined} />
      {isConfirming ? (
        <div className="border-danger bg-surface flex flex-col gap-3 rounded-xl border-2 p-4">
          <p className="font-semibold">
            Reset the admin link? The old admin link stops working. Co-host links keep working.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setIsConfirming(false)}
              className={`${SECONDARY_BUTTON_CLASS} w-28`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!isHydrated || isBusy}
              onClick={reset}
              className={PRIMARY_BUTTON_CLASS}
            >
              {isBusy ? "Resetting…" : "Reset"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={!isHydrated}
          onClick={() => setIsConfirming(true)}
          className={SECONDARY_BUTTON_CLASS}
        >
          Reset link
        </button>
      )}
    </div>
  );
}
