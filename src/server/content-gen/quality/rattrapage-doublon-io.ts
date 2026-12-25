/**
 * AUD-L6-SUITES-DOUBLON : à la publication sans relecture, quand le contrôle de ressemblance par le
 * sens (B06) n'a pas pu tourner, le contrôle de doublon de SUJET (titres, lectures de base, aucun
 * appel payant) est rejoué une fois. S'il échoue aussi, une alerte part au plus une fois par jour,
 * par le même mécanisme que les alertes de budget et du guide absent.
 *
 * Le rejeu est livré ÉTEINT (`CONTENU_REJEU_DOUBLON_V1`). Allumé et quand il répond, une autre alerte
 * quotidienne signale que la comparaison par le sens est en panne.
 */
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { depsParDefaut, type DepsAlerteBudget } from "@/server/content-gen/alertes-budget";
import { refreshArticleIdDe } from "@/server/content-gen/lib/refresh";
import {
  STATUTS_EN_FILE,
  chercherDoublonSujet,
  lireArticlesPublies,
} from "@/server/content-gen/plan-365/controle-doublon-io";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import { notify } from "@/server/notifications";
import { titleOfPayload } from "./dedup-guard";
import { detecterDoublonSujet, normaliserSujet } from "./garde-doublon-sujet";

/**
 * Envoi non confirmé : le marqueur reste 20 minutes. Une alerte livrée mais dont la réponse a expiré
 * ne repart donc pas à chaque article, et une alerte vraiment perdue est retentée ensuite.
 */
const TTL_ENVOI_NON_PARTI_SEC = 20 * 60;

/** Même borne que la lecture de la file dans `plan-365/controle-doublon-io`. */
const LIMITE_FILE = 5000;

/**
 * Le rejeu change ce qui est publié : actif seulement si `CONTENU_REJEU_DOUBLON_V1` vaut exactement
 * « true ». Éteint : la dépendance n'est pas branchée, l'article est retenu comme avant le lot, sans
 * lecture de base en plus et sans aucune des deux alertes (une dépendance absente n'alertait pas).
 */
export function rejeuDoublonActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTENU_REJEU_DOUBLON_V1"] === "true";
}

/**
 * Contrôle par les TITRES seuls (aucun mot-clé) ; un rafraîchissement n'est pas comparé à l'article
 * qu'il remplace. Un titre vide n'a rien à comparer : `null`, journalisé, sans aucune lecture.
 * Lève si le contrôle ne peut pas répondre.
 */
export async function rejouerDoublonSujet(entree: {
  readonly jobId: string;
  readonly titre: string;
}): Promise<{ readonly detail: string } | null> {
  if (normaliserSujet(entree.titre) === "") {
    console.warn(JSON.stringify({ event: "porte_qualite.rejeu_titre_vide", jobId: entree.jobId }));
    return null;
  }
  const job = await prisma.contentGenJob.findUnique({
    where: { id: entree.jobId },
    select: { createdAt: true, inputPayload: true },
  });
  if (!job) throw new Error("job introuvable");
  const refresh = refreshArticleIdDe(job.inputPayload);
  const doublon = refresh
    ? await chercherDoublonRafraichissement(entree, job.createdAt, refresh)
    : await chercherDoublonSujet({
        titre: entree.titre,
        jobId: entree.jobId,
        jobCreeLe: job.createdAt,
        horsBlog: "signaler",
        surPanne: "lever",
      });
  return doublon ? { detail: doublon.detail } : null;
}

/**
 * Même corpus qu'à la publication (articles publiés et jobs en file créés avant), moins l'article
 * rafraîchi ET les autres jobs qui le rafraîchissent : ce n'est pas un doublon de sujet. Lève sur
 * panne de lecture.
 */
