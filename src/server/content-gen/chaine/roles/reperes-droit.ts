/**
 * Repères de droit et de normes (module pur), contrôlés le 2026-12-31. Fournis au rédacteur, à l'expert
 * et au vérificateur SEULEMENT quand le sujet ou le texte en parle, même sans base de connaissances :
 * sans eux, le rédacteur recopie un cabinet privé périmé. Aucun contrôle bloquant ici.
 * Sources : règlements (UE) 2024/1689 et 2026/1744 (adresses ELI d'EUR-Lex), page ISO de la norme.
 * Mêmes faits que `quality/file-maj-articles-io.ts` (module d'entrées-sorties, non importable ici).
 */

import { encadrerDonnees } from "./commun";
import type { FaitSource } from "./collecteur-faits";

export const REPERES_CONTROLES_LE = "2026-12-31";

const PRIORITE = `Repère officiel contrôlé le ${REPERES_CONTROLES_LE}, prioritaire sur un cabinet privé`;
const JOURNAL = "Journal officiel de l'Union européenne";

const repere = (
  enonce: string,
  extrait: string,
  url: string,
  editeur: string,
  datePublication: string,
): FaitSource => ({
  enonce,
  extrait,
  url,
  editeur,
  datePublication,
  valeur: null,
  confiance: "haute",
  texteReference: true,
});

const AI_ACT_MODIFIE = repere(
  `${PRIORITE}. AI Act, article 4 (remplacé) et haut risque. N'écris jamais « garantir », « impose de former » ni « formation obligatoire ».`,
  "Règlement (UE) 2026/1744, publié au Journal officiel le 24 juillet 2026, en vigueur le 27 juillet 2026. Il remplace l'article 4 de l'AI Act : les fournisseurs et les déployeurs « prennent des mesures pour favoriser le développement de la maîtrise de l'IA par leur personnel » ; cette obligation « ne contraint pas […] à garantir un niveau spécifique ». Systèmes à haut risque : annexe III à partir du 2 décembre 2027, annexe I à partir du 2 août 2028.",
  "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
  JOURNAL,
  "2026-07-24",
);

const AI_ACT_TRANSPARENCE = repere(
  `${PRIORITE}. AI Act, article 50 : qui doit quoi.`,
  "Règlement (UE) 2024/1689, article 50, applicable depuis le 2 août 2026 (2 décembre 2026 pour le marquage par les systèmes déjà sur le marché). Paragraphe 1 (informer la personne qu'elle parle à une IA) et paragraphe 2 (marquer les contenus de synthèse) : obligations du fournisseur du système. Paragraphes 3 et 4 (dont hypertrucages et textes d'information du public) : obligations de l'entreprise qui utilise le système. Exception du paragraphe 4 pour les textes : l'obligation ne s'applique pas « lorsque le contenu généré par l'IA a fait l'objet d'un processus d'examen humain ou de contrôle éditorial et lorsqu'une personne physique ou morale assume la responsabilité éditoriale de la publication ».",
  "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
  JOURNAL,
  "2024-07-12",
);

const ISO_9001 = repere(
  `${PRIORITE}. ISO 9001 : ne donne ni date limite de transition ni contenu de clause sans autre source.`,
  "ISO 9001:2026, publiée en septembre 2026, succède à l'édition 2015. Les certificats ISO 9001:2015 restent valables pendant une période de transition, à confirmer avec l'organisme de certification.",
  "https://www.iso.org/standard/9001",
  "Organisation internationale de normalisation",
  "2026-09-16",
);

/** Motifs lus sur un texte sans accents, en minuscules, apostrophes droites. */
const IA = String.raw`\b(?:ia\b|intelligence artificielle)`;
const PARLE_AI_ACT = new RegExp(
  [
    String.raw`\bai[- ]act\b|\bia[- ]act\b|20(?:24\/1689|26\/1744)`,
    String.raw`(?:reglement|loi) europeen(?:ne)? (?:sur )?(?:l'|de l')?(?:ia\b|intelligence artificielle)`,
    String.raw`\breglement (?:sur )?(?:l')?${IA}`,
    String.raw`\barticle 50 (?:du |de l')(?:reglement europeen|reglement \(ue\))`,
    String.raw`obligations? de transparence[^.?!]{0,60}(?:chatbot|agent conversationnel|${IA})`,
    String.raw`maitrise de l'(?:ia\b|intelligence artificielle)|hypertrucage|deepfake`,
    // « La formation à l'IA est-elle obligatoire ? », « Former… à l'IA : une obligation ? »
    String.raw`\bform(?:ation|er|e|es|ent)\b[^.?!]{0,60}${IA}[^.?!]{0,60}\bobligat(?:ion|oire)`,
    String.raw`\bobligat(?:ion|oire)s?\b[^.?!]{0,60}\bform(?:ation|er)\b[^.?!]{0,40}${IA}`,
    String.raw`formation ia obligatoire`,
  ].join("|"),
);
const PARLE_ISO_9001 = /\biso[\s-]*9001\b/;

export function reperesPour(textes: ReadonlyArray<string | null | undefined>): FaitSource[] {
  const lu = textes
    .filter(Boolean)
    .join(" \n ")
    .replace(/<[^>]*>|&nbsp;/g, " ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ");
  return [
    ...(PARLE_AI_ACT.test(lu) ? [AI_ACT_MODIFIE, AI_ACT_TRANSPARENCE] : []),
    ...(PARLE_ISO_9001.test(lu) ? [ISO_9001] : []),
  ];
}

/** Ajoute au dossier les repères des textes donnés. En tête : un extrait du dossier à la même adresse prime. */
export function avecReperes<E extends { readonly faits: ReadonlyArray<FaitSource> }>(
  e: E,
  textes: ReadonlyArray<string | null | undefined>,
): E {
  const neufs = reperesPour(textes).filter((r) => !e.faits.some((f) => f.enonce === r.enonce));
  return neufs.length === 0 ? e : { ...e, faits: [...neufs, ...e.faits] };
}

/** Bloc de prompt du rédacteur et de l'expert ; vide quand le sujet n'en parle pas. */
export function blocsReperes(textes: ReadonlyArray<string | null | undefined>): string[] {
  const reperes = reperesPour(textes);
  if (reperes.length === 0) return [];
  return [
    "Repères de droit et de normes (bloc reperes-droit) : ils font partie du dossier de preuves, se citent avec leur lien et priment sur toute page de cabinet privé.",
    encadrerDonnees(
      "reperes-droit",
      reperes.map((r) => `- ${r.enonce} [${r.editeur}, ${r.url}] « ${r.extrait} »`).join("\n"),
    ),
  ];
}
