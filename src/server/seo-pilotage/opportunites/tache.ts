/**
 * Tâche hebdomadaire « opportunités » (lot 1 SEO-GSC, P7 branché).
 *
 * Lit les agrégats Search Console DÉJÀ collectés (aucun appel Google, aucun appel réseau), appelle
 * `analyser` (P7, pur) et écrit le résultat dans `seo_opportunites` de façon IDEMPOTENTE : la clé
 * unique (semaine × détecteur × cible) fait que deux passages la même semaine rendent les mêmes
 * lignes. Le recalcul d'une ligne ne touche jamais à son `etat` (une décision humaine « écartée »
 * ou « traitée » survit au passage suivant).
 *
 * L'interrupteur `CONTENT_PILOTAGE_SEO` est vérifié par le worker AVANT d'arriver ici : ce module
 * ne lit rien de lui-même tant qu'il est éteint.
 *
 * Confidentialité : `details` ne contient que des mesures, un `requeteId` et le motif fixe du
 * détecteur, jamais le texte d'une requête (il survivrait à la purge de `gsc_requetes`).
 *
 * Fenêtre : 28 jours ENTIÈREMENT couverts par des imports réussis (`fenetreHistorique`). Un jour
 * manquant ne devient jamais un zéro : sans fenêtre complète, la tâche saute.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { normaliserChemin, positionMoyenne, typePageDepuisChemin } from "../donnees";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { estVoulueDansIndex } from "../inventaire/conformite";
import { lireEtatsAttendus } from "../inventaire/etats-attendus";
import { lireClicsGoogleParChemin } from "../lecture-unique/clics-google";
import { fenetreHistorique } from "../recalcul";
import { analyser } from "./analyser";
import type { HistoriqueRequete, PageDeclin, PageVue } from "./detecteurs";
import { comparerPistes } from "./jamais-affichees";
import { estSignalement } from "./pistes-ouvertes";
import type { LigneRequete, Proposition, Signalement, TypePage } from "./types";

export type BaseOpportunites = Pick<
  PrismaClient,
  | "gscImportRun"
  | "gscPageJour"
  | "gscPageRequeteJour"
  | "gscRequete"
  | "siteRoute"
  | "seoOpportunite"
  | "seoUrlConnue"
  | "$transaction"
>;

export type IssueOpportunites =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly semaine: string;
      readonly propositions: number;
      readonly signalements: number;
      readonly ecrites: number;
    };

export interface DepsOpportunites {
  readonly prisma: BaseOpportunites;
  readonly maintenant?: () => Date;
}

const TYPE_RECHERCHE = "web";
const FENETRE_JOURS = 28;
const SOUS_FENETRES = 4;
/** Plancher d'impressions sur 28 jours pour retenir un couple (page, requête) : borne le volume. */
const IMPRESSIONS_MIN_LIGNE = 30;
/** Plafond de lignes lues par sous-fenêtre de 7 jours (les plus visibles d'abord). */
const LIGNES_MAX_PAR_SEMAINE = 50_000;
const PAGES_MAX = 20_000;
const ROUTES_MAX = 10_000;
const TEXTES_PAR_LOT = 2_000;
const ECRITURES_MAX = 1_000;
/** 2 000 lignes au plus, une par une : large, le défaut de Prisma (5 s) couperait un gros passage. */
const ECRITURE_DELAI_MS = 120_000;
const HISTORIQUE_JAMAIS_JOURS = 90;
/**
 * Le moteur P7 compare des URL ABSOLUES (`normaliserUrl` rend « » pour un chemin nu, et les
 * garde-fous traitent alors toute page comme illisible). Hôte fixe, jamais lu de l'environnement :
 * le résultat ne dépend que des données.
 */
const HOTE_SITE = "https://axion-ia.com";
const enUrl = (chemin: string): string => `${HOTE_SITE}${chemin}`;

/** Lundi de la semaine du jour donné, `AAAA-MM-JJ` (clé de semaine de la ligne). */
export function lundiDe(jour: string): string {
  const d = enDate(jour);
  const decalage = (d.getUTCDay() + 6) % 7;
  return ajouterJours(jour, -decalage);
}

