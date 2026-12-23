/**
 * Codes de l'examen d'une page de collaborateur : listes FERMÉES, gravités, causes, correspondance
 * code → code de reprise, schémas de sortie structurée et lecture stricte des réponses des modèles.
 * Code pur : aucun appel réseau. Un code nouveau demande une fiche.
 */
import { FAQ_REPONSE_MIN_CARACTERES } from "@/server/equipe/examen/bornes";
import { parseLlmJsonSafe } from "../../shared/parse-llm-json";

export type Gravite = "gabarit" | "majeur" | "mineur";
/** Où va un défaut qu'une reprise ne répare pas. */
export type Cause = "gabarit" | "texte" | "photo" | "personne" | "indexation";
export type AgentModele = "seo" | "geo" | "image";

export interface DefCode {
  readonly code: string;
  readonly gravite: Gravite;
  readonly cause: Cause;
  /** Code de reprise correspondant, ou `null` quand aucune reprise n'est possible. */
  readonly reprise: CodeReprise | null;
  /** Ligne d'explication donnée à l'agent (mot pour mot de la conception). */
  readonly explication: string;
}

export const CODES_REPRISE = [
  "sujet_flou",
  "lieu_absent",
  "secteur_imprecis",
  "repetition",
  "jargon",
  "promesse_implicite",
  "paragraphe_long",
  "phrase_longue",
  "debut_sans_reponse",
  "pronom_flou",
  "entite_implicite",
  "hors_sujet",
  "non_attribuable",
  "ton",
  "fait_non_atteste",
] as const;
export type CodeReprise = (typeof CODES_REPRISE)[number];

/** Phrases fixes données au rédacteur : une par code de reprise, jamais un texte libre de modèle. */
export const PHRASES_REPRISE: Readonly<Record<CodeReprise, string>> = {
  sujet_flou:
    "Commence la section par une phrase qui dit clairement de quoi elle parle, avec les mots de la personne.",
  lieu_absent:
    "Si l'idée n'y est pas, tu peux citer une fois « {lieu} » dans cette section, naturellement.",
  secteur_imprecis:
    "Désigne chaque secteur par son nom exact, tel qu'il est donné dans l'attribut secteur.",
  repetition: "Supprime les répétitions : chaque mot-clé une ou deux fois au plus.",
  jargon:
    "Remplace chaque mot technique par un mot de tous les jours, ou explique-le en quelques mots.",
  promesse_implicite:
    "Retire toute tournure qui pourrait se lire comme une promesse de résultat, de délai ou de disponibilité.",
  paragraphe_long: "Coupe en paragraphes de 40 mots au plus, séparés par une ligne vide.",
  phrase_longue: "Coupe chaque phrase de plus de 25 mots en deux phrases.",
  debut_sans_reponse:
    "Réponds à la question de la section dès la première phrase ; le détail vient ensuite.",
  pronom_flou:
    "Chaque phrase doit se comprendre seule : remplace les pronoms qui renvoient à une phrase précédente par le nom qu'ils désignent, déjà écrit par la personne.",
  entite_implicite:
    "Nomme les métiers, secteurs et outils que la personne a cités, au lieu de « ça » ou « ce domaine ».",
  hors_sujet:
    "Recentre la section sur sa question, en gardant seulement ce que la personne y a écrit ; ne déplace rien vers une autre section.",
  non_attribuable:
    "Quand une phrase donne un avis général, rattache-le à la personne (« je pense que », « j'ai vu que »).",
  ton: "Rends le ton direct, concret et chaleureux, sans changer le sens.",
  fait_non_atteste:
    "Retire tout fait daté, chiffré ou nommé (année, mois, nombre, nom propre) qui ne figure pas dans les réponses de la personne ; garde ses mots.",
};

const d = (
  code: string,
  gravite: Gravite,
  cause: Cause,
  reprise: CodeReprise | null,
  explication: string,
): DefCode => ({ code, gravite, cause, reprise, explication });

