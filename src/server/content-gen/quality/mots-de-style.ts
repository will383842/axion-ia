/**
 * Mots de style de la liste en base (`BannedPhrase`) réglés sur « bloquer » : « unique »,
 * « le meilleur »… Un emploi banal (« une source unique », « le meilleur moment ») ne doit pas
 * coûter 30 points : il devient un avertissement. La phrase reste bloquante quand elle promet
 * une supériorité de la maison ou de ses offres.
 *
 * Liste FERMÉE : tout autre motif de la base garde la sévérité réglée dans la console.
 * Un doute (la maison est nommée dans la phrase) garde le blocage.
 */
import { normaliserPourControle } from "@/lib/contenu/interdits-publication";

const MOTS_DE_STYLE: ReadonlySet<string> = new Set(
  [
    "unique",
    "uniques",
    "meilleur",
    "meilleure",
    "le meilleur",
    "la meilleure",
    "les meilleurs",
    "les meilleures",
    "revolutionnaire",
    "revolutionnaires",
    "incontournable",
    "incroyable",
    "exceptionnel",
    "exceptionnelle",
    "leader",
  ].map((m) => normaliserPourControle(m)),
);

export function estMotDeStyle(motif: string): boolean {
  return MOTS_DE_STYLE.has(normaliserPourControle(motif).trim());
}

/** La maison parle d'elle-même. */
const MAISON =
  /(?<![a-z0-9])(?:axion(?:-?ia)?(?:\.com)?|nous|notre|nos|on (?:est|reste) (?:le|la|les) meilleure?s?)(?![a-z0-9])/;

/** Ce que la maison vend ou est : « le meilleur cabinet », « une formation IA unique ». */
const OFFRE = String.raw`(?:cabinets?|agences?|consultants?|prestataires?|organismes?|experts?|expertises?|offres?|accompagnements?|formations?|audits?|interventions?|automatisations?|mises? en place|journee ia)`;
const STYLE = String.raw`(?:unique|meilleure?|revolutionnaire|incontournable|incroyable|exceptionnel(?:le)?)s?`;
const QUALIFIE_UNE_OFFRE = new RegExp(
  [
    // « le meilleur cabinet », « la meilleure des formations »
    String.raw`(?<![a-z])${STYLE} (?:des )?${OFFRE}(?![a-z])`,
    // « un accompagnement unique », « la formation IA est la plus incroyable »
    String.raw`(?<![a-z])${OFFRE}(?: (?:en |d')?ia)?(?: (?:est|sont|reste|restent))?(?: (?:vraiment|tout simplement|la plus|le plus))? ${STYLE}(?![a-z])`,
    // « leader de la formation IA »
    String.raw`(?<![a-z])leader [^.!?]{0,30}?(?:(?<![a-z])ia(?![a-z])|conseil|${OFFRE})`,
  ].join("|"),
);

/** « Axion-IA.com intervient. C'est le meilleur choix. » : le sujet vient de la phrase d'avant. */
const REPRISE =
  /^(?:c'est|ce cabinet|il (?:est|s'agit)|elle (?:est|reste)|un choix|une? (?:approche|expertise|savoir-faire|methode))(?![a-z])/;
const NOMME_LA_MAISON = /(?<![a-z0-9])axion(?:-?ia)?/;

export interface PhraseControlee {
  /** Phrase telle qu'écrite (pour l'avertissement). */
  readonly texte: string;
  /** Phrase normalisée (minuscules, sans accents). */
  readonly normalisee: string;
  /** Vrai : promesse de supériorité sur la maison ou ses offres. */
  readonly superiorite: boolean;
}

/** Découpe le texte en phrases et dit lesquelles parlent de la maison ou de ses offres. */
export function phrasesControlees(texte: string): PhraseControlee[] {
  const phrases = texte
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ texte: p, normalisee: normaliserPourControle(p) }));
  return phrases.map((p, i) => {
    const avant = phrases[i - 1]?.normalisee ?? "";
    const apres = phrases[i + 1]?.normalisee ?? "";
    const superiorite =
      MAISON.test(p.normalisee) ||
      QUALIFIE_UNE_OFFRE.test(p.normalisee) ||
      (REPRISE.test(p.normalisee) && NOMME_LA_MAISON.test(avant)) ||
      // « Le meilleur choix ? Axion-IA.com. »
      (p.normalisee.endsWith("?") && /^axion(?:-?ia)?/.test(apres));
    return { ...p, superiorite };
  });
}
