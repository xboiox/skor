import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminSubpage, loadHostBoard } from "@/components/admin/admin-subpage";
import { CoHostList, type CoHostLink } from "@/components/admin/co-host-list";
import { ResetAdminLink } from "@/components/admin/reset-admin-link";
import { SHARE_KINDS, type ShareKind } from "@/components/admin/share-section";
import { LinkCard } from "@/components/share/link-card";
import { getSharedToken, listCoHostTokens } from "@/server/access/access-repository";
import { getEnv } from "@/server/env";
import { qrSvg } from "@/server/share/qr";
import { tournamentLinks } from "@/server/tournaments/links";

export const metadata: Metadata = { title: "Share", robots: { index: false } };

const COPY: Record<ShareKind, { title: string; description: string; share: string }> = {
  public: {
    title: "Public link",
    description:
      "Anyone can follow live scores and the leaderboard. Post it in the group chat or show the QR on a screen at the venue.",
    share: "live scores",
  },
  player: {
    title: "Player link",
    description:
      "Players open this, choose who they are and enter scores for their matches. Share it with the players only.",
    share: "join to enter scores",
  },
  admin: {
    title: "Admin link",
    description:
      "Opens Admin with every host control. Give it only to someone helping you run the event who isn't playing.",
    share: "admin",
  },
};

const isShareKind = (value: string): value is ShareKind =>
  (SHARE_KINDS as readonly string[]).includes(value);

export default async function SharePage({ params }: PageProps<"/t/[slug]/admin/share/[kind]">) {
  const { slug, kind } = await params;
  if (!isShareKind(kind)) notFound();
  const { ctx, host, board } = await loadHostBoard(slug);
  const { id, name } = board.tournament;
  const copy = COPY[kind];

  const token = kind === "public" ? null : await getSharedToken(ctx.db, id, kind);
  const links = tournamentLinks(getEnv().APP_URL, slug, {
    admin: kind === "admin" ? token : null,
    player: kind === "player" ? token : null,
  });
  const url = links[kind];
  const qr = url ? await qrSvg(url) : undefined;
  const isHost = host.coHostPlayerId === null;

  return (
    <AdminSubpage slug={slug} title={copy.title} backLabel="Done">
      {url ? (
        <LinkCard
          title={copy.title}
          description={copy.description}
          url={url}
          shareText={`${name} — ${copy.share}`}
          qrSvg={qr}
          isQrInitiallyOpen
        />
      ) : (
        <p className="border-border bg-surface text-muted rounded-xl border p-4">
          {kind === "admin"
            ? `This admin link was only shown when the tournament was created. ${isHost ? "Reset it" : "Ask the host to reset it"} to get a link you can share.`
            : "This link can't be shown again because the server key changed since the tournament was created."}
        </p>
      )}
      {kind === "admin" && isHost && <ResetAdminLink tournamentId={id} />}
      {kind === "admin" && <CoHosts ctx={ctx} board={board} slug={slug} />}
    </AdminSubpage>
  );
}

async function CoHosts({
  ctx,
  board,
  slug,
}: Pick<Awaited<ReturnType<typeof loadHostBoard>>, "ctx" | "board"> & { slug: string }) {
  const { APP_URL } = getEnv();
  const tokens = await listCoHostTokens(ctx.db, board.tournament.id);
  const coHosts: CoHostLink[] = await Promise.all(
    tokens.map(async ({ playerId, token }) => {
      const url = tournamentLinks(APP_URL, slug, { admin: token, player: null }).admin;
      return { playerId, url, qrSvg: url ? await qrSvg(url) : undefined };
    }),
  );
  return (
    <CoHostList
      tournamentId={board.tournament.id}
      tournamentName={board.tournament.name}
      players={board.players.filter((p) => p.status === "active")}
      coHosts={coHosts}
    />
  );
}