/** SEO, moitié modèle. */
export const CODES_SEO_MODELE: ReadonlyArray<DefCode> = [
  d(
    "seo_sujet_flou",
    "majeur",
    "texte",
    "sujet_flou",
    "la première phrase de la section ne dit pas de quoi elle parle",
  ),
  d(
    "seo_lieu_absent",
    "mineur",
    "texte",
    "lieu_absent",
    "la personne cite son lieu dans ses réponses mais la présentation ne le dit pas",
  ),
  d(
    "seo_secteur_imprecis",
    "majeur",
    "texte",
    "secteur_imprecis",
    "un secteur est désigné par un mot vague alors que son nom exact est donné",
  ),
  d(
    "seo_repetition",
    "mineur",
    "texte",
    "repetition",
    "un même mot-clé revient plus de deux fois dans une section",
  ),
  d("seo_jargon", "mineur", "texte", "jargon", "un mot technique n'est pas expliqué"),
  d(
    "seo_promesse_implicite",
    "majeur",
    "texte",
    "promesse_implicite",
    "une phrase se lit comme une promesse de résultat, de délai ou de disponibilité",
  ),
];

/** SEO, moitié code (mesures) : gravité fixée, jamais rendus par un modèle. */
export const CODES_SEO_CODE: ReadonlyArray<DefCode> = [
  d("seo_titre_long", "gabarit", "gabarit", null, "le titre de la page dépasse 60 caractères"),
  d("seo_meta_longue", "gabarit", "gabarit", null, "la description dépasse 155 caractères"),
  d("seo_h1", "gabarit", "gabarit", null, "la page n'a pas exactement un titre principal conforme"),
  d("seo_saut_hn", "gabarit", "gabarit", null, "un niveau de titre est sauté"),
  d("seo_lien_interne", "gabarit", "gabarit", null, "un lien interne est incorrect ou manque"),
  d("seo_non_indexable", "majeur", "indexation", null, "la page ne sera pas visible par Google"),
  d(
    "seo_texte_propre",
    "majeur",
    "texte",
    null,
    "la part de texte propre à la personne est trop faible",
  ),
  d("seo_paragraphe_long", "majeur", "texte", "paragraphe_long", "un paragraphe dépasse 40 mots"),
  d("seo_phrase_longue", "mineur", "texte", "phrase_longue", "une phrase dépasse 25 mots"),
  d("seo_section_maigre", "mineur", "texte", null, "la présentation est trop courte"),
  // Lot 11 : contrôles locaux (seulement quand l'analyse locale a rendu un plan).
  d(
    "seo_motcle_absent",
    "majeur",
    "texte",
    "sujet_flou",
    "le mot-clé principal du plan local n'est ni dans le titre, ni dans le titre principal, ni dans la description, ni dans la présentation",
  ),
  d(
    "seo_lieu_tete",
    "mineur",
    "texte",
    "lieu_absent",
    "le lieu affiché de la personne n'apparaît ni dans le titre, ni dans le titre principal, ni dans la description, ni dans la présentation",
  ),
  d(
    "seo_motcle_bourrage",
    "majeur",
    "texte",
    "repetition",
    "le mot-clé principal revient trop souvent dans les textes de la personne",
  ),
  d(
    "seo_maillage_zone",
    "gabarit",
    "gabarit",
    null,
    "la page de la région de la personne n'existe pas : le lien de maillage manque",
  ),
];

/** GEO, moitié modèle. */
export const CODES_GEO_MODELE: ReadonlyArray<DefCode> = [
  d(
    "geo_debut_sans_reponse",
    "majeur",
    "texte",
    "debut_sans_reponse",
    "la réponse à une question de la FAQ ne répond pas dès sa première phrase",
  ),
  d(
    "geo_pronom_flou",
    "majeur",
    "texte",
    "pronom_flou",
    "une phrase n'a de sens qu'avec la précédente",
  ),
  d(
    "geo_entite_implicite",
    "mineur",
    "texte",
    "entite_implicite",
    "un secteur, un métier ou un outil cité est remplacé par « ça » ou « ce domaine »",
  ),
  d("geo_hors_sujet", "majeur", "texte", "hors_sujet", "la section ne répond pas à sa question"),
  d(
    "geo_non_attribuable",
    "mineur",
    "texte",
    "non_attribuable",
    "une affirmation générale n'est pas portée par la personne",
  ),
  d(
    "geo_contradiction",
    "majeur",
    "personne",
    null,
    "deux sections se contredisent sur un fait (date, métier, lieu)",
  ),
];

