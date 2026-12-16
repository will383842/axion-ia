/**
 * SOURCE UNIQUE de l'estimation « requête → prospect » (lot G3, plan G).
 *
 * Aucun outil ne sait dire quelle recherche a fait venir quelle personne : Google ne donne ni
 * l'identité ni le parcours. Ce module ne prétend donc pas le MESURER, il l'ESTIME, et tout ce qu'il
 * rend porte `estime: true`. Méthode : les demandes (rendez-vous réservés et formulaires) dont la
 * page d'arrivée est connue sont comptées PAR PAGE ; chaque page répartit ses demandes entre ses
 * requêtes au prorata des clics Google que chacune lui apporte. C'est une répartition
 * proportionnelle, pas une attribution : une requête n'est jamais reliée à une personne.
 *
 * Données déjà collectées, rien de nouveau : requêtes Google × page (`GscPageRequeteJour`), page
 * d'arrivée posée après « Accepter » (`RendezVousArrivee`, `details.funnel.arrivee.pa` d'un formulaire).
 * JAMAIS de donnée personnelle : seuls des comptes par chemin public quittent la base (la requête SQL
 * sur les formulaires ne lit que le chemin d'arrivée, aucune colonne de contact). Seuil des petits
 * nombres : « moins de 3 », comme l'onglet Prospects — une page à 1 ou 2 demandes n'est pas répartie.
 *
 * Lecture seule. Une source illisible rend une erreur à l'appelant (« indisponible », jamais 0).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { filtrerInterdits } from "../donnees/interdits";
import { PLANCHER_IMPRESSIONS_REQUETE } from "../ecran/requetes";

/** Seuil des petits nombres, le même que l'onglet Prospects (décision du 07/12). */
export const SEUIL_PETITS_NOMBRES = 3;
export const JOURS_ESTIMATION = 90;
/** Requêtes affichées au plus. */
export const MAX_REQUETES_PROSPECT = 20;
/** Garde-fou mémoire : atteint ⇒ lecture en erreur (« indisponible »), jamais une coupe muette. */
export const LIMITE_LIGNES = 100_000;
const MS_JOUR = 86_400_000;

export interface ClicsRequetePage {
  readonly requete: string;
  readonly chemin: string;
  readonly clics: number;
  readonly impressions: number;
}

export interface DemandesPage {
  /** Chemin public de la page d'arrivée. */
  readonly chemin: string;
  readonly demandes: number;
}

export interface LigneRequeteProspect {
  readonly requete: string;
  readonly clics: number;
  /** Prospects estimés (entier, ≥ 3). */
  readonly prospectsEstimes: number;
  readonly estime: true;
}

export interface EstimationRequeteProspect {
  readonly estime: true;
  readonly jours: number;
  /** Demandes dont la page d'arrivée est connue, ou `"moins de 3"` sous le seuil. */
  readonly demandesAttribuees: number | "moins de 3";
  /** Requêtes dont l'estimation atteint le seuil, de la plus forte à la plus faible. */
  readonly lignes: ReadonlyArray<LigneRequeteProspect>;
  /** Requêtes sous le seuil : nombre seulement, jamais détaillées. */
  readonly sousSeuil: number | "moins de 3";
  /** Aucune demande attribuée à une page : arrivée éteinte, sans accord, ou pas encore de demande. */
  readonly vide: boolean;
}

