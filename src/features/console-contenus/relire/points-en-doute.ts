// Phrases en doute d'un article à relire, et leur motif en français simple. Lecture pure et
// tolérante de `outputJsonRaw` (anciens jobs sans ces champs, valeurs mal formées) : jamais
// d'exception, jamais de HTML (le texte est rendu tel quel par React, donc échappé).

import { LIBELLES_CRITERES } from "@/server/content-gen/porte-qualite/libelles";
import { pointsNonForcables } from "@/server/content-gen/quality/refus-non-forcables";

export interface PointEnDoute {
  /** Phrase visée ; `null` quand le contrôle n'en désigne pas. */
  readonly phrase: string | null;
  readonly motif: string;
}

/** Codes de la chaîne éditoriale et de la doctrine, en français simple. */
const LIBELLES_CODES: Readonly<Record<string, string>> = {
  affirmation_a_nuancer: "Affirmation à nuancer",
  arret_chaine: "La rédaction s'est arrêtée avant la fin",
  fait_non_source: "Un fait ou un chiffre n'a pas de source",
  phrase_non_examinee: "Phrase non vérifiée",
  chiffre_hors_dossier: "Chiffre absent du dossier de sources",
  chiffre_sans_source: "Chiffre sans source",
  phrase_retiree: "Phrase retirée par la relecture automatique",
  marque_non_normalisee: "Nom de la marque mal écrit",
  regle_de_marque: "Règle de la marque non respectée",
  lien_non_autorise: "Lien non autorisé",
  lien_non_testable: "Lien impossible à tester",
  lien_mort: "Lien mort",
  faq_question_inventee: "Question de la FAQ inventée",
  faq_reponse_longueur: "Longueur d'une réponse de la FAQ",
  reponse_directe_longueur: "Longueur de la réponse directe",
  texte_cache: "Texte caché",
  conseil_faire_seul: "Conseil de le faire sans aide",
  longueur_hors_fourchette: "Longueur de l'article",
  "financement-interdit": "Financement interdit dans le texte",
  "SIREN/SIRET/RCS": "Numéro d'entreprise écrit dans le texte",
  "AxionIA / Axion IA": "Nom de la marque mal écrit",
  "temoignage-axion": "Témoignage présenté comme réel",
  "stat-fabriquée-Axion-IA": "Chiffre présenté comme un résultat d'Axion-IA.com",
  "promesse-garantie": "Promesse de résultat",
};

const A_VERIFIER = "Point à vérifier";
const MAX_POINTS = 30;
const MAX_TEXTE = 400;

const obj = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const texte = (v: unknown): string => {
  if (typeof v !== "string") return "";
  const t = v.replace(/\s+/g, " ").trim();
  return t.length > MAX_TEXTE ? `${t.slice(0, MAX_TEXTE)}…` : t;
};

/** Un identifiant interne (sans espace, avec `_`, `:`, `/` ou `-`) n'est pas une phrase à montrer. */
const estCodeBrut = (t: string): boolean => !/\s/.test(t) && /[_:/-]/.test(t);

function libelleCode(code: string): string | undefined {
  if (code.startsWith("prix-non-SSOT")) return "Prix hors de la grille des tarifs";
  return LIBELLES_CODES[code] ?? LIBELLES_CRITERES[code];
}

/** « code : explication » → libellé français ; code inconnu → « Point à vérifier » et le texte fourni. */
function motifLisible(brut: string, fourni: string): string {
  const m = /^([A-Za-z][\w/-]*)\s*:\s*(.*)$/.exec(brut);
  const code = m ? m[1]! : estCodeBrut(brut) ? brut : "";
  const suite = m ? m[2]! : code ? "" : brut;
  const titre = (code && libelleCode(code)) || (code || !suite ? A_VERIFIER : "");
  const details = [suite, fourni].filter((t) => t && !estCodeBrut(t));
  return [titre, ...new Set(details)].filter(Boolean).join(" : ") || A_VERIFIER;
}

function nomSection(section: unknown): string {
  if (typeof section === "number" && Number.isInteger(section)) return `section ${section + 1}`;
  if (section === "directAnswer") return "réponse directe";
  if (section === "faq") return "FAQ";
  return "";
}

function corrections(sortie: Record<string, unknown>): PointEnDoute[] {
  const chaine = obj(sortie.chaine);
  return [...liste(chaine.corrections), ...liste(chaine.correctionsARelire)].map((c) => {
    const ou = nomSection(c.section);
    const motif = motifLisible(texte(c.probleme), texte(c.motif) || texte(c.attendu));
    return {
      phrase: texte(obj(c.verification).affirmation) || texte(c.phrase) || null,
      motif: ou ? `${motif} (${ou})` : motif,
    };
  });
}

const STATUTS_SANS_DOUTE: ReadonlySet<string> = new Set(["verifiee", "confirmee", "ok"]);

function barrieres(sortie: Record<string, unknown>): PointEnDoute[] {
  return liste(sortie.barrieresRelecture).flatMap((b): PointEnDoute[] => {
    const d = obj(b.detail);
    const libelle = texte(b.libelle);
    const motif = libelle && !estCodeBrut(libelle) ? libelle : A_VERIFIER;
    const phrases = [
      ...liste(d.constats)
        .filter((c) => !STATUTS_SANS_DOUTE.has(texte(c.statut)))
        .map((c) => texte(c.phrase) || texte(c.affirmation)),
      ...liste(d.citations).map((c) => texte(c.extraitArticle)),
    ].filter(Boolean);
    return phrases.length > 0
      ? phrases.map((phrase) => ({ phrase, motif }))
      : [{ phrase: null, motif }];
  });
}

function fautesDures(sortie: Record<string, unknown>): PointEnDoute[] {
  return liste(sortie.doctrineHardFaults).map((f) => {
    const raison = texte(f.reason);
    const extrait = /« (.+) »/.exec(raison)?.[1] ?? null;
    return { phrase: extrait, motif: libelleCode(texte(f.pattern)) ?? motifLisible("", raison) };
  });
}

/** `adresse` : celle qui sera publiée (`adresseFinale`). */
export function pointsEnDoute(
  contentType: string,
  sortie: unknown,
  adresse?: string | null,
): PointEnDoute[] {
  if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return [];
  const s = sortie as Record<string, unknown>;
  const points: PointEnDoute[] = [
    ...pointsNonForcables(contentType, s, adresse).map(({ phrase, motif }) => ({
      phrase,
      motif: `À corriger avant d'approuver. ${motif}`,
    })),
    ...corrections(s),
    ...barrieres(s),
    ...fautesDures(s),
  ];
  if (obj(s.chaine).relectureObligatoire === true) {
    points.push({ phrase: null, motif: "La rédaction demande qu'une personne relise cet article" });
  }
  return [...new Map(points.map((p) => [`${p.motif}|${p.phrase}`, p])).values()].slice(
    0,
    MAX_POINTS,
  );
}

/** Notes de la fiche sans les étiquettes internes entre crochets (« [C44] », « [auto-pub] »). */
export function notesLisibles(notes: string | null | undefined): string {
  return typeof notes === "string" ? notes.replace(/^\s*\[[^\]\n]*\]\s*/gm, "").trim() : "";
}
