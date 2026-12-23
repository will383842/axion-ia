/**
 * Content Generator — doctrine sur TOUTE la surface d'une sortie.
 *
 * Avant l'audit du 24/10/2026, seul le corps (`bodyText`) était contrôlé, et
 * seul le SIREN bloquait. Ici on construit la liste des champs publiés (titre,
 * méta, slug, réponse directe, FAQ, point clé, avis d'expert, tags, attributs
 * alt/title, corps) et on décide quelles fautes sont « dures » (relecture
 * humaine obligatoire).
 *
 * Fonctions pures : aucune base, aucun Next.
 */

import type { GeneratorOutput } from "../generators/types";
import { detecterAnciensSlogans } from "@/lib/contenu/interdits-publication";
import type { InterditSurface } from "@/lib/contenu/interdits-publication";
import type { DoctrineCheckResult } from "./doctrine-check";
import {
  FORMULES_REFUSEES,
  FORMULES_REFUSEES_TITRE,
  formulesRefuseesTrouvees,
} from "../brand/formules-refusees";

export type SortiePourSurface = Pick<
  GeneratorOutput,
  | "title"
  | "metaTitle"
  | "metaDescription"
  | "slug"
  | "directAnswer"
  | "bodyHtml"
  | "bodyText"
  | "faq"
  | "keyTakeaway"
  | "expertQuote"
  | "tags"
>;

/** Valeurs des attributs alt="…" et title="…" (guillemets doubles ou simples). */
function attributsDepuisHtml(html: string): string {
  const valeurs: string[] = [];
  const re = /\b(?:alt|title)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (const m of (html ?? "").matchAll(re)) {
    const v = m[1] ?? m[2] ?? "";
    if (v.trim()) valeurs.push(v);
  }
  // Le point sépare les valeurs : les motifs `[^.!?]{0,n}` ne les enjambent pas.
  return valeurs.join(" . ");
}

/**
 * Construit les champs à contrôler. Les clés servent de nom de champ dans les
 * fautes et les journaux. La FAQ est éclatée par question et par réponse pour
 * désigner précisément le champ fautif (`faq[3].reponse`).
 */
export function surfaceDepuisSortie(output: SortiePourSurface): Record<string, string | undefined> {
  const champs: Record<string, string | undefined> = {
    titre: output.title,
    metaTitre: output.metaTitle,
    metaDescription: output.metaDescription,
    // Le slug est écrit avec des tirets : on les remplace par des espaces pour
    // que les motifs de plusieurs mots (« formations gratuites ») le voient.
    slug: (output.slug ?? "").replace(/-/g, " "),
    reponseDirecte: output.directAnswer,
    pointCle: output.keyTakeaway,
    avisExpert: output.expertQuote?.text,
    tags: (output.tags ?? []).join(" . "),
    attributs: attributsDepuisHtml(output.bodyHtml),
    corps: output.bodyText,
  };
  (output.faq ?? []).forEach((item, i) => {
    champs[`faq[${i}].question`] = item.question;
    champs[`faq[${i}].reponse`] = item.answer;
  });
  return champs;
}

export interface FauteDure {
  /** SIREN/SIRET/RCS, code d'interdit, `prix-non-SSOT:…` ou phrase de la base. */
  readonly code: string;
  readonly champ?: string;
  readonly extrait?: string;
}

export interface OptionsFautesDures {
  /** `hard_fault_gate.retainNonSsotPrice` : les prix hors grille deviennent durs. */
  readonly retainNonSsotPrice?: boolean;
  /**
   * Les phrases de la base `BannedPhrase` en `severity="block"` deviennent
   * dures. Désactivé par défaut : le contenu de la table n'est pas connu en
   * production (requête R9 du plan à lire avant d'activer).
   */
  readonly retainBannedPhraseBlock?: boolean;
}

/**
 * Liste les fautes dures : toute violation de surface, le SIREN, et (selon la
 * config) les prix hors grille et les phrases de la base en `block`.
 */
