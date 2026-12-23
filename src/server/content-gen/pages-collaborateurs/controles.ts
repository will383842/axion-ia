/**
 * Contrôles déterministes d'une section améliorée : sans réseau. Une section qui a un constat garde le texte d'origine.
 */
import { faitsAbsentsDesReponses } from "@/lib/equipe/fidelite-faits";
import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { LIBELLES_TOLERES_PERSONNE, motsInterdits } from "@/lib/equipe/garde-independance";
import { GARANTIE_V3 } from "./consigne";
import { detecterTutoiement } from "../quality/vouvoiement";
import { premierInterditDerive } from "@/lib/contenu/interdits-publication";
import {
  estJamaisAuModele,
  questionsEnvoyeesAuModele,
  type IdQuestion,
} from "./questions-envoyees";

export type CodeConstat =
  | "vide"
  | "trop_long"
  | "trop_court"
  | "chiffre_nouveau"
  | "fait_absent"
  | "prix"
  | "coordonnee"
  | "mot_interdit"
  | "grenoble"
  | "tutoiement"
  | "mention_ia"
  | "balise"
  | "question_interdite"
  | "section_inconnue"
  | "positionnement_interdit"
  | "formation_ajoutee"
  | "formation_seule";

const NOMBRE = /\d+(?:[.,]\d+)?/g;
const PRIX =
  /(\d[\d\s.,]*\s?(€|euros?|EUR)|\b(HT|TTC)\b|\bgratuit|\btarif|\bprix\b|\bcommission|\bremise)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const TELEPHONE = /(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/;
const URL_ = /https?:\/\/\S+|www\.\S+/i;
const RESEAU = /linkedin|instagram|facebook/i;
const MENTION_IA =
  /(?:g[ée]n[ée]r[ée]|r[ée]dig[ée]|[ée]crit|cr[ée][ée]|produit)e?s? par (?:l'|l’|une? |des )?(?:ia|intelligence artificielle)|texte g[ée]n[ée]r[ée]/i;
const BALISE = /[<>#*`]|^\s*[-•]/m;

/**
 * La règle de remboursement de la Journée IA (formule unique `GARANTIE_V3`), seule mention de montant permise dans le
 * texte v3 : on ne retire QUE la phrase entière (espaces et apostrophes tolérés), jamais un « 10 000 euros HT » isolé.
 */
const GARANTIE_EXACTE = new RegExp(
  GARANTIE_V3.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[’']/g, "['’]")
    .replace(/[\s\u00a0\u202f]+/g, "[\\s\\u00a0\\u202f]+"),
  "giu",
);
const INTERDITS_V3 =
  /\bmembres?\b|ind[ée]pendant|depuis 202[3]|g[ée]n[ée]r[ée]e? par (?:l'|l’)?IA|chiffres?\s+d['’]affaires|\b12\s?h\s?(?:[-–à]|et)\s?15\s?h|bras droit IA[^.]{0,60}(?:gratuit|offert|payant|un an|1 an|12 mois)/i;

/** Mots entiers : « transformation » et « informations » ne sont PAS de la formation (\b ne sait pas lire les lettres accentuées). */
const FORMATION =
  /(?<![\p{L}\p{N}])(?:formations?|format(?:eur|rice)s?|former|formez|formons|formions|formera|form[é]e?s?|stages?)(?![\p{L}\p{N}])/giu;
const JOURNEE_IA = /journ[ée]e\s+IA/i;
const SOLUTIONS =
  /chatbot|service client|veille|appels? d['’]offres?|tableaux? (?:Excel|de bord)|\bExcel\b|source de v[ée]rit[ée]|bases? de connaissances?|automatis/gi;

const compter = (t: string, re: RegExp): number => (t.match(re) ?? []).length;
const premier = (t: string, re: RegExp): number =>
  t.search(new RegExp(re.source, re.flags.replace("g", "")));

/**
 * Contrôles de positionnement v3 sur le texte d'une page entière (code pur) :
 * `formation_ajoutee` = le texte AJOUTÉ pose la formation avant la Journée IA, ou plus que les solutions concrètes ;
 * `formation_seule` = la page ne parle que de formation. Le décompte compare le texte amélioré à l'origine.
 */
export function controlerPositionnement(origine: string, amelioree: string): CodeConstat[] {
  const c: CodeConstat[] = [];
  const ajoutees = compter(amelioree, FORMATION) - compter(origine, FORMATION);
  const solutions = compter(amelioree, SOLUTIONS);
  const iaPos = premier(amelioree, JOURNEE_IA);
  const formPos = premier(amelioree, FORMATION);
  if (
    ajoutees > 0 &&
    (iaPos === -1 || formPos < iaPos || compter(amelioree, FORMATION) > solutions)
  ) {
    c.push("formation_ajoutee");
  }
  if (formPos !== -1 && iaPos === -1 && solutions === 0) c.push("formation_seule");
  return c;
}

const VERBES_REALISATION =
  /j['’]accompagne\b[^.!?\n]{0,80}\bd[ée]couverte\s+de\s+l['’]\s*(?:intelligence artificielle|IA)\b|(?<![\p{L}\p{N}])je\s+forme(?![\p{L}\p{N}])/iu;

/** AVERTISSEMENT non bloquant (ordre de Will) : le texte laisse croire que l'apporteur réalise l'accompagnement ou la formation. */
export function avertirRoleApporteur(texte: string): boolean {
  return VERBES_REALISATION.test(texte);
}

/** ALERTE non bloquante : deux pages d'un même département reprennent les mêmes exemples (Jaccard sur mots). */
export const SEUIL_DIVERSITE = 0.5;
export function alerteDiversite(
  exemplesA: ReadonlyArray<string>,
  exemplesB: ReadonlyArray<string>,
  seuil: number = SEUIL_DIVERSITE,
): { alerte: boolean; similarite: number } {
  const mots = (l: ReadonlyArray<string>): Set<string> =>
    new Set(
      l
        .join(" ")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((m) => m.length > 3),
    );
  const a = mots(exemplesA);
  const b = mots(exemplesB);
  if (a.size === 0 || b.size === 0) return { alerte: false, similarite: 0 };
  let commun = 0;
  for (const m of a) if (b.has(m)) commun++;
  const similarite = commun / (a.size + b.size - commun);
  return { alerte: similarite >= seuil, similarite };
}

const LIBELLES_PERSONNE: ReadonlySet<string> = LIBELLES_TOLERES_PERSONNE;

export function controlerSection(
  id: IdQuestion,
  origine: string,
  ameliorePropre: string,
  opts: {
    max: number;
    villePropre: string | null;
    developpement?: boolean;
    /** Consigne v3 : la phrase exacte de remboursement de la Journée IA n'est ni un prix ni un chiffre nouveau. */
    v3?: boolean;
    reponses?: ReadonlyArray<string>;
  },
): CodeConstat[] {
  if (estJamaisAuModele(id)) return ["question_interdite"];
  if (!questionsEnvoyeesAuModele().some((q) => q.id === id)) return ["section_inconnue"];
  const amelioree = corrigerMarque(ameliorePropre);
  const c: CodeConstat[] = [];
  // v3 : la garantie est retirée avant les contrôles de prix et de chiffres, le reste est contrôlé comme avant.
  const sansGarantie = opts.v3 ? amelioree.replace(GARANTIE_EXACTE, "") : amelioree;
  if (amelioree.trim() === "") return ["vide"];
  // Lot 2b (consigne v2) : une réponse courte (< 200 caractères) peut être développée jusqu'à 3 fois sa longueur.
  const facteur = opts.developpement && origine.length < 200 ? 3 : 1.3;
  if (amelioree.length > opts.max || amelioree.length > facteur * origine.length)
    c.push("trop_long");
  if (origine.length >= 60 && amelioree.length < 0.8 * origine.length) c.push("trop_court");
  const connus = new Set((origine.match(NOMBRE) ?? []).map((n) => n.replace(",", ".")));
  if ((sansGarantie.match(NOMBRE) ?? []).some((n) => !connus.has(n.replace(",", ".")))) {
    c.push("chiffre_nouveau");
  }
  // Lot 10 : un fait daté, chiffré ou nommé absent des réponses de la personne = majeur, la section garde l'origine.
  if (
    faitsAbsentsDesReponses(sansGarantie, opts.reponses ?? [origine], {
      permis: [opts.villePropre ?? ""],
    }).length > 0
  ) {
    c.push("fait_absent");
  }
  if (PRIX.test(sansGarantie)) c.push("prix");
  if (
    EMAIL.test(amelioree) ||
    TELEPHONE.test(amelioree) ||
    URL_.test(amelioree) ||
    RESEAU.test(amelioree)
  ) {
    c.push("coordonnee");
  }
  // « commercial » / « couvre » ne bloquent que s'ils ne figurent pas déjà dans le texte de la personne
  // (reprise fidèle de son passé) ; un agent ne peut pas les introduire.
  const dansOrigine = new Set(motsInterdits(origine, "public", { villePropre: opts.villePropre }));
  const interditsAmeliore = motsInterdits(amelioree, "public", {
    villePropre: opts.villePropre,
  }).filter((m) => !(LIBELLES_PERSONNE.has(m) && dansOrigine.has(m)));
  // Liste commune du site (AUD-L2). Grenoble est jugé juste après, selon la ville de la personne.
  const commun = premierInterditDerive(sansGarantie, ["grenoble"]);
  if (interditsAmeliore.length > 0 || commun) {
    c.push("mot_interdit");
  }
  if (/grenoble/i.test(amelioree) && !/grenoble/i.test(opts.villePropre ?? "")) c.push("grenoble");
  if (detecterTutoiement(amelioree).tutoie) c.push("tutoiement");
  if (MENTION_IA.test(amelioree)) c.push("mention_ia");
  if (BALISE.test(amelioree)) c.push("balise");
  if (opts.v3 && INTERDITS_V3.test(ameliorePropre)) c.push("positionnement_interdit");
  return c;
}

/**
 * Repli par section : une section avec au moins un constat garde le texte d'origine ; une clé inconnue
 * ou interdite renvoyée par le modèle est ignorée (et notée) ; une section oubliée garde l'origine.
 */
export function retenirSections(
  origine: Record<IdQuestion, string>,
  amelioree: Record<IdQuestion, string>,
  opts: { villePropre: string | null; developpement?: boolean; v3?: boolean },
): { retenues: Record<IdQuestion, string>; constats: Record<IdQuestion, CodeConstat[]> } {
  const envoyees = new Map(questionsEnvoyeesAuModele().map((q) => [q.id, q] as const));
  const retenues: Record<IdQuestion, string> = {};
  const constats: Record<IdQuestion, CodeConstat[]> = {};
  for (const id of Object.keys(amelioree)) {
    if (estJamaisAuModele(id)) constats[id] = ["question_interdite"];
    else if (!envoyees.has(id)) constats[id] = ["section_inconnue"];
  }
  for (const [id, q] of envoyees) {
    const o = origine[id];
    if (typeof o !== "string" || o.trim() === "") continue;
    const a = amelioree[id];
    const c =
      typeof a === "string"
        ? controlerSection(id, o, a, {
            max: q.max,
            villePropre: opts.villePropre,
            ...(opts.developpement ? { developpement: true } : {}),
            ...(opts.v3 ? { v3: true } : {}),
            reponses: Object.values(origine),
          })
        : ["vide" as const];
    if (c.length > 0) {
      constats[id] = c;
      retenues[id] = corrigerMarque(o);
    } else {
      retenues[id] = corrigerMarque(a as string);
    }
  }
  if (opts.v3) {
    // Contrôles de page, bloquants pour le texte généré : les sections qui ont ajouté de la formation reviennent à l'origine.
    const page = controlerPositionnement(
      Object.values(origine).join("\n"),
      Object.values(retenues).join("\n"),
    );
    if (page.length > 0) {
      let rattache = false;
      for (const [id, o] of Object.entries(origine)) {
        const r = retenues[id];
        if (typeof r !== "string" || r === corrigerMarque(o)) continue;
        if (compter(r, FORMATION) > compter(o, FORMATION)) {
          constats[id] = [...(constats[id] ?? []), ...page];
          retenues[id] = corrigerMarque(o);
          rattache = true;
        }
      }
      // Aucune section n'a augmenté son décompte (formation seulement déplacée) : le constat va à la première section
      // où la formation apparaît, et cette section revient à l'origine.
      if (!rattache) {
        for (const id of Object.keys(retenues)) {
          if (compter(retenues[id]!, FORMATION) === 0) continue;
          constats[id] = [...(constats[id] ?? []), ...page];
          if (typeof origine[id] === "string") retenues[id] = corrigerMarque(origine[id]);
          break;
        }
      }
    }
  }
  return { retenues, constats };
}