/**
 * Le moteur garde son vocabulaire d'avant le lot 27 : les nouveaux types de mesure sont
 * ramenés à leur ancien rang pour que les règles du moteur ne changent pas.
 */
const TYPE_MOTEUR: Readonly<Record<string, TypePage>> = {
  galerie: "autre",
  tour_france: "autre",
  apporteur: "autre",
  video: "autre",
  accueil: "offre",
  journee_ia: "offre",
  outil: "offre",
  emploi: "institutionnel",
  avis: "institutionnel",
  equipe: "institutionnel",
  legal: "institutionnel",
};
function typeMoteur(chemin: string): TypePage {
  const t = typePageDepuisChemin(chemin);
  return TYPE_MOTEUR[t] ?? (t as TypePage);
}

interface Cumul {
  clics: number;
  impressions: number;
  positionSum: number;
}

function cumulerDans(m: Map<string, Cumul>, cle: string, c: Cumul): void {
  const cur = m.get(cle);
  if (cur) {
    cur.clics += c.clics;
    cur.impressions += c.impressions;
    cur.positionSum += c.positionSum;
  } else m.set(cle, { ...c });
}

interface CoupleAgrege extends Cumul {
  readonly chemin: string;
  readonly requeteId: number;
  semaines: number;
}

async function lireCouples(
  prisma: BaseOpportunites,
  fin: string,
): Promise<{
  couples: Map<string, CoupleAgrege>;
  /** Par requête et par sous-fenêtre : la page en tête (impressions maximales). */
  tetes: Map<number, (string | null)[]>;
  urlsParRequete: Map<number, Map<string, number>>;
}> {
  const couples = new Map<string, CoupleAgrege>();
  const tetes = new Map<number, (string | null)[]>();
  const urlsParRequete = new Map<number, Map<string, number>>();
  const parSemaine = new Map<number, Map<number, { chemin: string; impressions: number }>>();
  for (let i = 0; i < SOUS_FENETRES; i++) {
    const finSemaine = ajouterJours(fin, -7 * i);
    const lignes = await prisma.gscPageRequeteJour.groupBy({
      by: ["chemin", "requeteId"],
      where: {
        typeRecherche: TYPE_RECHERCHE,
        date: { gte: enDate(ajouterJours(finSemaine, -6)), lte: enDate(finSemaine) },
      },
      _sum: { clics: true, impressions: true, positionSum: true },
      orderBy: { _sum: { impressions: "desc" } },
      take: LIGNES_MAX_PAR_SEMAINE,
    });
    const tete = new Map<number, { chemin: string; impressions: number }>();
    for (const l of lignes) {
      const chemin = normaliserChemin(l.chemin);
      if (chemin === null) continue;
      const impressions = l._sum.impressions ?? 0;
      if (impressions <= 0) continue;
      const cle = `${chemin}\u0000${l.requeteId}`;
      const cur = couples.get(cle) ?? {
        chemin,
        requeteId: l.requeteId,
        clics: 0,
        impressions: 0,
        positionSum: 0,
        semaines: 0,
      };
      cur.clics += l._sum.clics ?? 0;
      cur.impressions += impressions;
      cur.positionSum += l._sum.positionSum ?? 0;
      cur.semaines += 1;
      couples.set(cle, cur);
      const urls = urlsParRequete.get(l.requeteId) ?? new Map<string, number>();
      urls.set(chemin, (urls.get(chemin) ?? 0) + impressions);
      urlsParRequete.set(l.requeteId, urls);
      const t = tete.get(l.requeteId);
      if (!t || impressions > t.impressions) tete.set(l.requeteId, { chemin, impressions });
    }
    parSemaine.set(i, tete);
  }
  // Ordre chronologique : la plus ancienne sous-fenêtre d'abord.
  for (let i = SOUS_FENETRES - 1; i >= 0; i--) {
    for (const [id, t] of parSemaine.get(i) ?? []) {
      const liste = tetes.get(id) ?? [];
      liste.push(t.chemin);
      tetes.set(id, liste);
    }
  }
  return { couples, tetes, urlsParRequete };
}

