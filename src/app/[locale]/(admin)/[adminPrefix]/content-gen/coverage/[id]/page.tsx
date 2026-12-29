/**
 * Content Generator — Coverage campaign detail (§ 25).
 */

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { SansAccesCampagnes } from "@/features/console-contenus/campagnes/acces";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import {
  cancelCampaign,
  getCampaign,
  incrementCampaignTarget,
  launchCampaign,
  pauseCampaign,
  resumeCampaign,
} from "@/server/actions/content-gen/coverage";
import { lienConsole } from "@/features/console-contenus/liens";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/server/actions/content-gen/_auth";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { lireAjout, type PlanAjout } from "@/server/content-gen/campaigns/ajout";
import { CoverageDetailV2 } from "./_v2/CoverageDetailV2";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string; id: string }>;
  searchParams?: Promise<{ ajouter?: string; ajoute?: string }>;
}

/** Nombre d'articles lu dans l'adresse : entier de 1 à 1000, sinon rien. */
function nombreArticles(v: string | undefined): number | null {
  const n = typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : 0;
  return n >= 1 && n <= 1000 ? n : null;
}

export default async function CampaignDetailPage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  if (!peutLancerCampagne(session.user.role)) {
    return (
      <AdminPageShell>
        <AdminPageHeader title="Campagne" />
        <SansAccesCampagnes />
      </AdminPageShell>
    );
  }

  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  const q = (await searchParams) ?? {};
  const demande = nombreArticles(q.ajouter);
  let ajout: PlanAjout | null = null;
  if (demande !== null) {
    try {
      await requireAdmin();
      ajout = await lireAjout(prisma, id, demande, new Date());
    } catch (e) {
      ajout = { ok: false, message: traduireErreurAction(e) };
    }
  } else if (q.ajouter !== undefined) {
    ajout = { ok: false, message: "Indiquez un nombre entier de 1 à 1000. Rien n'a été ajouté." };
  }

  return (
    <>
      <p style={{ margin: "0 0 12px" }}>
        <a href={lienConsole(adminPrefix, "campagnes")} data-testid="retour-console-contenus">
          ← Retour à la console contenus
        </a>
      </p>
      <CoverageDetailV2
        campaign={campaign}
        adminPrefix={adminPrefix}
        ajout={ajout}
        ajoutes={nombreArticles(q.ajoute)}
      />
    </>
  );
}

