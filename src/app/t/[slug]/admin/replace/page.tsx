import type { Metadata } from "next";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { ReplaceWizard } from "@/components/admin/replace-wizard";

export const metadata: Metadata = { title: "Replace a player", robots: { index: false } };

export default async function ReplacePage({
  params,
  searchParams,
}: PageProps<"/t/[slug]/admin/replace">) {
  const { slug } = await params;
  const { round } = await searchParams;
  const board = await loadRunningBoard(slug);
  const initialRound = typeof round === "string" && /^\d+$/.test(round) ? Number(round) : null;

  return (
    <AdminSubpage slug={slug} title="Replace a player">
      <ReplaceWizard board={board} initialRound={initialRound} />
    </AdminSubpage>
  );
}