function bascules(liste: ReadonlyArray<string | null>): number {
  let n = 0;
  for (let i = 1; i < liste.length; i++) if (liste[i] !== liste[i - 1]) n++;
  return n;
}

async function lireTextes(
  prisma: BaseOpportunites,
  ids: readonly number[],
): Promise<Map<number, string>> {
  const textes = new Map<number, string>();
  for (let i = 0; i < ids.length; i += TEXTES_PAR_LOT) {
    const lot = ids.slice(i, i + TEXTES_PAR_LOT);
    const lignes = await prisma.gscRequete.findMany({
      where: { id: { in: lot } },
      select: { id: true, texte: true },
    });
    for (const l of lignes) textes.set(l.id, l.texte);
  }
  return textes;
}

async function lirePages(
  prisma: BaseOpportunites,
  debut: string,
  fin: string,
): Promise<Map<string, Cumul>> {
  const lignes = await lireClicsGoogleParChemin(prisma, {
    debut: enDate(debut),
    fin: enDate(fin),
    typeRecherche: TYPE_RECHERCHE,
    limite: PAGES_MAX,
  });
  const m = new Map<string, Cumul>();
  for (const l of lignes) {
    const chemin = normaliserChemin(l.chemin);
    if (chemin === null) continue;
    cumulerDans(m, chemin, {
      clics: l.clics,
      impressions: l.impressions,
      positionSum: l.positionSum,
    });
  }
  return m;
}

async function pagesDeclin(
  prisma: BaseOpportunites,
  fin: string,
  maintenant: Date,
): Promise<{ declin: PageDeclin[]; site: { clics: number; clicsPrecedents: number } } | null> {
  // 56 jours entièrement couverts, finissant le même jour : sinon pas de comparaison (jamais un zéro).
  const f56 = await fenetreHistorique(prisma, FENETRE_JOURS * 2, () => maintenant);
  if (!f56 || f56.fin !== fin) return null;
  const [cour, prec] = await Promise.all([
    lirePages(prisma, ajouterJours(fin, -(FENETRE_JOURS - 1)), fin),
    lirePages(
      prisma,
      ajouterJours(fin, -(2 * FENETRE_JOURS - 1)),
      ajouterJours(fin, -FENETRE_JOURS),
    ),
  ]);
  const declin: PageDeclin[] = [];
  let clics = 0;
  let clicsPrecedents = 0;
  for (const c of cour.values()) clics += c.clics;
  for (const p of prec.values()) clicsPrecedents += p.clics;
  for (const [chemin, c] of cour) {
    const p = prec.get(chemin);
    if (!p) continue;
    const position = positionMoyenne(c.positionSum, c.impressions);
    const positionPrecedente = positionMoyenne(p.positionSum, p.impressions);
    if (position === null || positionPrecedente === null) continue;
    declin.push({
      url: enUrl(chemin),
      clics: c.clics,
      clicsPrecedents: p.clics,
      position,
      positionPrecedente,
    });
  }
  return { declin, site: { clics, clicsPrecedents } };
}

