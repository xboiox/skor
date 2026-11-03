import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { RosterChangeForm } from "@/components/admin/roster-change-form";

export const metadata: Metadata = { title: "Shuffle upcoming rounds", robots: { index: false } };

export default async function ShufflePage({ params }: PageProps<"/t/[slug]/admin/shuffle">) {
  const { slug } = await params;
  const board = await loadRunningBoard(slug);
  // Mexicano rounds follow the standings, so there is nothing to shuffle.
  if (board.tournament.matchType !== "americano") redirect(`/t/${slug}/admin`);

  return (
    <AdminSubpage slug={slug} title="Shuffle upcoming rounds">
      <RosterChangeForm board={board} action="shuffle" />
    </AdminSubpage>
  );
}