/** `/fr/blog/x/` → `/fr/blog/x` ; sans requête ni ancre ; la racine reste `/`. */
export function normaliserChemin(brut: string): string {
  const sans = brut.split(/[?#]/, 1)[0] ?? "";
  return sans.length > 1 ? sans.replace(/\/+$/, "") : sans;
}

/** Zéro reste zéro (comme l'onglet Prospects) ; seuls 1 et 2 sont masqués. */
const masquer = (n: number): number | "moins de 3" =>
  n > 0 && n < SEUIL_PETITS_NOMBRES ? "moins de 3" : n;

/**
 * Fonction PURE. Les pages à moins de 3 demandes ne sont pas réparties (un 1 ou un 2 pourrait
 * désigner un visiteur précis) ; les requêtes d'affichage rare (< 3 impressions) et celles qui
 * portent un mot interdit sont écartées comme dans l'écran des requêtes.
 */
export function estimerProspectsParRequete(
  clics: ReadonlyArray<ClicsRequetePage>,
  demandes: ReadonlyArray<DemandesPage>,
  jours: number = JOURS_ESTIMATION,
): EstimationRequeteProspect {
  const parPage = new Map<string, number>();
  for (const d of demandes) {
    const c = normaliserChemin(d.chemin);
    parPage.set(c, (parPage.get(c) ?? 0) + d.demandes);
  }
  const totalDemandes = [...parPage.values()].reduce((s, n) => s + n, 0);

  const impressionsParRequete = new Map<string, number>();
  for (const l of clics) {
    impressionsParRequete.set(
      l.requete,
      (impressionsParRequete.get(l.requete) ?? 0) + l.impressions,
    );
  }
  const retenues = filtrerInterdits(
    clics.filter(
      (l) => (impressionsParRequete.get(l.requete) ?? 0) >= PLANCHER_IMPRESSIONS_REQUETE,
    ),
  ).retenues;

  // Clics de chaque page (somme de ses requêtes) : le dénominateur de la répartition.
  const clicsParPage = new Map<string, number>();
  for (const l of retenues) {
    const c = normaliserChemin(l.chemin);
    clicsParPage.set(c, (clicsParPage.get(c) ?? 0) + l.clics);
  }
  const estimeParRequete = new Map<string, { clics: number; estimation: number }>();
  for (const l of retenues) {
    const c = normaliserChemin(l.chemin);
    const d = parPage.get(c) ?? 0;
    const totalPage = clicsParPage.get(c) ?? 0;
    // Plafond : une requête ne peut pas amener plus de demandes qu'elle n'a apporté de clics.
    const part =
      d >= SEUIL_PETITS_NOMBRES && totalPage > 0 ? Math.min((d * l.clics) / totalPage, l.clics) : 0;
    const cur = estimeParRequete.get(l.requete) ?? { clics: 0, estimation: 0 };
    estimeParRequete.set(l.requete, {
      clics: cur.clics + l.clics,
      estimation: cur.estimation + part,
    });
  }
  // Une requête n'est NOMMÉE que si son estimation ET ses clics atteignent le seuil : une recherche
  // à 1 ou 2 clics (un nom de société ou de personne) ne s'affiche jamais, même avec « ≈ 3 prospects ».
  const estNommable = (v: { clics: number; estimation: number }): boolean =>
    Math.round(v.estimation) >= SEUIL_PETITS_NOMBRES && v.clics >= SEUIL_PETITS_NOMBRES;
  const toutes = [...estimeParRequete.entries()]
    .map(([requete, v]) => ({ requete, clics: v.clics, estimation: v.estimation }))
    .filter((v) => v.clics > 0);
  const atteignent = toutes
    .filter(estNommable)
    .sort((a, b) => b.estimation - a.estimation || a.requete.localeCompare(b.requete))
    .slice(0, MAX_REQUETES_PROSPECT);
  const sous = toutes.length - toutes.filter(estNommable).length;

  return {
    estime: true,
    jours,
    demandesAttribuees: masquer(totalDemandes),
    lignes: atteignent.map((v) => ({
      requete: v.requete,
      clics: v.clics,
      prospectsEstimes: Math.round(v.estimation),
      estime: true as const,
    })),
    sousSeuil: masquer(sous),
    vide: totalDemandes === 0,
  };
}

/* ───────────────────────────── Lecture ───────────────────────────── */

export type LecteurRequeteProspect = Pick<
  PrismaClient,
  "gscPageRequeteJour" | "gscRequete" | "rendezVousArrivee" | "$queryRaw"
>;

/** Clics par requête et par page (texte des requêtes joint à la main : aucune clé étrangère). */
export async function lireClicsRequetesParPage(
  db: Pick<PrismaClient, "gscPageRequeteJour" | "gscRequete">,
  depuis: Date,
): Promise<ClicsRequetePage[]> {
  const lignes = await db.gscPageRequeteJour.groupBy({
    by: ["requeteId", "chemin"],
    where: { typeRecherche: "web", date: { gte: depuis } },
    _sum: { clics: true, impressions: true },
    orderBy: { _sum: { impressions: "desc" } },
    take: LIMITE_LIGNES,
  });
  if (lignes.length === 0) return [];
  if (lignes.length >= LIMITE_LIGNES)
    throw new Error("requêtes trop nombreuses : lecture incomplète");
  const textes = await db.gscRequete.findMany({
    where: { id: { in: [...new Set(lignes.map((l) => l.requeteId))] } },
    select: { id: true, texte: true },
  });
  const parId = new Map(textes.map((t) => [t.id, t.texte]));
  const sortie: ClicsRequetePage[] = [];
  for (const l of lignes) {
    const requete = parId.get(l.requeteId);
    if (requete === undefined) continue;
    sortie.push({
      requete,
      chemin: l.chemin,
      clics: l._sum.clics ?? 0,
      impressions: l._sum.impressions ?? 0,
    });
  }
  return sortie;
}

/**
 * Demandes par page d'arrivée (canal Google seulement) : rendez-vous (`RendezVousArrivee`) et formulaires (chemin d'arrivée
 * du `details` JSON). Seuls des comptes par chemin sortent ; aucune colonne de contact n'est lue.
 */
export async function lireDemandesParPageArrivee(
  db: Pick<PrismaClient, "rendezVousArrivee" | "$queryRaw">,
  depuis: Date,
): Promise<DemandesPage[]> {
  const [rdv, formulaires] = await Promise.all([
    db.rendezVousArrivee.groupBy({
      by: ["pageArrivee"],
      // Seules les arrivées par la recherche Google sont réparties sur des requêtes Google.
      where: { createdAt: { gte: depuis }, pageArrivee: { not: null }, canalArrivee: "google" },
      _count: { _all: true },
    }),
    db.$queryRaw<Array<{ chemin: string | null; n: bigint | number }>>`
      SELECT details->'funnel'->'arrivee'->>'pa' AS chemin, COUNT(*) AS n
      FROM submissions
      WHERE submitted_at >= ${depuis}
        AND deleted_at IS NULL
        AND details->'funnel'->'arrivee'->>'pa' IS NOT NULL
        AND details->'funnel'->'arrivee'->>'ca' = 'google'
      GROUP BY 1`,
  ]);
  const sortie: DemandesPage[] = [];
  for (const r of rdv) {
    if (r.pageArrivee) sortie.push({ chemin: r.pageArrivee, demandes: r._count._all });
  }
  for (const f of formulaires) {
    if (f.chemin) sortie.push({ chemin: f.chemin, demandes: Number(f.n) });
  }
  return sortie;
}

export async function lireRequeteProspect(
  db: LecteurRequeteProspect,
  maintenant: Date,
): Promise<EstimationRequeteProspect> {
  const depuis = new Date(maintenant.getTime() - JOURS_ESTIMATION * MS_JOUR);
  const [clics, demandes] = await Promise.all([
    lireClicsRequetesParPage(db, depuis),
    lireDemandesParPageArrivee(db, depuis),
  ]);
  return estimerProspectsParRequete(clics, demandes);
}
