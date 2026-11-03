import type { Metadata } from "next";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { RosterChangeForm } from "@/components/admin/roster-change-form";

export const metadata: Metadata = { title: "Add a player", robots: { index: false } };

export default async function AddPlayerPage({ params }: PageProps<"/t/[slug]/admin/add">) {
  const { slug } = await params;
  const board = await loadRunningBoard(slug);

  return (
    <AdminSubpage slug={slug} title="Add a player">
      <RosterChangeForm board={board} action="add" />
    </AdminSubpage>
  );
}