async function pagesJamaisVues(
  prisma: BaseOpportunites,
  fin: string,
  maintenant: Date,
): Promise<PageVue[]> {
  // Sans 90 jours d'historique réel, « jamais affichée » serait une fausse alerte.
  const premier = await prisma.gscImportRun.findFirst({
    where: { typeRecherche: TYPE_RECHERCHE, statut: "reussi" },
    orderBy: { jour: "asc" },
    select: { jour: true },
  });
  if (!premier || enJour(premier.jour) > ajouterJours(fin, -(HISTORIQUE_JAMAIS_JOURS - 1)))
    return [];
  const [vues, routes] = await Promise.all([
    lirePages(prisma, ajouterJours(fin, -(HISTORIQUE_JAMAIS_JOURS - 1)), fin),
    prisma.siteRoute.findMany({
      where: {
        visibility: "public",
        status: "live",
        removedAt: null,
        pathRendered: { not: null },
        // `null` (jamais calculé) est gardé : l'inventaire tranche plus bas.
        OR: [{ isIndexable: true }, { isIndexable: null }],
      },
      select: { pathRendered: true, createdAt: true, isIndexable: true },
      take: ROUTES_MAX,
    }),
  ]);
  const parChemin = new Map<string, (typeof routes)[number]>();
  for (const r of routes) {
    // Une route EN est redirigée vers le FR : elle ne parle pas pour la page FR.
    if (!r.pathRendered || /^\/en(?:\/|$)/i.test(r.pathRendered)) continue;
    const chemin = normaliserChemin(r.pathRendered);
    if (chemin !== null && !parChemin.has(chemin)) parChemin.set(chemin, r);
  }
  const etats = await lireEtatsAttendus(prisma, [...parChemin.keys()]);
  const sortie: PageVue[] = [];
  for (const [chemin, r] of parChemin) {
    // Hors de Google exprès : « jamais affichée » y est l'état normal, pas une piste.
    if (!estVoulueDansIndex(etats.get(chemin), r.isIndexable)) continue;
    sortie.push({
      url: enUrl(chemin),
      typePage: typeMoteur(chemin),
      ageJours: Math.floor((maintenant.getTime() - r.createdAt.getTime()) / 86_400_000),
      impressions90j: vues.get(chemin)?.impressions ?? 0,
    });
  }
  return sortie;
}

interface LigneAEcrire {
  readonly detecteur: string;
  readonly cible: string;
  readonly typePage: string;
  readonly priorite: number;
  readonly details: Record<string, string | number | null>;
}

const SEUIL_PRIORITE = (n: number) => (Number.isFinite(n) ? n : 0);

/** Cible = chemin, suivi de `#<requeteId>` quand la ligne porte sur une requête (jamais son texte). */
function cibleDe(chemin: string, requeteId: number | null): string {
  return (requeteId === null ? chemin : `${chemin}#${requeteId}`).slice(0, 1000);
}

function versLignes(
  propositions: readonly Proposition[],
  signalements: readonly Signalement[],
  idParTexte: ReadonlyMap<string, number>,
): LigneAEcrire[] {
  const sortie = new Map<string, LigneAEcrire>();
  const poser = (l: LigneAEcrire) => {
    const k = `${l.detecteur}\u0000${l.cible}`;
    const cur = sortie.get(k);
    if (!cur || l.priorite > cur.priorite) sortie.set(k, l);
  };
  for (const p of propositions) {
    const id = p.requete ? (idParTexte.get(p.requete) ?? null) : null;
    const chemin = normaliserChemin(p.url);
    if (chemin === null || (p.requete && id === null)) continue;
    poser({
      detecteur: p.detecteur,
      cible: cibleDe(chemin, id),
      typePage: typeMoteur(chemin),
      priorite: SEUIL_PRIORITE(p.priorite),
      details: {
        action: p.action,
        motif: p.motif,
        gainClics: SEUIL_PRIORITE(p.gainClics),
        confiance: SEUIL_PRIORITE(p.confiance),
        effort: SEUIL_PRIORITE(p.effort),
        requeteId: id,
        pageCible: (p.pageCible && normaliserChemin(p.pageCible)) || null,
      },
    });
  }
  for (const s of signalements) {
    const id = s.requete ? (idParTexte.get(s.requete) ?? null) : null;
    const chemin = normaliserChemin(s.url);
    if (chemin === null || (s.requete && id === null)) continue;
    poser({
      detecteur: `${s.detecteur}-${s.kind}`,
      cible: cibleDe(chemin, id),
      typePage: typeMoteur(chemin),
      priorite: 0,
      details: {
        kind: s.kind,
        motif: s.motif,
        actionEvitee: s.actionEvitee ?? null,
        requeteId: id,
      },
    });
  }
  // Un plafond chacun : les signalements (priorité 0) passaient après toutes les pistes.
  const lignes = [...sortie.values()].sort(comparerPistes);
  return [
    ...lignes.filter((l) => !estSignalement(l.detecteur)).slice(0, ECRITURES_MAX),
    ...lignes.filter((l) => estSignalement(l.detecteur)).slice(0, ECRITURES_MAX),
  ];
}