async function chercherDoublonRafraichissement(
  entree: { readonly jobId: string; readonly titre: string },
  jobCreeLe: Date,
  articleId: string,
) {
  const [publies, jobs] = await Promise.all([
    lireArticlesPublies({ exclureArticleId: articleId }),
    prisma.contentGenJob.findMany({
      where: {
        status: { in: [...STATUTS_EN_FILE] },
        id: { not: entree.jobId },
        createdAt: { lt: jobCreeLe },
      },
      orderBy: { createdAt: "desc" },
      take: LIMITE_FILE,
      select: { inputPayload: true },
    }),
  ]);
  const enFile = jobs.flatMap((j) => {
    if (refreshArticleIdDe(j.inputPayload) === articleId) return [];
    const titre = titleOfPayload(j.inputPayload);
    return titre ? [{ titre, slug: "", source: "en_file" as const }] : [];
  });
  return detecterDoublonSujet({ titre: entree.titre }, [
    ...publies.map((p) => ({ ...p, source: "publie" as const })),
    ...enFile,
  ]);
}

export function texteAlerteDoublonEnPanne(): string {
  return (
    "*Articles retenus : contrôle de doublon en panne*\n" +
    "Ni la comparaison par le sens ni le contrôle des titres n'ont répondu : les articles attendent une relecture, sans publication.\n" +
    "→ Voir le motif « porte_doublon_non_controle » dans la file de relecture."
  );
}

export function texteAlerteComparaisonSensEnPanne(): string {
  return (
    "*Comparaison par le sens en panne*\n" +
    "Les articles sont contrôlés par leurs titres seulement : il faut réparer la comparaison par le sens."
  );
}

type DepsAlerte = Pick<DepsAlerteBudget, "maintenant" | "poserMarqueur" | "envoyer"> & {
  /** Réécrit un marqueur déjà posé, avec une nouvelle durée de vie. */
  readonly reposerMarqueur: (cle: string, ttlSec: number) => Promise<void>;
};

/** Même forme que `poserMarqueur`, sans `NX` : la clé existe déjà. */
async function reposerMarqueur(cle: string, ttlSec: number): Promise<void> {
  await redis.set(cle, "1", "EX", ttlSec);
}

/**
 * `sendTelegram` répond « parti » même quand le plafond horaire a bloqué l'envoi : on passe donc par
 * `notify` avec `force`, et un envoi plafonné compte comme raté.
 */
async function envoyerAlerte(texte: string): Promise<boolean> {
  const r = await notify({
    category: "MONITORING_ALERT",
    severity: "warn",
    payload: { kind: "MONITORING", details: { legacyBody: texte } },
    sync: true,
    force: true,
  });
  return r.ok && r.rateLimited !== true;
}

/**
 * Au plus un envoi par jour de Paris et par sujet ; envoi raté : marqueur raccourci à 20 minutes.
 * Ne lève jamais.
 */
async function alerterUneFoisParJour(sujet: string, texte: string, deps?: DepsAlerte) {
  try {
    const d = deps ?? { ...depsParDefaut(), envoyer: envoyerAlerte, reposerMarqueur };
    const cle = `alerte-${sujet}:${jourParis(d.maintenant())}`;
    if (!(await d.poserMarqueur(cle, 2 * 86_400))) return;
    const parti = await d.envoyer(texte).catch(() => false);
    if (!parti) {
      // Le texte reste au moins dans le journal.
      console.warn(JSON.stringify({ event: "porte_qualite.alerte_non_envoyee", sujet, texte }));
      await d.reposerMarqueur(cle, TTL_ENVOI_NON_PARTI_SEC);
    }
  } catch (err) {
    console.warn(
      `[porte-qualite] alerte « ${sujet} » non envoyée:`,
      err instanceof Error ? err.message : err,
    );
  }
}

export async function alerterDoublonEnPanne(deps?: DepsAlerte): Promise<void> {
  await alerterUneFoisParJour("doublon-en-panne", texteAlerteDoublonEnPanne(), deps);
}

export async function alerterComparaisonSensEnPanne(deps?: DepsAlerte): Promise<void> {
  await alerterUneFoisParJour(
    "comparaison-sens-en-panne",
    texteAlerteComparaisonSensEnPanne(),
    deps,
  );
}
