// Ancienne adresse d'une relecture (`relecture/<id de la file>`) : la fiche se lit désormais sous
// `article/j-<jobId>`. Relecture inconnue : 404. L'accès est déjà gardé par le layout.
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { cleFiche, lienFiche } from "@/features/console-contenus/contrat";

export const dynamic = "force-dynamic";

export default async function PageRelecture({
  params,
}: {
  params: Promise<{ adminPrefix: string; id: string }>;
}) {
  const { adminPrefix, id } = await params;
  const ligne = /^[A-Za-z0-9_-]{1,64}$/.test(id)
    ? await prisma.reviewQueue.findUnique({ where: { id }, select: { jobId: true } })
    : null;
  if (!ligne) notFound();
  redirect(lienFiche(adminPrefix, cleFiche("j", ligne.jobId)));
}