/** GEO, moitié code. */
export const CODES_GEO_CODE: ReadonlyArray<DefCode> = [
  d(
    "geo_reponse_courte",
    "gabarit",
    "gabarit",
    null,
    "la réponse courte est hors 40-60 mots ou absente des données structurées",
  ),
  d(
    "geo_faq_balisage",
    "gabarit",
    "gabarit",
    null,
    "le balisage de la FAQ ne correspond pas aux questions visibles",
  ),
  d(
    "geo_entites_jsonld",
    "gabarit",
    "gabarit",
    null,
    "les données structurées ne correspondent pas à la page",
  ),
  d("geo_dates", "gabarit", "gabarit", null, "une date de mise à jour manque"),
  d("geo_reponse_faq_longue", "majeur", "texte", null, "une réponse de FAQ dépasse 80 mots"),
  d(
    "geo_reponse_faq_courte",
    "mineur",
    "texte",
    null,
    `une réponse de FAQ fait moins de ${FAQ_REPONSE_MIN_CARACTERES} caractères`,
  ),
];

/** Images, moitié vision (facultative). */
export const CODES_IMAGE_MODELE: ReadonlyArray<DefCode> = [
  d(
    "img_pas_un_portrait",
    "majeur",
    "photo",
    null,
    "ce n'est pas un visage de face ou de trois quarts",
  ),
  d("img_plusieurs_personnes", "majeur", "photo", null, "plus d'une personne est reconnaissable"),
  d(
    "img_texte_incruste",
    "majeur",
    "photo",
    null,
    "texte, logo d'une autre marque ou filigrane sur la photo",
  ),
  d(
    "img_cadrage",
    "mineur",
    "photo",
    null,
    "visage coupé, trop petit (moins de 20 % de la hauteur) ou excentré",
  ),
  d("img_lumiere", "mineur", "photo", null, "contre-jour, visage dans l'ombre"),
];

/** Images, moitié code. */
export const CODES_IMAGE_CODE: ReadonlyArray<DefCode> = [
  d("img_absente", "majeur", "photo", null, "aucune photo réelle validée"),
  d(
    "img_alt",
    "gabarit",
    "gabarit",
    null,
    "le texte alternatif de la photo n'est pas celui du gabarit",
  ),
  d("img_legende", "gabarit", "gabarit", null, "la légende n'est pas celle du gabarit"),
  d("img_nom_fichier", "gabarit", "gabarit", null, "le nom de fichier n'est pas celui du gabarit"),
  d(
    "img_formats",
    "gabarit",
    "gabarit",
    null,
    "un format d'image manque ou les dimensions ne correspondent pas",
  ),
  d("img_objet", "gabarit", "gabarit", null, "les données structurées de l'image sont incomplètes"),
  d("img_nettete", "majeur", "photo", null, "la photo est floue ou trop petite"),
  d("img_partage", "gabarit", "gabarit", null, "l'image de partage est absente"),
];

/** Arbitre : codes de « durcissement » (liste fermée). */
export const CODES_ARBITRE: ReadonlyArray<DefCode> = [
  d("arb_ton", "majeur", "texte", null, "le ton n'est pas direct, concret et chaleureux"),
  d(
    "arb_incoherence",
    "majeur",
    "texte",
    null,
    "des passages de la page ne vont pas bien ensemble",
  ),
  d("arb_lecture_difficile", "majeur", "texte", null, "la page est difficile à lire"),
  d(
    "arb_mineurs_cumules",
    "majeur",
    "texte",
    null,
    "plusieurs remarques mineures s'additionnent (la brièveté d'un texte accepté par le formulaire n'en est pas une)",
  ),
  d("arb_autre", "majeur", "texte", null, "autre remarque, expliquée dans la précision"),
];

