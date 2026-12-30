// Aperçu d'un contenu à relire, chargé en iframe par l'écran de relecture de la console.
// Même accès que `api/content-gen/preview/[jobId]` : le jeton signé (10 min) est le seul secret ;
// jeton absent, faux, périmé ou d'un autre job : 404. En-têtes (SAMEORIGIN, no-store, noindex) :
// posés par `proxy.ts` (`ENTETES_APERCU_CONTENU`). Aucune mesure d'audience (`routes-privees.ts`).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { RenduApercu } from "@/components/admin/content-gen/apercu/RenduApercu";
import { ID_BANNIERE_CONSENTEMENT } from "@/lib/analytics/surface-console";
import { prisma } from "@/lib/prisma";
import { verifyPreviewToken } from "@/server/content-gen/shared/preview-token";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Aperçu",
  robots: { index: false, follow: false },
};

// Coquille publique masquée (l'aperçu montre la page, pas le site autour) ; liens inertes, sauf les
// ancres : cliquer remplacerait l'aperçu par une page que l'iframe n'a pas le droit d'afficher.
const CSS_APERCU = `
  header[data-chrome="entete-public"], footer[data-chrome="pied-public"],
  aside.bg-sage-soft, #${ID_BANNIERE_CONSENTEMENT} { display: none !important; }
  #main a:not([href^="#"]) { pointer-events: none; }
`.trim();

interface Props {
  params: Promise<{ locale: string; jobId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PageApercuContenu({ params, searchParams }: Props) {
  const { locale, jobId } = await params;
  const { t } = await searchParams;
  if (locale !== "fr" || typeof t !== "string") notFound();
  const jeton = verifyPreviewToken(t);
  if (!jeton || jeton.jobId !== jobId) notFound();
  setRequestLocale(locale);

  const job = await prisma.contentGenJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      contentType: true,
      anchorVilleSlug: true,
      inputPayload: true,
      templateId: true,
      createdAt: true,
      outputJsonRaw: true,
    },
  });
  if (!job || !job.outputJsonRaw) notFound();

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS_APERCU }} />
      <RenduApercu job={job} />
    </>
  );
}
