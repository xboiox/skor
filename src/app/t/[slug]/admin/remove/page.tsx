import type { Metadata } from "next";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { RosterChangeForm } from "@/components/admin/roster-change-form";

export const metadata: Metadata = { title: "Remove a player", robots: { index: false } };

export default async function RemovePlayerPage({ params }: PageProps<"/t/[slug]/admin/remove">) {
  const { slug } = await params;
  const board = await loadRunningBoard(slug);

  return (
    <AdminSubpage slug={slug} title="Remove a player">
      <RosterChangeForm board={board} action="remove" />
    </AdminSubpage>
  );
}