/**
 * Fidélité (lot 10), moitié code : un fait daté, chiffré ou nommé absent des réponses de la personne.
 * MAJEUR : la page n'est pas « prête » tant qu'il reste. Repris par le chef (lots 5-6) quand il existera.
 */
export const CODES_FIDELITE: ReadonlyArray<DefCode> = [
  d(
    "fid_fait_absent",
    "majeur",
    "texte",
    "fait_non_atteste",
    "un fait daté, chiffré ou nommé n'est dans aucune réponse de la personne",
  ),
];

export const TOUS_LES_CODES: ReadonlyArray<DefCode> = [
  ...CODES_SEO_CODE,
  ...CODES_SEO_MODELE,
  ...CODES_GEO_CODE,
  ...CODES_GEO_MODELE,
  ...CODES_IMAGE_CODE,
  ...CODES_IMAGE_MODELE,
  ...CODES_ARBITRE,
  ...CODES_FIDELITE,
];

export function definitionDuCode(code: string): DefCode | undefined {
  return TOUS_LES_CODES.find((c) => c.code === code);
}

/** Code de reprise d'un code de spécialiste (ex. `seo_sujet_flou` → `sujet_flou`), ou `null`. */
export function codeRepriseDe(code: string): CodeReprise | null {
  return definitionDuCode(code)?.reprise ?? null;
}

const CODES_PAR_AGENT: Readonly<Record<AgentModele, ReadonlyArray<DefCode>>> = {
  seo: CODES_SEO_MODELE,
  geo: CODES_GEO_MODELE,
  image: CODES_IMAGE_MODELE,
};

export function codesDeAgent(agent: AgentModele): ReadonlyArray<string> {
  return CODES_PAR_AGENT[agent].map((c) => c.code);
}

/** Bornes d'un plan de reprise (mêmes valeurs que `bornes.ts` de RED-4a : 4 sections, 3 codes). */
export const SECTIONS_PLAN_MAX = 4;
export const CODES_PLAN_MAX = 3;
export const PRECISION_MAX = 300;
/** Un avis de l'arbitre ne recopie jamais plus de 12 mots de suite de la page. */
export const MOTS_RECOPIES_MAX = 12;

export type PlanReprise = ReadonlyArray<{ section: string; codes: ReadonlyArray<CodeReprise> }>;

// ───────────────────────── Schémas de sortie structurée (`output_config.format`) ─────────────────────────

export type SchemaJson = Record<string, unknown>;

/** Schéma fermé d'un spécialiste texte (SEO ou GEO) : une entrée par section envoyée. */
export function schemaSpecialiste(
  agent: "seo" | "geo",
  idsSections: ReadonlyArray<string>,
): SchemaJson {
  const codes = { type: "array", items: { type: "string", enum: [...codesDeAgent(agent)] } };
  const section = {
    type: "object",
    properties: { note: { type: "integer" }, codes },
    required: ["note", "codes"],
    additionalProperties: false,
  };
  return {
    type: "object",
    properties: {
      sections: {
        type: "object",
        properties: Object.fromEntries(idsSections.map((id) => [id, section])),
        required: [...idsSections],
        additionalProperties: false,
      },
      page: {
        type: "object",
        properties: { codes },
        required: ["codes"],
        additionalProperties: false,
      },
    },
    required: ["sections", "page"],
    additionalProperties: false,
  };
}

/** Schéma de l'agent images : uniquement `{"page": {"codes": [...]}}`. */
export function schemaImage(): SchemaJson {
  return {
    type: "object",
    properties: {
      page: {
        type: "object",
        properties: {
          codes: { type: "array", items: { type: "string", enum: [...codesDeAgent("image")] } },
        },
        required: ["codes"],
        additionalProperties: false,
      },
    },
    required: ["page"],
    additionalProperties: false,
  };
}

