import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { AppError } from "@/lib/api-response";
import { requireHost } from "@/server/access/guards";
import { getAccessContext } from "@/server/http/request-context";
import { getTournamentBoard, type TournamentBoard } from "@/server/tournaments/board";
import { findLiveTournamentBySlug } from "@/server/tournaments/repository";

/** Host-only board of a running tournament; anyone else (or a finished event) goes to admin. */
export async function loadRunningBoard(slug: string): Promise<TournamentBoard> {
  const ctx = await getAccessContext();
  const tournament = await findLiveTournamentBySlug(ctx.db, slug);
  if (!tournament) notFound();
  try {
    await requireHost(ctx, tournament);
  } catch (err) {
    if (err instanceof AppError) redirect(`/t/${slug}/admin`);
    throw err;
  }
  const board = (await getTournamentBoard(ctx.db, tournament.id))!;
  if (board.tournament.status !== "active") redirect(`/t/${slug}/admin`);
  return board;
}

interface AdminSubpageProps {
  slug: string;
  title: string;
  children: ReactNode;
}

/** Header with Cancel back to admin, then a single-column form. */
export function AdminSubpage({ slug, title, children }: AdminSubpageProps) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader
        right={
          <Link
            href={`/t/${slug}/admin`}
            className="text-primary flex min-h-12 items-center px-3 font-semibold"
          >
            Cancel
          </Link>
        }
      />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-6">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {children}
      </main>
    </div>
  );
}
