/**
 * Étage 0 de l'examen d'une page : les interdits. Code pur (aucun accès base, aucun réseau), gratuit, rejouable.
 * Un seul « non » ⇒ page bloquée, sans aucun forçage possible. Liste de codes FERMÉE : `CODES_GARDE`.
 *
 * Module neutre : il ne nomme pas la chaîne de rédaction et n'importe rien d'elle ; les motifs de coordonnée,
 * de prix et de mention automatique sont donc écrits ici (mêmes motifs que les contrôles de section).
 */
import { photoBloquePublication } from "@/features/apporteurs-reseau/page-equipe-regles";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { CODES_GARDE, type CodeGarde } from "./libelles";

export { CODES_GARDE, type CodeGarde };

/** Ce que l'étage 0 lit de la fiche et de ses textes. Tout est donné, rien n'est lu en base ici. */
export interface EtatGardes {
  readonly status: string;
  readonly apporteurReseauId: string | null;
  readonly publicationConsentVersion: string | null;
  readonly publicationConsentAt: Date | null;
  readonly withdrawnAt: Date | null;
  readonly erasureRequestedAt: Date | null;
  readonly photoKind: string;
  readonly photoConsentAt: Date | null;
  readonly photoValideeAt: Date | null;
  /** Un refus de page est actif (`team_page_refus.annule_at` nul). */
  readonly refusActif: boolean;
  /** Textes écrits par la personne (par question) : coordonnées, numéros, mots interdits y sont cherchés. */
  readonly textesPersonne: ReadonlyArray<string>;
  /** Autres textes visibles (titre, méta, réponse courte…) : numéros, mots interdits, mention automatique, prix. */
  readonly textesPage: ReadonlyArray<string>;
  /** Ville propre de la fiche (« Grenoble » n'est interdit que hors de la ville propre). */
  readonly villePropre: string | null;
}

export type ResultatGardes = { ok: true } | { ok: false; codes: CodeGarde[] };

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const TELEPHONE = /(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/;
const LIEN = /https?:\/\/\S+|www\.\S+/i;
const RESEAU = /linkedin|instagram|facebook/i;
const PRIX =
  /(\d[\d\s.,]*\s?(€|euros?|EUR)|\b(HT|TTC)\b|\bgratuit|\btarif|\bprix\b|\bcommission|\bremise)/i;
const MENTION_IA =
  /(?:g[ée]n[ée]r[ée]|r[ée]dig[ée]|[ée]crit|cr[ée][ée]|produit)e?s? par (?:l'|l’|une? |des )?(?:ia|intelligence artificielle)|texte g[ée]n[ée]r[ée]/i;
const MOT_SIREN = /\b(?:siren|siret|rcs)\b[\s:.n°o-]*\d/i;
/** Suite de chiffres, avec espaces, points ou espaces insécables entre eux. */
const SUITE_CHIFFRES = /\d(?:[\s  .]?\d)+/g;

function contientNumeroEntreprise(texte: string): boolean {
  if (MOT_SIREN.test(texte)) return true;
  for (const suite of texte.match(SUITE_CHIFFRES) ?? []) {
    const n = suite.replace(/\D/g, "").length;
    if (n === 9 || n === 14) return true;
  }
  return false;
}

/** Un e-mail ou un téléphone dans l'un de ces textes (protection de la personne, jamais un simple conseil). */
export function contientEmailOuTelephone(textes: ReadonlyArray<string>): boolean {
  return textes.some((t) => EMAIL.test(t) || TELEPHONE.test(t));
}

/**
 * Les codes qui ne dépendent que des textes : numéro d'entreprise, coordonnée (dans les textes de la personne),
 * mot interdit, mention automatique, prix. Appelée par `gardesLegales` et, sur une reprise, section par section.
 */
export function codesDeTextes(
  textesPersonne: ReadonlyArray<string>,
  textesPage: ReadonlyArray<string>,
  villePropre: string | null,
): CodeGarde[] {
  const codes = new Set<CodeGarde>();
  const tous = [...textesPersonne, ...textesPage];
  const dePersonne = new Set<string>(textesPersonne);
  if (tous.some(contientNumeroEntreprise)) codes.add("siren");
  if (
    textesPersonne.some((t) => EMAIL.test(t) || TELEPHONE.test(t) || LIEN.test(t) || RESEAU.test(t))
  ) {
    codes.add("coordonnee");
  }
  if (
    tous.some(
      (t) =>
        motsInterdits(t, "public", {
          villePropre,
          texteDePersonne: dePersonne.has(t),
          portee: "dur",
        }).length > 0,
    )
  ) {
    codes.add("mot_interdit");
  }
  if (tous.some((t) => MENTION_IA.test(t))) codes.add("mention_ia");
  if (tous.some((t) => PRIX.test(t))) codes.add("prix");
  return CODES_GARDE.filter((c) => codes.has(c));
}

/**
 * Avertissements NON bloquants : les mots d'organisation trouvés (« commercial », « recrutement »…), nommés
 * pour la console. Ne change jamais le résultat de `gardesLegales`.
 */
export function avertissementsMots(
  textesPersonne: ReadonlyArray<string>,
  textesPage: ReadonlyArray<string>,
  villePropre: string | null,
): string[] {
  const dePersonne = new Set<string>(textesPersonne);
  const trouves = new Set<string>();
  for (const t of [...textesPersonne, ...textesPage]) {
    for (const m of motsInterdits(t, "public", {
      villePropre,
      texteDePersonne: dePersonne.has(t),
      portee: "avertissements",
    }))
      trouves.add(m);
  }
  return [...trouves];
}

/** Étage 0 : les onze codes, rendus dans l'ordre de la liste fermée. Un seul « non » bloque la page. */
export function gardesLegales(etat: EtatGardes): ResultatGardes {
  const codes = new Set<CodeGarde>();
  // Même règle que `refusMiseEnLigne` (PUB-1a). Elle n'est pas importée : ce module est atteint par le worker,
  // et `publier.ts` importe `server-only`, qui n'existe pas hors de Next.
  const accordV2 =
    etat.apporteurReseauId === null ||
    etat.publicationConsentVersion === TEAM_CONSENT_VERSIONS.publication.apporteurV2.version;
  if (!accordV2 || etat.publicationConsentAt === null) {
    codes.add("accord_publication");
  }
  if (etat.status === "en_apercu") codes.add("apercu_en_cours");

  // Deux interdits distincts, tous deux bloquants : le consentement manque, ou la photo attend sa validation.
  if (etat.photoKind === "reelle" && etat.photoConsentAt === null) codes.add("consentement_image");
  if (photoBloquePublication(etat)) codes.add("photo_a_valider");
  if (etat.refusActif) codes.add("refus_page");
  if (
    etat.erasureRequestedAt !== null ||
    (etat.withdrawnAt !== null &&
      (etat.publicationConsentAt === null || etat.publicationConsentAt <= etat.withdrawnAt))
  ) {
    codes.add("retrait_effacement");
  }

  for (const c of codesDeTextes(etat.textesPersonne, etat.textesPage, etat.villePropre))
    codes.add(c);

  if (codes.size === 0) return { ok: true };
  // Ordre stable : celui de la liste fermée.
  return { ok: false, codes: CODES_GARDE.filter((c) => codes.has(c)) };
}
