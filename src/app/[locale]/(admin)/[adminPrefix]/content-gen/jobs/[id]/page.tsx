/**
 * Content Generator — Job detail timeline (§ 12.1quinquies v1.9).
 */

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getJob } from "@/server/actions/content-gen/jobs";
import { getPanneauChaineJob } from "@/server/actions/content-gen/chaine-editoriale";
import { JobDetailV2 } from "./_v2/JobDetailV2";
import { PanneauChaine } from "./_v2/PanneauChaine";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string; id: string }>;
  searchParams: Promise<{ deja?: string }>;
}

export default async function JobDetailPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const { deja } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const job = await getJob(id);
  if (!job) notFound();

  // Panneau « Chaîne » (lecture seule) : une panne de lecture ne casse jamais la page du job.
  const chaine = await getPanneauChaineJob(id).catch(() => null);

  return (
    <>
      <JobDetailV2 job={job} adminPrefix={adminPrefix} dejaLancee={deja === "1"} />
      {chaine ? <PanneauChaine donnees={chaine} /> : null}
    </>
  );
}
