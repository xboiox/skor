"use client";

import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@/components/ui/styles";

interface ChangeFooterProps {
  isHydrated: boolean;
  busy: "preview" | "confirm" | null;
  hasPreview: boolean;
  /** Americano previews can be reshuffled. */
  canShuffle: boolean;
  canPreview: boolean;
  previewLabel?: string;
  onPreview: () => void;
  onBack: () => void;
  onConfirm: () => void;
}

/** Sticky actions: Preview first, then Shuffle again / Back / Confirm. */
export function ChangeFooter({
  isHydrated,
  busy,
  hasPreview,
  canShuffle,
  canPreview,
  previewLabel = "Preview change",
  onPreview,
  onBack,
  onConfirm,
}: ChangeFooterProps) {
  const disabled = !isHydrated || busy !== null;
  return (
    <div className="pb-safe border-border bg-background/95 sticky bottom-0 -mx-4 flex flex-col gap-3 border-t px-4 pt-3 backdrop-blur">
      {hasPreview ? (
        <>
          {canShuffle && (
            <button
              type="button"
              disabled={disabled}
              onClick={onPreview}
              className={SECONDARY_BUTTON_CLASS}
            >
              {busy === "preview" ? "Shuffling…" : "Shuffle again"}
            </button>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={onBack}
              className={`${SECONDARY_BUTTON_CLASS} w-28`}
            >
              Back
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={onConfirm}
              className={PRIMARY_BUTTON_CLASS}
            >
              {busy === "confirm" ? "Saving…" : "Confirm"}
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          disabled={disabled || !canPreview}
          onClick={onPreview}
          className={PRIMARY_BUTTON_CLASS}
        >
          {busy === "preview" ? "Checking…" : previewLabel}
        </button>
      )}
    </div>
  );
}
