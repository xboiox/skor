"use client";

interface PlayerChoiceProps {
  label: string;
  players: readonly { id: string; name: string }[];
  value: string | null;
  onChange: (id: string) => void;
}

/** A grid of big name buttons (one choice), as in the replace wizard. */
export function PlayerChoice({ label, players, value, onChange }: PlayerChoiceProps) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold">{label}</h2>
      <div className="grid grid-cols-2 gap-2">
        {players.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={value === p.id}
            onClick={() => onChange(p.id)}
            className={`min-h-12 rounded-xl border px-3 font-bold ${
              value === p.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
    </section>
  );
}
