/**
 * Lecture des chiffres de la section « Pilotage » du rapport hebdomadaire (P9).
 *
 * LECTURE SEULE sur les tables de la mesure (P2) : aucun appel à Google, aucun quota consommé,
 * aucune écriture. Éteint par défaut : sans `CONTENT_PILOTAGE_SEO="true"` (ou au build GitHub
 * Actions, base `stub.invalid`) rien n'est lu. Une table absente (P2021/P2022, le worker peut
 * atterrir avant la migration) ou toute panne rend « indisponible » — jamais des zéros.
 */
import type { PrismaClient } from "../../../prisma/generated/client";
import { ajouterJours, enDate, enJour } from "./ingestion/dates";
import { buildStub, pilotageSeoActif } from "./interrupteur";
import { lireClicsGoogleParChemin } from "./lecture-unique/clics-google";
import {
  comparerPistes,
  DETECTEURS_JAMAIS_AFFICHEE,
  lireJamaisAffichees,
} from "./opportunites/jamais-affichees";
import {
  dateFr,
  FENETRE_JOURS,
  type DonneesRapport,
  type EntreeSection,
  type OpportuniteRapport,
  type Totaux,
} from "./rapport";

type Deps = Pick<
  PrismaClient,
  | "gscImportRun"
  | "gscPageJour"
  | "seoOpportunite"
  | "gscRequete"
  | "gscPageRequeteJour"
  | "seoUrlConnue"
  | "siteRoute"
>;

const TYPE_RECHERCHE = "web";
/** Retard au-delà duquel la collecte est déclarée en panne (Google publie avec ~2-3 jours). */
const RETARD_MAX_JOURS = 4;
const FENETRE_REQUETE_JOURS = 28;
const OPPORTUNITES_MAX = 5;

async function totaux(
  deps: Deps,
  debut: string,
  fin: string,
  joursMesures: number,
): Promise<Totaux> {
  const lignes = await lireClicsGoogleParChemin(deps, {
    debut: enDate(debut),
    fin: enDate(fin),
    typeRecherche: TYPE_RECHERCHE,
  });
  return lignes.reduce<Totaux>(
    (t, l) => ({
      ...t,
      clics: t.clics + l.clics,
      impressions: t.impressions + l.impressions,
      positionSum: t.positionSum + l.positionSum,
      pages: t.pages + (l.impressions > 0 ? 1 : 0),
    }),
    { clics: 0, impressions: 0, positionSum: 0, pages: 0, joursMesures },
  );
}

/** Jours de `[debut, fin]` dont la collecte a réussi. */
function compterJours(reussis: ReadonlySet<string>, debut: string, fin: string): number {
  let n = 0;
  for (let j = debut; j <= fin; j = ajouterJours(j, 1)) if (reussis.has(j)) n++;
  return n;
}

function requeteIdDe(details: unknown): number | null {
  if (typeof details !== "object" || details === null) return null;
  const id = (details as Record<string, unknown>)["requeteId"];
  return typeof id === "number" && Number.isInteger(id) ? id : null;
}

async function opportunites(deps: Deps, fin: string | null): Promise<OpportuniteRapport[]> {
  const autres = await deps.seoOpportunite.findMany({
    // K10 : le détecteur `m` (corrections d'indexation « À valider ») n'est pas une piste du rapport.
    where: {
      etat: "ouverte",
      detecteur: { not: "m" },
      NOT: { detecteur: { in: DETECTEURS_JAMAIS_AFFICHEE } },
    },
    orderBy: [{ semaine: "desc" }, { priorite: "desc" }],
    take: OPPORTUNITES_MAX,
    select: { semaine: true, detecteur: true, cible: true, priorite: true, details: true },
  });
  const lignes = [...autres, ...(await lireJamaisAffichees(deps))]
    .sort((a, b) => b.semaine.getTime() - a.semaine.getTime() || comparerPistes(a, b))
    .slice(0, OPPORTUNITES_MAX);
  if (lignes.length === 0) return [];
  const derniere = lignes[0]!.semaine.getTime();
  const retenues = lignes.filter((l) => l.semaine.getTime() === derniere);
  const ids = [
    ...new Set(retenues.map((l) => requeteIdDe(l.details)).filter((i): i is number => i !== null)),
  ];
  const textes = new Map<number, string>();
  const affichages = new Map<number, number>();
  if (ids.length > 0 && fin) {
    const [reqs, sommes] = await Promise.all([
      deps.gscRequete.findMany({ where: { id: { in: ids } }, select: { id: true, texte: true } }),
      deps.gscPageRequeteJour.groupBy({
        by: ["requeteId", "chemin"],
        where: {
          typeRecherche: TYPE_RECHERCHE,
          requeteId: { in: ids },
          date: {
            gte: enDate(ajouterJours(fin, -(FENETRE_REQUETE_JOURS - 1))),
            lte: enDate(fin),
          },
        },
        _sum: { impressions: true },
      }),
    ]);
    for (const r of reqs) textes.set(r.id, r.texte);
    // MAXIMUM par page, jamais la somme : une requête vue sur deux pages compterait deux fois le
    // même affichage. C'est un minorant du vrai total, aligné sur le plancher par requête × page de P7.
    for (const s of sommes) {
      affichages.set(
        s.requeteId,
        Math.max(affichages.get(s.requeteId) ?? 0, s._sum.impressions ?? 0),
      );
    }
  }
  return retenues.map((l) => {
    const id = requeteIdDe(l.details);
    const trouve = id !== null && textes.has(id) && affichages.has(id);
    return {
      detecteur: l.detecteur,
      cible: l.cible,
      priorite: l.priorite,
      requete: trouve ? (textes.get(id) ?? null) : null,
      impressions28j: trouve ? (affichages.get(id) ?? null) : null,
    };
  });
}

