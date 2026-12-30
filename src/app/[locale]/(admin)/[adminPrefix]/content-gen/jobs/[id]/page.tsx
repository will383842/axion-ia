/**
 * Content Generator — Job detail timeline (§ 12.1quinquies v1.9).
 */

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getJob } from "@/server/actions/content-gen/jobs";
import { peutContinuerArticle } from "@/server/content-gen/queue/budget-article";
import {
  coutCumuleJobUsd,
  coutHorsVerificationWebJobUsd,
} from "@/server/content-gen/providers/blog-claude-ledger";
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

  // Dépense déjà faite, pour annoncer le vrai maximum du bouton de rallonge.
  // Un plafond posé sur le job compte TOUTES ses lignes, vérification web comprise.
  const plafonne =
    typeof (job.inputPayload as { plafondJobUsd?: unknown } | null)?.plafondJobUsd === "number";
  const lireDepense = plafonne ? coutCumuleJobUsd : coutHorsVerificationWebJobUsd;
  const depenseUsd = peutContinuerArticle(job)
    ? await lireDepense(id).catch(() => undefined)
    : undefined;

  return (
    <>
      <JobDetailV2
        job={job}
        adminPrefix={adminPrefix}
        dejaLancee={deja === "1"}
        depenseUsd={depenseUsd}
      />
      {chaine ? <PanneauChaine donnees={chaine} /> : null}
    </>
  );
}