/** Schéma de l'arbitre. `sections` : les sections que la reprise peut citer. */
export function schemaArbitre(idsSections: ReadonlyArray<string>): SchemaJson {
  return {
    type: "object",
    properties: {
      decision: { type: "string", enum: ["confirme", "durcit", "reprise"] },
      code: { type: ["string", "null"], enum: [...CODES_ARBITRE.map((c) => c.code), null] },
      precision: { type: "string" },
      reprise: {
        type: "array",
        items: {
          type: "object",
          properties: {
            section: { type: "string", enum: [...idsSections] },
            codes: { type: "array", items: { type: "string", enum: [...CODES_REPRISE] } },
          },
          required: ["section", "codes"],
          additionalProperties: false,
        },
      },
    },
    required: ["decision", "code", "precision", "reprise"],
    additionalProperties: false,
  };
}

// ───────────────────────── Lecture stricte des réponses ─────────────────────────

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function lireCodes(
  brut: unknown,
  permis: ReadonlySet<string>,
  compteur: { inconnus: number },
): string[] {
  if (!Array.isArray(brut)) return [];
  const gardes: string[] = [];
  for (const c of brut) {
    if (typeof c === "string" && permis.has(c)) {
      if (!gardes.includes(c)) gardes.push(c);
    } else {
      compteur.inconnus += 1;
    }
  }
  return gardes;
}

export interface AvisSection {
  note: number;
  codes: string[];
}

export type LectureSpecialiste =
  | {
      ok: true;
      sections: Record<string, AvisSection>;
      page: { codes: string[] };
      /** Codes inconnus ignorés (`codes_inconnus` dans la table). */
      codesInconnus: number;
    }
  | { ok: false; motif: "reponse_illisible" };

/**
 * Réponse d'un spécialiste : clé de section inconnue ignorée, code inconnu ignoré et compté, note ramenée
 * dans 1..5. Illisible ⇒ `reponse_illisible`.
 */
export function lireReponseSpecialiste(
  brut: string,
  agent: AgentModele,
  idsSections: ReadonlyArray<string>,
): LectureSpecialiste {
  const json = parseLlmJsonSafe<unknown>(brut);
  if (!estObjet(json)) return { ok: false, motif: "reponse_illisible" };
  const permis = new Set(codesDeAgent(agent));
  const compteur = { inconnus: 0 };
  const sections: Record<string, AvisSection> = {};
  if (agent !== "image") {
    if (!estObjet(json.sections) || !estObjet(json.page)) {
      return { ok: false, motif: "reponse_illisible" };
    }
    const connues = new Set(idsSections);
    for (const [id, v] of Object.entries(json.sections)) {
      if (!connues.has(id) || !estObjet(v)) continue;
      const n = typeof v.note === "number" && Number.isFinite(v.note) ? Math.round(v.note) : 3;
      sections[id] = {
        note: Math.min(5, Math.max(1, n)),
        codes: lireCodes(v.codes, permis, compteur),
      };
    }
  } else if (!estObjet(json.page)) {
    return { ok: false, motif: "reponse_illisible" };
  }
  const page = { codes: lireCodes((json.page as Record<string, unknown>).codes, permis, compteur) };
  return { ok: true, sections, page, codesInconnus: compteur.inconnus };
}

export type CodeArbitre = (typeof CODES_ARBITRE)[number]["code"];

export interface ReponseArbitre {
  decision: "confirme" | "durcit" | "reprise";
  code: string | null;
  precision: string;
  reprise: Array<{ section: string; codes: CodeReprise[] }>;
}

/** Ce que le code a décidé avant d'interroger l'arbitre. */
export type DemandeArbitre = "plan_reprise" | "jugement";

export type LectureArbitre =
  | { ok: true; reponse: ReponseArbitre; codesInconnus: number }
  | { ok: false; motif: "reponse_illisible" };