async function sourcesIndisponibles(
  deps: Deps,
  fin: string | null,
  maintenant: Date,
): Promise<string[]> {
  const sortie: string[] = [];
  const aujourdhui = enJour(maintenant);
  // Couvre les deux fenêtres chiffrées (14 jours jusqu'à `fin`), et au moins les 14 derniers jours.
  const depuis =
    fin && fin < aujourdhui
      ? ajouterJours(fin, -(2 * FENETRE_JOURS - 1))
      : ajouterJours(aujourdhui, -2 * FENETRE_JOURS);
  const pasReussis = await deps.gscImportRun.findMany({
    where: {
      typeRecherche: TYPE_RECHERCHE,
      statut: { not: "reussi" },
      jour: { gte: enDate(depuis) },
    },
    select: { jour: true, statut: true },
    orderBy: { jour: "desc" },
  });
  for (const e of pasReussis) {
    const etat =
      e.statut === "echec" ? "en échec" : e.statut === "en_cours" ? "non terminée" : "incomplète";
    sortie.push(`Search Console : collecte du ${dateFr(enJour(e.jour))} ${etat}`);
  }
  if (fin !== null && fin < ajouterJours(aujourdhui, -RETARD_MAX_JOURS)) {
    sortie.push(`Search Console : dernière collecte réussie le ${dateFr(fin)} (en retard)`);
  }
  return sortie;
}

export async function collecterSectionPilotage(
  prisma: Deps,
  env: Readonly<Record<string, string | undefined>> = process.env,
  maintenant: () => Date = () => new Date(),
): Promise<EntreeSection> {
  if (!pilotageSeoActif(env) || buildStub(env)) return { etat: "eteint" };
  try {
    const dernier = await prisma.gscImportRun.findFirst({
      where: { typeRecherche: TYPE_RECHERCHE, statut: "reussi" },
      orderBy: { jour: "desc" },
      select: { jour: true },
    });
    const fin = dernier ? enJour(dernier.jour) : null;
    const debutCour = fin ? ajouterJours(fin, -(FENETRE_JOURS - 1)) : null;
    const finPrec = fin ? ajouterJours(fin, -FENETRE_JOURS) : null;
    const debutPrec = finPrec ? ajouterJours(finPrec, -(FENETRE_JOURS - 1)) : null;
    let reussis = new Set<string>();
    if (debutPrec && fin) {
      const runs = await prisma.gscImportRun.findMany({
        where: {
          typeRecherche: TYPE_RECHERCHE,
          statut: "reussi",
          jour: { gte: enDate(debutPrec), lte: enDate(fin) },
        },
        select: { jour: true },
      });
      reussis = new Set(runs.map((r) => enJour(r.jour)));
    }
    const [courante, precedente, opps, sources] = await Promise.all([
      fin && debutCour
        ? totaux(prisma, debutCour, fin, compterJours(reussis, debutCour, fin))
        : null,
      finPrec && debutPrec
        ? totaux(prisma, debutPrec, finPrec, compterJours(reussis, debutPrec, finPrec))
        : null,
      opportunites(prisma, fin),
      sourcesIndisponibles(prisma, fin, maintenant()),
    ]);
    const donnees: DonneesRapport = {
      fin,
      courante,
      precedente,
      opportunites: opps,
      sourcesIndisponibles: sources,
    };
    return { etat: "ok", donnees };
  } catch {
    // Table absente (fenêtre app/worker) ou panne : on l'annonce, on ne chiffre rien.
    console.error("[seo-pilotage] rapport : lecture impossible");
    return { etat: "indisponible" };
  }
}