export function fautesDures(
  doctrine: Pick<DoctrineCheckResult, "blockingViolations">,
  violationsSurface: ReadonlyArray<InterditSurface>,
  opts: OptionsFautesDures = {},
): FauteDure[] {
  const fautes: FauteDure[] = [];
  for (const v of doctrine.blockingViolations) {
    if (v.pattern === "SIREN/SIRET/RCS") {
      fautes.push({ code: v.pattern });
    } else if (opts.retainNonSsotPrice === true && v.pattern.startsWith("prix-non-SSOT:")) {
      fautes.push({ code: v.pattern });
    } else if (opts.retainBannedPhraseBlock === true && v.origine === "phrase-base") {
      fautes.push({ code: v.pattern });
    }
  }
  for (const s of violationsSurface) {
    fautes.push({ code: s.code, champ: s.champ, extrait: s.extrait });
  }
  return fautes;
}

/** Texte des intertitres (h2 à h4) du corps HTML, séparés par un point. */
export function intertitresDepuisHtml(html: string): string[] {
  const out: string[] = [];
  for (const m of (html ?? "").matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)) {
    const t = (m[2] ?? "").replace(/<[^>]*>/g, " ").trim();
    if (t) out.push(t);
  }
  return out;
}

/**
 * Formules refusées par la direction (décisions du 16/12/2026) dans le titre, le metaTitle, la
 * méta-description et les intertitres. Ce sont des fautes DURES : la publication automatique
 * s'arrête (relecture, motif écrit). Le corps n'est pas concerné (avertissement seulement, un
 * fait réel cité tel quel reste permis). « chez vous » n'est refusé que dans un titre.
 */
export function fautesFormulesRefusees(
  output: Pick<SortiePourSurface, "title" | "metaTitle" | "metaDescription" | "bodyHtml">,
): FauteDure[] {
  const champs: Array<{ champ: string; texte: string; dansTitre: boolean }> = [
    { champ: "titre", texte: output.title ?? "", dansTitre: true },
    { champ: "metaTitre", texte: output.metaTitle ?? "", dansTitre: true },
    { champ: "metaDescription", texte: output.metaDescription ?? "", dansTitre: false },
    ...intertitresDepuisHtml(output.bodyHtml ?? "").map((texte, i) => ({
      champ: `intertitre[${i}]`,
      texte,
      dansTitre: true,
    })),
  ];
  const fautes: FauteDure[] = [];
  for (const c of champs) {
    if (!c.texte) continue;
    const liste = c.dansTitre
      ? [...FORMULES_REFUSEES, ...FORMULES_REFUSEES_TITRE]
      : FORMULES_REFUSEES;
    for (const f of formulesRefuseesTrouvees(c.texte, liste)) {
      fautes.push({
        code: `formule-refusee:${f.formule.formule}`,
        champ: c.champ,
        extrait: c.texte.slice(0, 80),
      });
    }
  }
  return fautes;
}

/**
 * Anciens slogans : faute dure SEULEMENT pour un contenu NEUF (`nouveauContenu: true`, passé par le
 * chemin de création du worker). Sans l'option, ou pour une régénération d'article existant : aucune
 * faute. Décision de Will : les contenus déjà publiés ne sont jamais re-contrôlés pour ces slogans.
 */
export function fautesAnciensSlogans(
  output: SortiePourSurface,
  opts: { readonly nouveauContenu?: boolean } = {},
): FauteDure[] {
  if (opts.nouveauContenu !== true) return [];
  const fautes: FauteDure[] = [];
  for (const [champ, valeur] of Object.entries(surfaceDepuisSortie(output))) {
    if (!valeur) continue;
    for (const d of detecterAnciensSlogans(valeur)) {
      fautes.push({ code: "ancien-slogan", champ, extrait: d.extrait });
    }
  }
  return fautes;
}