/** 12 mots de suite ou plus recopiés de la page ? (comparaison sans casse ni ponctuation) */
export function recopieTropLaPage(precision: string, textesPage: ReadonlyArray<string>): boolean {
  const mots = (s: string): string[] =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean);
  const p = mots(precision);
  if (p.length <= MOTS_RECOPIES_MAX) return false;
  const fenetres = new Set<string>();
  for (let i = 0; i + MOTS_RECOPIES_MAX + 1 <= p.length; i += 1) {
    fenetres.add(p.slice(i, i + MOTS_RECOPIES_MAX + 1).join(" "));
  }
  return textesPage.some((t) => {
    const m = mots(t);
    for (let i = 0; i + MOTS_RECOPIES_MAX + 1 <= m.length; i += 1) {
      if (fenetres.has(m.slice(i, i + MOTS_RECOPIES_MAX + 1).join(" "))) return true;
    }
    return false;
  });
}

/**
 * Réponse de l'arbitre : décision inconnue ⇒ illisible ; code hors liste ⇒ `null` et compté ; précision
 * coupée à 300 caractères, vidée si elle recopie plus de 12 mots de suite de la page ; plan de reprise
 * borné (4 sections parmi `idsSections`, 3 codes de reprise connus par section).
 */
export function lireReponseArbitre(
  brut: string,
  idsSections: ReadonlyArray<string>,
  textesPage: ReadonlyArray<string> = [],
): LectureArbitre {
  const json = parseLlmJsonSafe<unknown>(brut);
  if (!estObjet(json)) return { ok: false, motif: "reponse_illisible" };
  const decision = json.decision;
  if (decision !== "confirme" && decision !== "durcit" && decision !== "reprise") {
    return { ok: false, motif: "reponse_illisible" };
  }
  let inconnus = 0;
  const codesArb = new Set<string>(CODES_ARBITRE.map((c) => c.code));
  let code: string | null = null;
  if (typeof json.code === "string") {
    if (codesArb.has(json.code)) code = json.code;
    else inconnus += 1;
  }
  let precision =
    typeof json.precision === "string" ? json.precision.trim().slice(0, PRECISION_MAX) : "";
  if (recopieTropLaPage(precision, textesPage)) precision = "";
  const connues = new Set(idsSections);
  const reprisesConnues = new Set<string>(CODES_REPRISE);
  const reprise: ReponseArbitre["reprise"] = [];
  if (Array.isArray(json.reprise)) {
    for (const r of json.reprise) {
      if (!estObjet(r) || typeof r.section !== "string" || !connues.has(r.section)) continue;
      if (reprise.length >= SECTIONS_PLAN_MAX || reprise.some((x) => x.section === r.section))
        continue;
      const codes: CodeReprise[] = [];
      for (const c of Array.isArray(r.codes) ? r.codes : []) {
        if (typeof c === "string" && reprisesConnues.has(c)) {
          if (!codes.includes(c as CodeReprise) && codes.length < CODES_PLAN_MAX)
            codes.push(c as CodeReprise);
        } else {
          inconnus += 1;
        }
      }
      if (codes.length > 0) reprise.push({ section: r.section, codes });
    }
  }
  return { ok: true, reponse: { decision, code, precision, reprise }, codesInconnus: inconnus };
}

/**
 * C'est le code qui tranche. Une décision de l'arbitre que les règles écrites ne permettent pas est IGNORÉE
 * (retour `null`, l'appelant compte `arbitre_ignore`) :
 * - plan de reprise demandé : seule `reprise`, avec au moins une section ;
 * - jugement demandé : seulement `confirme`, ou `durcit` avec un code de sa liste ;
 * - page déjà `a_refaire` par les règles : l'arbitre n'est pas interrogé, toute décision est ignorée.
 */
export function decisionPermise(
  reponse: ReponseArbitre,
  contexte: { verdictDuCode: "a_refaire" | "a_juger"; demande: DemandeArbitre },
): ReponseArbitre | null {
  if (contexte.verdictDuCode === "a_refaire") return null;
  if (contexte.demande === "plan_reprise") {
    return reponse.decision === "reprise" && reponse.reprise.length > 0 ? reponse : null;
  }
  if (reponse.decision === "confirme") return reponse;
  if (reponse.decision === "durcit" && reponse.code !== null) return reponse;
  return null;
}