export async function tacheOpportunites(deps: DepsOpportunites): Promise<IssueOpportunites> {
  const { prisma } = deps;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fenetre = await fenetreHistorique(prisma, FENETRE_JOURS, () => maintenant);
  if (!fenetre) return { issue: "saute", motif: "historique_incomplet" };
  const { fin } = fenetre;

  const { couples, tetes, urlsParRequete } = await lireCouples(prisma, fin);
  const retenus = [...couples.values()].filter((c) => c.impressions >= IMPRESSIONS_MIN_LIGNE);
  if (retenus.length === 0) return { issue: "saute", motif: "aucune_ligne" };

  const ids = [...new Set(retenus.map((c) => c.requeteId))].sort((a, b) => a - b);
  const textes = await lireTextes(prisma, ids);
  const idParTexte = new Map<string, number>();
  const lignes: LigneRequete[] = [];
  for (const c of retenus) {
    const requete = textes.get(c.requeteId);
    const position = positionMoyenne(c.positionSum, c.impressions);
    if (requete === undefined || position === null) continue;
    // Deux textes ne partagent jamais un id (le texte est unique) : la table inverse est sûre.
    idParTexte.set(requete, c.requeteId);
    lignes.push({
      requete,
      url: enUrl(c.chemin),
      typePage: typeMoteur(c.chemin),
      position,
      impressions: c.impressions,
      clics: c.clics,
      semainesPresentes: c.semaines,
    });
  }

  if (lignes.length === 0) return { issue: "saute", motif: "aucune_ligne" };

  const historiques: HistoriqueRequete[] = [];
  for (const [id, urls] of urlsParRequete) {
    const texte = textes.get(id);
    if (texte === undefined || urls.size < 2) continue;
    idParTexte.set(texte, id);
    historiques.push({
      requete: texte,
      bascules: bascules(tetes.get(id) ?? []),
      urls: [...urls].map(([url, impressions]) => ({ url: enUrl(url), impressions })),
    });
  }

  const comparaison = await pagesDeclin(prisma, fin, maintenant);
  const pages = await pagesJamaisVues(prisma, fin, maintenant);
  const sortie = analyser({
    lignes,
    historiques,
    declin: comparaison?.declin ?? [],
    pages,
    site: comparaison?.site ?? { clics: 0, clicsPrecedents: 0 },
  });

  const semaine = lundiDe(enJour(maintenant));
  const aEcrire = versLignes(sortie.propositions, sortie.signalements, idParTexte);
  // Tout ou rien : les écrans ne montrent que la dernière semaine écrite. Un passage coupé en route (un seul
  // essai par semaine) y cacherait sinon les pistes de la semaine d'avant.
  await prisma.$transaction(
    async (tx) => {
      for (const l of aEcrire) {
        await tx.seoOpportunite.upsert({
          where: {
            semaine_detecteur_cible: {
              semaine: enDate(semaine),
              detecteur: l.detecteur,
              cible: l.cible,
            },
          },
          // `etat` n'est volontairement PAS dans `update` : une décision humaine survit au recalcul.
          update: { typePage: l.typePage, priorite: l.priorite, details: l.details },
          create: {
            semaine: enDate(semaine),
            detecteur: l.detecteur,
            cible: l.cible,
            typePage: l.typePage,
            priorite: l.priorite,
            details: l.details,
          },
        });
      }
    },
    { maxWait: 10_000, timeout: ECRITURE_DELAI_MS },
  );
  return {
    issue: "fait",
    semaine,
    propositions: sortie.propositions.length,
    signalements: sortie.signalements.length,
    ecrites: aEcrire.length,
  };
}
