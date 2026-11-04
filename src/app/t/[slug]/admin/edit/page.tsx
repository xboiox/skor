import type { Metadata } from "next";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { EditTournamentForm } from "@/components/admin/edit-tournament-form";

export const metadata: Metadata = { title: "Edit tournament", robots: { index: false } };

export default async function EditTournamentPage({ params }: PageProps<"/t/[slug]/admin/edit">) {
  const { slug } = await params;
  const board = await loadRunningBoard(slug);

  return (
    <AdminSubpage slug={slug} title="Edit tournament">
      <EditTournamentForm board={board} />
    </AdminSubpage>
  );
}
