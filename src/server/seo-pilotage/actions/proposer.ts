/**
 * Propositions du pilotage SEO (P14), mode `proposition`. ÉTEINT par défaut : sans
 * `CONTENT_PILOTAGE_SEO=true` ET mode `proposition`, rien n'est produit (le mode `observation`,
 * valeur par défaut, ne propose jamais).
 *
 * Une proposition est une ligne `SeoModification` à l'état `proposee` : elle n'écrit RIEN sur le
 * site. Seule la validation d'un administrateur (`appliquer.ts`) l'applique, par le journal P13.
 * Aucun fichier n'est écrit (verrou de source) : les pages offre, légales, villes et
 * institutionnelles ne reçoivent que des recommandations (PLAN § 5.1).
 */
import { detecterInterdits } from "../adaptateur/axion-lib-contenu-interdits-publication";
import {
  cibleVerrouillee,
  hashTexte,
  JOURS_VERROU,
  LONGUEUR_MAX_META,
  MS_JOUR,
  TYPE_CIBLE_ARTICLE,
  type LecteurVerrou,
} from "./journal";
import { modeDepuisValeur, pilotageSeoActif } from "../interrupteur";

export const PLAFOND_PROPOSITIONS_OUVERTES = 10;
export const JOURS_EXPIRATION = 14;

/** Liste blanche des champs écrits après validation (méta des articles, colonnes bornées). */
export const CHAMPS_PROPOSABLES = ["metaTitle", "metaDescription"] as const;
export type ChampProposable = (typeof CHAMPS_PROPOSABLES)[number];
export const LONGUEUR_MAX: Readonly<Record<ChampProposable, number>> = LONGUEUR_MAX_META;

export type Traitement = "proposition" | "recommandation" | "interdit";

const TYPES_INTERDITS: ReadonlySet<string> = new Set([
  "offre",
  "legal",
  "accueil",
  "journee_ia",
  "outil",
]);
const TYPES_EN_BASE = new Set(["article", "actualite", "guide"]);

/** Matrice PLAN § 5.1, colonne « Titre / méta » : seuls les articles en base se proposent. */
export function traitementPourPage(typePage: string, action: string): Traitement {
  // Lot 27 : accueil, Journée IA et outils étaient des « offres » avant leur type propre.
  if (TYPES_INTERDITS.has(typePage)) return "interdit";
  if (action === "titre_meta" && TYPES_EN_BASE.has(typePage)) return "proposition";
  return "recommandation";
}

export type MotifRefus =
  "vide" | "inchange" | "trop_long" | "interdit" | "chiffre_nouveau" | "champ_non_autorise";

const CHIFFRES = /\d+(?:[.,\s  ]\d+)*/g;
const nombres = (t: string): Set<string> =>
  new Set((t.match(CHIFFRES) ?? []).map((n) => n.replace(/[\s  ]/g, "")));

/**
 * Contrôles d'un texte proposé : longueur, interdits, et REFUS de tout chiffre
 * absent du texte actuel (un prix ou un nombre inventé n'entre jamais).
 */
export function verifierTexteMeta(
  champ: string,
  actuel: string,
  propose: string,
): { readonly ok: true } | { readonly ok: false; readonly motif: MotifRefus } {
  if (!(CHAMPS_PROPOSABLES as ReadonlyArray<string>).includes(champ)) {
    return { ok: false, motif: "champ_non_autorise" };
  }
  const t = propose.trim();
  if (t.length === 0) return { ok: false, motif: "vide" };
  if (t === actuel.trim()) return { ok: false, motif: "inchange" };
  if (t.length > LONGUEUR_MAX[champ as ChampProposable]) return { ok: false, motif: "trop_long" };
  if (detecterInterdits(t, { actualite: false, financementPublicAutorise: false }).length > 0) {
    return { ok: false, motif: "interdit" };
  }
  const avant = nombres(actuel);
  for (const n of nombres(t)) if (!avant.has(n)) return { ok: false, motif: "chiffre_nouveau" };
  return { ok: true };
}

export async function annuleeRecemment(
  prisma: { seoModification: { findFirst(a: unknown): Promise<unknown> } },
  articleId: string,
  maintenant: Date,
): Promise<boolean> {
  const l = await prisma.seoModification.findFirst({
    where: {
      cibleType: TYPE_CIBLE_ARTICLE,
      cibleId: articleId,
      etat: "annulee",
      annuleeLe: { gt: new Date(maintenant.getTime() - JOURS_VERROU * MS_JOUR) },
    },
    select: { id: true },
  });
  return l !== null && l !== undefined;
}

export interface OpportuniteEntree {
  readonly id: string;
  readonly cible: string;
  readonly typePage: string;
  readonly action: string;
  readonly articleId?: string;
  readonly champ?: string;
  readonly raison: string;
}

export interface TraductionLue {
  readonly metaTitle: string | null;
  readonly metaDescription: string | null;
  readonly slug: string;
}

