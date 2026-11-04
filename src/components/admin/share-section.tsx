import Link from "next/link";

export const SHARE_KINDS = ["public", "player", "admin"] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

const TILES: Record<ShareKind, { label: string; hint: string }> = {
  public: { label: "Public", hint: "Follow live" },
  player: { label: "Player", hint: "Enter scores" },
  admin: { label: "Admin", hint: "Co-hosts" },
};

/** Three tiles on Admin, each opening the share page of one link. */
export function ShareSection({ slug }: { slug: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">Share</h2>
      <div className="grid grid-cols-3 gap-3">
        {SHARE_KINDS.map((kind) => (
          <Link
            key={kind}
            href={`/t/${slug}/admin/share/${kind}`}
            className="border-border bg-surface flex min-h-20 flex-col items-center justify-center rounded-xl border px-2 text-center"
          >
            <span className="text-lg font-bold">{TILES[kind].label}</span>
            <span className="text-muted text-sm">{TILES[kind].hint}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
