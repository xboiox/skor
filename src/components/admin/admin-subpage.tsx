import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { AppError } from "@/lib/api-response";
import { requireHost, type AccessContext, type HostAccess } from "@/server/access/guards";
import { getAccessContext } from "@/server/http/request-context";
import { getTournamentBoard, type TournamentBoard } from "@/server/tournaments/board";
import { findLiveTournamentBySlug } from "@/server/tournaments/repository";

export type HostBoard = {
  readonly ctx: AccessContext;
  readonly host: HostAccess;
  readonly board: TournamentBoard;
};

/** Host-only board of any tournament state; anyone else goes to admin (which explains). */
export async function loadHostBoard(slug: string): Promise<HostBoard> {
  const ctx = await getAccessContext();
  const tournament = await findLiveTournamentBySlug(ctx.db, slug);
  if (!tournament) notFound();
  let host: HostAccess;
  try {
    host = await requireHost(ctx, tournament);
  } catch (err) {
    if (err instanceof AppError) redirect(`/t/${slug}/admin`);
    throw err;
  }
  return { ctx, host, board: (await getTournamentBoard(ctx.db, tournament.id))! };
}

/** Host-only board of a running tournament; anyone else (or a finished event) goes to admin. */
export async function loadRunningBoard(slug: string): Promise<TournamentBoard> {
  const { board } = await loadHostBoard(slug);
  if (board.tournament.status !== "active") redirect(`/t/${slug}/admin`);
  return board;
}

interface AdminSubpageProps {
  slug: string;
  title: string;
  /** Shown left of the title, e.g. the player's crown. */
  titleIcon?: ReactNode;
  /** "Cancel" for forms; pages that change nothing say "Done". */
  backLabel?: string;
  /** Where Cancel / Done goes; the admin page unless the page sits deeper. */
  backHref?: string;
  children: ReactNode;
}

/** Header with Cancel back to admin (or `backHref`), then a single-column form. */
export function AdminSubpage({
  slug,
  title,
  titleIcon,
  backLabel = "Cancel",
  backHref,
  children,
}: AdminSubpageProps) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader
        right={
          <Link
            href={backHref ?? `/t/${slug}/admin`}
            className="text-primary flex min-h-12 items-center px-3 font-semibold"
          >
            {backLabel}
          </Link>
        }
      />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-6">
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight">
          {titleIcon}
          {title}
        </h1>
        {children}
      </main>
    </div>
  );
}
