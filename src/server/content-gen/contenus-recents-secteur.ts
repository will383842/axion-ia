/**
 * Contenus récents d'un secteur (lecture SEULE), pour varier les angles du guide de conviction.
 * Appelé par le worker uniquement quand `CONTENU_GUIDE_CONVICTION_V1` est allumé.
 */

import { OU_RETIRE_JAMAIS_PUBLIE } from "./publication/retrait-marque";
import { prisma } from "@/lib/prisma";
import { guideConvictionActif } from "./brand/guide-conviction";
import { publicDuJob } from "./kb/public-du-job";
import { sujetDepuisCharge } from "./chaine/branchement/execution-io";
import { PLAN_COMPLET } from "./plan-365/plan-complet";
import { tacheDuSujet } from "./plan-365/plan-365";
import { logStep } from "./shared/generation-log";
import type { CompanySize, OrganisationType } from "../../../prisma/generated/client";

export interface ContenuRecentSecteur {
  readonly titre: string;
  readonly tache?: string;
}

const FENETRE_JOURS = 180;
const MAX_CONTENUS = 20;

function texte(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

export async function chargerContenusRecentsSecteur(
  secteur: string,
  jobId: string,
): Promise<ContenuRecentSecteur[]> {
  const idsPlan = PLAN_COMPLET.filter((s) => s.secteurSlug === secteur).map((s) => s.id);
  const depuis = new Date(Date.now() - FENETRE_JOURS * 24 * 3600 * 1000);
  const jobs = await prisma.contentGenJob.findMany({
    where: {
      id: { not: jobId },
      createdAt: { gte: depuis },
      AND: [
        {
          OR: [
            {
              status: {
                notIn: ["failed", "cancelled", "quarantined_critical", "quarantined_factcheck"],
              },
            },
            OU_RETIRE_JAMAIS_PUBLIE,
          ],
        },
      ],
      OR: [
        { inputPayload: { path: ["targetSecteur"], equals: secteur } },
        ...idsPlan.map((id) => ({ inputPayload: { path: ["plan365", "id"], equals: id } })),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: MAX_CONTENUS,
    select: { inputPayload: true, outputBlogPostId: true },
  });
  const payloads = jobs.map((j) =>
    typeof j.inputPayload === "object" && j.inputPayload !== null
      ? (j.inputPayload as Record<string, unknown>)
      : {},
  );
  const titresDirects = payloads.map((p) => texte(p["title"]) ?? texte(p["primaryKeyword"]));
  const manquants = jobs
    .map((j, i) => (titresDirects[i] === undefined ? j.outputBlogPostId : null))
    .filter((id): id is string => typeof id === "string");
  const titresBase = new Map<string, string>();
  if (manquants.length > 0) {
    const lignes = await prisma.articleTranslation.findMany({
      where: { articleId: { in: manquants }, locale: "fr" },
      select: { articleId: true, title: true },
    });
    for (const l of lignes) titresBase.set(l.articleId, l.title);
  }
  const sortie: ContenuRecentSecteur[] = [];
  jobs.forEach((j, i) => {
    const titre =
      titresDirects[i] ?? (j.outputBlogPostId ? titresBase.get(j.outputBlogPostId) : undefined);
    if (!titre) return;
    const sujet = sujetDepuisCharge(payloads[i]);
    const tache = sujet ? tacheDuSujet(sujet) : null;
    sortie.push(tache ? { titre, tache } : { titre });
  });
  return sortie;
}

/**
 * Entrées du guide pour un job d'article : public déduit et contenus récents. Interrupteur éteint :
 * aucune requête, objet vide. Erreur de lecture : liste vide, jamais un job en échec.
 */
export async function entreesGuideConviction(a: {
  jobId: string;
  /** Seuls les articles du plan (`blog_from_title`) reçoivent le guide ; tout autre type : rien. */
  contentType?: string;
  size?: CompanySize | null | undefined;
  org?: OrganisationType | null | undefined;
  secteurPayload?: unknown;
  secteurPlan?: string | null | undefined;
}): Promise<{
  targetPublic?: string;
  secteur?: string;
  contenusRecentsSecteur: ContenuRecentSecteur[];
}> {
  if (a.contentType !== "blog_from_title" || !guideConvictionActif()) {
    return { contenusRecentsSecteur: [] };
  }
  const secteur =
    typeof a.secteurPayload === "string" ? a.secteurPayload : (a.secteurPlan ?? undefined);
  const targetPublic = publicDuJob({ size: a.size, org: a.org });
  let contenusRecentsSecteur: ContenuRecentSecteur[] = [];
  if (secteur) {
    try {
      contenusRecentsSecteur = await chargerContenusRecentsSecteur(secteur, a.jobId);
    } catch (err) {
      await logStep(
        a.jobId,
        "validation",
        `Contenus récents du secteur illisibles : ${err instanceof Error ? err.message : String(err)}`,
        {},
      ).catch(() => undefined);
    }
  }
  return {
    ...(targetPublic ? { targetPublic } : {}),
    ...(secteur ? { secteur } : {}),
    contenusRecentsSecteur,
  };
}
