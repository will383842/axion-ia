/**
 * Plan local : validation déterministe de la sortie de l'analyste (lot 8). Module PUR, sans base ni réseau.
 * Un plan invalide n'est jamais écrit : il rend un code court (jamais le contenu).
 */
import { motsInterdits } from "@/lib/equipe/garde-independance";

export interface PlanLocal {
  motsCles: string[];
  angle: string;
  villes: string[];
}

export type CodePlan =
  | "forme"
  | "mots_cles"
  | "mot_pris"
  | "formation_non_justifiee"
  | "interdit"
  | "angle"
  | "villes"
  | "ville_masquee"
  | "coordonnee"
  | "nom";

export type ResultatPlan = { ok: true; plan: PlanLocal } | { ok: false; code: CodePlan };

/**
 * Interdits de communication que la garde commune ne couvre pas encore (lot 10 non fusionné).
 * Quand le lot 10 les ajoute à `VOCABULAIRE_PUBLIC_INTERDIT`, ce complément reste sans effet de bord.
 */
const INTERDITS_COMPLEMENT: ReadonlyArray<RegExp> = [
  /\bdepuis\s+2023\b/i,
  /\baucun\s+gain\s+garanti\b/i,
  /\bg[ée]n[ée]r[ée]e?s?\s+par\s+(?:une?\s+|l['’])?(?:ia|intelligence\s+artificielle)\b/i,
  /\br[ée]dig[ée]e?s?\s+par\s+(?:une?\s+|l['’])?(?:ia|intelligence\s+artificielle)\b/i,
];

const COORDONNEE = /@|https?:\/\/|www\.|(?:\+33|\b0)\s?[1-9](?:[\s.-]?\d{2}){4}/i;
const MOT_CLE_VALIDE = /^[\p{L}\d][\p{L}\d '’-]*$/u;
const MOTS_VIDES = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "en",
  "et",
  "pour",
  "sur",
  "au",
  "aux",
  "un",
  "une",
  "d",
  "l",
  "a",
]);

export function normaliser(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function jetons(s: string): Set<string> {
  return new Set(
    normaliser(s)
      .split(/[^a-z0-9]+/)
      .filter((t) => t !== "" && !MOTS_VIDES.has(t)),
  );
}

/** Deux expressions « presque identiques » : Jaccard des mots ≥ 0,75. */
export function memeMotCle(a: string, b: string): boolean {
  const x = jetons(a);
  const y = jetons(b);
  if (x.size === 0 || y.size === 0) return false;
  let commun = 0;
  for (const t of x) if (y.has(t)) commun++;
  return commun / (x.size + y.size - commun) >= 0.75;
}

export interface ContexteValidation {
  villesAutorisees: ReadonlyArray<string>;
  /** Nom de la ville de la page quand la personne NE l'affiche PAS : il ne doit apparaître nulle part. */
  villeMasquee: string | null;
  /** Mots-clés (surtout le premier) déjà pris dans le même département. */
  prisDepartement: ReadonlyArray<ReadonlyArray<string>>;
  /** `true` pour une personne de Grenoble. */
  grenobleAutorise?: boolean;
  /** Noms (prénoms, structures) de toutes les fiches : aucun ne doit figurer dans le plan. */
  nomsConnus?: ReadonlyArray<string>;
  /** Textes écrits par la personne (intitulé, présentation, réponses). Sans « formation » dedans, le premier mot-clé ne peut pas l'employer. */
  textesPersonne?: ReadonlyArray<string>;
}

/**
 * Mots entiers de la famille « formation » (texte normalisé, sans accent) : formation(s), formateur(s),
 * formatrice(s), former, formez, formons, forment, formant, forme(s) / formé(e)(s). `\b` laisse passer
 * « transformation ». Seul le PREMIER mot-clé est contrôlé, volontairement : les suivants peuvent parler de formation.
 */
const FORMATION = /\b(?:form(?:ations?|ateurs?|atrices?|er|ez|ons|ent|ant|ees?|es?)|former)\b/;
const aFormation = (s: string): boolean => FORMATION.test(normaliser(s));

/** Vrai si tous les mots d'un nom connu (3 lettres au moins au total) figurent dans le texte. */
export function contientNomConnu(texte: string, noms: ReadonlyArray<string>): boolean {
  const mots = new Set(
    normaliser(texte)
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter(Boolean),
  );
  return noms.some((n) => {
    const m = normaliser(n)
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter(Boolean);
    return m.length > 0 && m.join("").length >= 3 && m.every((x) => mots.has(x));
  });
}

function interdit(texte: string, grenobleAutorise: boolean): boolean {
  if (
    motsInterdits(texte, "public", { villePropre: grenobleAutorise ? "Grenoble" : null }).length > 0
  ) {
    return true;
  }
  if (!grenobleAutorise && /grenoble/i.test(texte)) return true;
  return INTERDITS_COMPLEMENT.some((m) => m.test(texte));
}

export function validerPlan(brut: unknown, ctx: ContexteValidation): ResultatPlan {
  if (typeof brut !== "object" || brut === null || Array.isArray(brut))
    return { ok: false, code: "forme" };
  const o = brut as Record<string, unknown>;
  if (
    !Array.isArray(o["motsCles"]) ||
    typeof o["angle"] !== "string" ||
    !Array.isArray(o["villes"])
  ) {
    return { ok: false, code: "forme" };
  }
  const motsCles = (o["motsCles"] as unknown[]).map((x) => (typeof x === "string" ? x.trim() : ""));
  const angle = (o["angle"] as string).trim();
  const villesBrutes = (o["villes"] as unknown[]).map((x) =>
    typeof x === "string" ? x.trim() : "",
  );

  if (motsCles.length < 2 || motsCles.length > 3) return { ok: false, code: "mots_cles" };
  for (const m of motsCles) {
    const n = m.split(/\s+/).filter(Boolean).length;
    if (m.length === 0 || m.length > 60 || n < 2 || n > 6 || !MOT_CLE_VALIDE.test(m)) {
      return { ok: false, code: "mots_cles" };
    }
  }
  if (new Set(motsCles.map(normaliser)).size !== motsCles.length)
    return { ok: false, code: "mots_cles" };
  if (angle.length < 20 || angle.length > 200) return { ok: false, code: "angle" };

  const villes: string[] = [];
  const canon = new Map(ctx.villesAutorisees.map((v) => [normaliser(v), v] as const));
  for (const v of villesBrutes) {
    const c = canon.get(normaliser(v));
    if (!c) return { ok: false, code: "villes" };
    if (!villes.includes(c)) villes.push(c);
  }
  if (villes.length > 4) return { ok: false, code: "villes" };

  const tout = [...motsCles, angle, ...villes];
  if (tout.some((t) => COORDONNEE.test(t))) return { ok: false, code: "coordonnee" };
  if (ctx.nomsConnus && tout.some((t) => contientNomConnu(t, ctx.nomsConnus ?? [])))
    return { ok: false, code: "nom" };
  if (tout.some((t) => interdit(t, ctx.grenobleAutorise === true)))
    return { ok: false, code: "interdit" };
  if (
    ctx.villeMasquee &&
    tout.some((t) => normaliser(t).includes(normaliser(ctx.villeMasquee as string)))
  ) {
    return { ok: false, code: "ville_masquee" };
  }
  const principal = motsCles[0] as string;
  if (aFormation(principal) && !(ctx.textesPersonne ?? []).some(aFormation)) {
    return { ok: false, code: "formation_non_justifiee" };
  }
  if (ctx.prisDepartement.some((p) => p.some((m) => memeMotCle(principal, m)))) {
    return { ok: false, code: "mot_pris" };
  }
  return { ok: true, plan: { motsCles, angle, villes } };
}

/**
 * Bloc destiné au rédacteur (interface minimale, lots 2b / 5). Aucun nom : mots-clés, angle, villes.
 * Le branchement dans la consigne de rédaction relève du lot qui crée la consigne suivante.
 */
export function blocPlanPourRedacteur(p: PlanLocal): string {
  const villes = p.villes.length > 0 ? p.villes.join(", ") : "aucune";
  return `Recherches locales visées : ${p.motsCles.join(" ; ")}. Angle : ${p.angle} Villes proches à citer : ${villes}.`;
}