export interface DependancesProposer {
  readonly prisma: LecteurVerrou & {
    seoModification: {
      count(a: unknown): Promise<number>;
      create(a: unknown): Promise<{ id: string }>;
      updateMany(a: unknown): Promise<{ count: number }>;
    };
  };
  readonly lireTraduction: (articleId: string) => Promise<TraductionLue | null>;
  /** Produit le texte (appel au modèle, par la porte de plafonds existante). Ne lève pas. */
  readonly produireTexte: (
    o: OpportuniteEntree,
    actuel: string,
  ) => Promise<{ readonly texte: string; readonly coutUsd: number } | null>;
  /** Contrôle de conformité de l'équipe éditoriale (échec fermé : faux si doute). */
  readonly conforme: (texte: string) => Promise<boolean>;
  /** Valeur BRUTE de la clé `pilotage_seo` de la table de réglages du pilotage (`{ mode }`), pas la chaîne du mode. */
  readonly lireMode: () => Promise<unknown>;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export interface BilanProposer {
  readonly crees: number;
  readonly recommandations: ReadonlyArray<string>;
  readonly refus: ReadonlyArray<{ readonly id: string; readonly motif: string }>;
  readonly arret?: "eteint" | "observation" | "plafond";
}

/** Marque `expiree` toute proposition ouverte depuis plus de 14 jours. */
export async function expirerPropositions(
  prisma: DependancesProposer["prisma"],
  maintenant: Date,
): Promise<number> {
  const r = await prisma.seoModification.updateMany({
    where: {
      etat: "proposee",
      proposeeLe: { lte: new Date(maintenant.getTime() - JOURS_EXPIRATION * MS_JOUR) },
    },
    data: { etat: "expiree" },
  });
  return r.count;
}

export async function proposerModifications(
  d: DependancesProposer,
  opportunites: ReadonlyArray<OpportuniteEntree>,
  maintenant: Date,
): Promise<BilanProposer> {
  const vide = { crees: 0, recommandations: [], refus: [] } as const;
  if (!pilotageSeoActif(d.env)) return { ...vide, arret: "eteint" };
  const mode = modeDepuisValeur(await d.lireMode());
  // `auto_borne` propose aussi (sinon la file automatique se vide) : metaDescription seulement,
  // le titre reste une décision du dirigeant.
  if (mode !== "proposition" && mode !== "auto_borne") return { ...vide, arret: "observation" };
  const champsPermis: ReadonlyArray<string> =
    mode === "auto_borne" ? ["metaDescription"] : CHAMPS_PROPOSABLES;

  await expirerPropositions(d.prisma, maintenant);
  let ouvertes = await d.prisma.seoModification.count({ where: { etat: "proposee" } });
  let crees = 0;
  const recommandations: string[] = [];
  const refus: { id: string; motif: string }[] = [];
  let plafondAtteint = false;

  for (const o of opportunites) {
    const traitement = traitementPourPage(o.typePage, o.action);
    if (traitement === "interdit") {
      refus.push({ id: o.id, motif: "page_interdite" });
      continue;
    }
    if (traitement === "recommandation") {
      recommandations.push(o.id);
      continue;
    }
    if (ouvertes >= PLAFOND_PROPOSITIONS_OUVERTES) {
      plafondAtteint = true;
      continue;
    }
    const champ = o.champ ?? "";
    if (!o.articleId || !champsPermis.includes(champ)) {
      refus.push({ id: o.id, motif: "champ_non_autorise" });
      continue;
    }
    // Les applications de plus de 28 jours sortent de l'index unique partiel (sinon chaque passage
    // paierait un appel au modèle pour une création refusée).
    await d.prisma.seoModification.updateMany({
      where: {
        cibleType: TYPE_CIBLE_ARTICLE,
        cibleId: o.articleId,
        etat: "appliquee",
        appliqueeLe: { lte: new Date(maintenant.getTime() - JOURS_VERROU * MS_JOUR) },
      },
      data: { etat: "mesuree" },
    });
    // Pré-contrôle du verrou AVANT toute dépense ; une annulation de moins de 28 jours verrouille aussi.
    if (
      (await cibleVerrouillee(d.prisma, o.articleId, maintenant)) ||
      (await annuleeRecemment(d.prisma, o.articleId, maintenant))
    ) {
      refus.push({ id: o.id, motif: "verrou" });
      continue;
    }
    const tr = await d.lireTraduction(o.articleId);
    if (!tr) {
      refus.push({ id: o.id, motif: "traduction_absente" });
      continue;
    }
    const actuel = (champ === "metaTitle" ? tr.metaTitle : tr.metaDescription) ?? "";
    const produit = await d.produireTexte(o, actuel);
    if (!produit) {
      refus.push({ id: o.id, motif: "aucune_production" });
      continue;
    }
    const texte = produit.texte.trim();
    const verdict = verifierTexteMeta(champ, actuel, texte);
    if (!verdict.ok) {
      refus.push({ id: o.id, motif: verdict.motif });
      continue;
    }
    if (!(await d.conforme(texte))) {
      refus.push({ id: o.id, motif: "conformite" });
      continue;
    }
    try {
      await d.prisma.seoModification.create({
        data: {
          cibleType: TYPE_CIBLE_ARTICLE,
          cibleId: o.articleId,
          url: o.cible.slice(0, 1000),
          champ,
          avant: { valeur: actuel, slug: tr.slug },
          apres: { valeur: texte },
          hashAvant: hashTexte(actuel),
          hashApres: hashTexte(texte),
          etat: "proposee",
          origine: `opportunite:${o.id}`.slice(0, 40),
          raison: o.raison.slice(0, 500),
          recette: o.action.slice(0, 60),
          indicateur: "clics",
          coutUsd: produit.coutUsd,
        },
      });
      ouvertes += 1;
      crees += 1;
    } catch (err) {
      // Index unique partiel : une proposition ou application déjà en cours sur cette cible.
      if ((err as { code?: unknown }).code === "P2002") {
        refus.push({ id: o.id, motif: "verrou" });
        continue;
      }
      throw err;
    }
  }
  return plafondAtteint
    ? { crees, recommandations, refus, arret: "plafond" }
    : { crees, recommandations, refus };
}
