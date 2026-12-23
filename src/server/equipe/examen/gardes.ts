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

export interface TexteAffiche {
  readonly champ: string;
  readonly texte: string;
}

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
  /** Tout ce que la page affiche, avec le nom du champ : lu par la protection de la personne seulement. */
  readonly textesAffiches?: ReadonlyArray<TexteAffiche>;
  /** Ville propre de la fiche (« Grenoble » n'est interdit que hors de la ville propre). */
  readonly villePropre: string | null;
}

export type ResultatGardes = { ok: true } | { ok: false; codes: CodeGarde[] };

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const EMAIL_ESPACE =
  /[\p{L}\p{N}._%+-]+ ?@ ?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:fr|com|net|org|eu|io|pro|be|ch|info|biz)\b/iu;
const TELEPHONE = /(?:\+ ?33[ ./-]*|(?<!\d)0)[1-9](?:[ ./-]*\d){8}(?!\d)/;
const TELEPHONE_LIEN = /\bwa\.me\/\+?\d{8,}/i;
/** Une date écrite en chiffres n'est pas un numéro. */
const DATE_CHIFFRES = /(?<![\d./-])\d{1,2}([./-])\d{1,2}\1(?:19|20)\d{2}(?![./-]?\d)/g;
const LIEN = /https?:\/\/\S+|www\.\S+/i;
const RESEAU = /linkedin|instagram|facebook/i;
const PRIX =
  /(\d[\d\s.,]*\s?(€|euros?|EUR)|\b(HT|TTC)\b|\bgratuit|\btarif|\bprix\b|\bcommission|\bremise)/i;
const MENTION_IA =
  /(?:g[ée]n[ée]r[ée]|r[ée]dig[ée]|[ée]crit|cr[ée][ée]|produit)e?s? par (?:l'|l’|une? |des )?(?:ia|intelligence artificielle)|texte g[ée]n[ée]r[ée]/i;
const MOT_SIREN = /\b(?:siren|siret|rcs)\b[\s:.n°o-]*\d/i;
const ADRESSE_WEB = /(?:https?:\/\/|www\.)\S+/gi;
/** Neuf chiffres (ou quatorze), collés ou groupés par trois ; un millier n'en est pas un. */
const NUMERO_ENTREPRISE =
  /(?<!\d)(?:\d{9}(?:\d{5})?|(?<!\d[ .-])\d{3}([ .-])\d{3}\1\d{3}(?:\1?\d{5})?(?![ .-]\d{3}(?!\d)))(?!\d)/g;

/** Met les écritures équivalentes sous une seule forme avant de chercher. */
function normaliser(texte: string): string {
  return texte
    .normalize("NFKC")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[\p{Pd}\u2212]/gu, "-")
    .replace(/[\u2044\u2215]/g, "/")
    .replace(/\s+/g, " ")
    .replace(/ ?[[({] ?(?:at|arobase) ?[\])}] ?/gi, "@")
    .replace(/(?<=[\p{L}\p{N}]) arobase (?=[\p{L}\p{N}])/giu, "@")
    .replace(/\( ?0 ?\)/g, "")
    .replace(/(?<!\d)00 ?33(?=[ ./-]*[1-9])/g, "+33");
}

function contientEmail(texte: string): boolean {
  const t = normaliser(texte);
  return EMAIL.test(t) || EMAIL_ESPACE.test(t);
}

function contientTelephone(texte: string): boolean {
  const t = normaliser(texte);
  return TELEPHONE_LIEN.test(t) || TELEPHONE.test(t.replace(DATE_CHIFFRES, ";"));
}

function cleDeLuhn(chiffres: string): boolean {
  let somme = 0;
  for (let i = 0; i < chiffres.length; i++) {
    let n = Number(chiffres[chiffres.length - 1 - i]);
    if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    somme += n;
  }
  return somme > 0 && somme % 10 === 0;
}

export function contientNumeroEntreprise(texte: string): boolean {
  const t = normaliser(texte).replace(ADRESSE_WEB, ";");
  if (MOT_SIREN.test(t)) return true;
  return (t.match(NUMERO_ENTREPRISE) ?? []).some((s) => cleDeLuhn(s.replace(/\D/g, "")));
}

/** Un e-mail ou un téléphone dans l'un de ces textes (protection de la personne, jamais un simple conseil). */
export function contientEmailOuTelephone(textes: ReadonlyArray<string>): boolean {
  return textes.some((t) => contientEmail(t) || contientTelephone(t));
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
    contientEmailOuTelephone(textesPersonne) ||
    textesPersonne.some((t) => LIEN.test(t) || RESEAU.test(t))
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
