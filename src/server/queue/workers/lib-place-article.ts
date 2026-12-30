/**
 * Le worker d'écriture tient le plafond d'articles du jour : l'orchestrateur et la reprise prévoient,
 * mais des articles reportés qui se réveillent ensemble le dépasseraient.
 */
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { publicationAutoPlan365Allumee } from "@/server/content-gen/plan-365/publication-auto";
import { estJobDuPlan } from "@/server/content-gen/plan-365/controle-doublon-io";
import {
  portPlacesArticlesReel,
  type PortPlacesArticles,
} from "@/server/content-gen/queue/place-article-io";
import { plafondArticlesDuJour } from "@/server/content-gen/queue/plafond-articles-jour";
import type { PolitiquesRelecture } from "@/server/content-gen/quality/relecture-obligatoire";
import {
  DEFAULT_DAILY_GENERATION_CAP,
  type DailyGenerationCap,
} from "@/server/content-gen/scheduler/anti-burst";

export interface ArticleAPlacer {
  readonly jobId: string;
  readonly campaignId: string | null;
  /** Charge du job en file (`job.data`) : porte la marque d'un lancement à la main. */
  readonly data: unknown;
  readonly inputPayload: unknown;
  readonly outputJsonRaw: unknown;
  readonly brouillonDejaPaye: boolean;
}

export type PlaceArticle =
  | { readonly retenu: false; readonly rendre: () => Promise<void> }
  | { readonly retenu: true; readonly message: string };

const SANS_PLACE: PlaceArticle = { retenu: false, rendre: async () => undefined };

function champs(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

/**
 * Jamais retenus : hors campagne, lancement à la main (génération à la demande, régénération d'un
 * article, relance depuis la console), brouillon déjà payé, réécriture d'un article déjà écrit.
 */
function exempte(a: ArticleAPlacer): boolean {
  const charge = champs(a.inputPayload);
  return (
    !a.campaignId ||
    a.brouillonDejaPaye ||
    champs(a.data)["lancementManuel"] === true ||
    charge["adhoc"] === true ||
    typeof charge["refreshArticleId"] === "string" ||
    typeof champs(a.outputJsonRaw)["judgeIssues"] === "string"
  );
}

export async function prendrePlaceArticle(
  a: ArticleAPlacer,
  port: PortPlacesArticles = portPlacesArticlesReel(),
): Promise<PlaceArticle> {
  if (exempte(a)) return SANS_PLACE;
  const [plafond, politiques] = await Promise.all([
    readContentGenConfig<DailyGenerationCap>("daily_generation_cap", DEFAULT_DAILY_GENERATION_CAP),
    readContentGenConfig<PolitiquesRelecture>("policies", {}),
  ]);
  const cap = plafondArticlesDuJour(
    plafond,
    politiques,
    estJobDuPlan(a.inputPayload) && publicationAutoPlan365Allumee(process.env),
  );
  let prise;
  try {
    prise = await port.prendre(a.jobId, cap);
  } catch (err) {
    // Redis illisible : on ne bloque pas l'article ici, la réservation d'argent qui suit décide déjà.
    console.warn(
      "[content-gen-worker] places d'articles illisibles (non bloquant):",
      err instanceof Error ? err.message : err,
    );
    return SANS_PLACE;
  }
  if (prise.etat === "pleine") {
    return {
      retenu: true,
      message: `Plafond d'articles du jour atteint (${cap}) — article reporté à demain matin (aucun essai consommé)`,
    };
  }
  if (prise.etat === "deja") return SANS_PLACE;
  const { jour } = prise;
  return {
    retenu: false,
    rendre: async () => {
      await port.rendre(a.jobId, jour).catch(() => undefined);
    },
  };
}
