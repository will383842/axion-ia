/**
 * Retrait des mentions de financement — OPTIONS de la ligne de commande et décisions de périmètre
 * (pur, sans base de données). Un `--only` vide ou mal formé est refusé dans TOUS les modes : il ne
 * doit jamais élargir le périmètre.
 */
import type { Proposition } from "./plan";

export interface Options {
  mode: "dry-run" | "apply" | "restore" | "restore-dernier";
  planSha: string | null;
  only: Set<string> | null;
  rapport: string | null;
  overrides: string | null;
  urls: string | null;
}

const MODES = ["--dry-run", "--apply", "--restore", "--restore-dernier"];
const AVEC_VALEUR = ["--plan-sha=", "--only=", "--report=", "--overrides=", "--urls="];
const SHA256 = /^[0-9a-f]{64}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function lireOnly(argv: readonly string[]): Set<string> | null {
  const args = argv.filter((a) => a === "--only" || a.startsWith("--only="));
  if (args.length === 0) return null;
  const refus = (motif: string) =>
    new Error(`--only ${motif} : attendu --only=<uuid,uuid,…>. Rien n'a été lu ni écrit.`);
  if (args.length > 1) throw refus("répété");
  const [arg] = args as [string];
  if (arg === "--only") throw refus("sans « = »");
  const ids = arg
    .slice("--only=".length)
    .split(",")
    .map((s) => s.trim().toLowerCase());
  const faux = ids.find((id) => !UUID.test(id));
  if (faux !== undefined) throw refus(faux ? `mal formé (« ${faux} »)` : "vide ou avec un id vide");
  return new Set(ids);
}

export function lireOptions(argv: readonly string[]): Options {
  const only = lireOnly(argv);
  const inconnu = argv.find((a) => !MODES.includes(a) && !AVEC_VALEUR.some((p) => a.startsWith(p)));
  if (inconnu !== undefined)
    throw new Error(`Argument inconnu : « ${inconnu} ». Rien n'a été lu ni écrit.`);
  const val = (nom: string) =>
    argv.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3) ?? null;
  const modes = MODES.filter((m) => argv.includes(m));
  if (modes.length > 1)
    throw new Error(
      "Un seul mode à la fois : --dry-run | --apply | --restore | --restore-dernier.",
    );
  const mode = (modes[0]?.slice(2) ?? "dry-run") as Options["mode"];
  let planSha = val("plan-sha");
  if (mode === "restore-dernier") {
    const unique = argv.filter((a) => a.startsWith("--plan-sha=")).length === 1;
    if (!unique || !planSha || !SHA256.test(planSha))
      throw new Error(
        "--restore-dernier exige un seul --plan-sha=<PLAN_SHA complet, 64 caractères hexadécimaux> : celui du passage à défaire. Rien n'a été lu ni écrit.",
      );
    planSha = planSha.toLowerCase();
  }
  return {
    mode,
    planSha,
    only,
    rapport: val("report"),
    overrides: val("overrides"),
    urls: val("urls"),
  };
}

/** Un contenu est retenu sans `--only`, ou si son id est listé. */
export const gardeOnly =
  (only: ReadonlySet<string> | null) =>
  (id: string): boolean =>
    !only || only.has(id);

/**
 * Article retenu par son id : textes et étiquettes. Sinon (retenu au plus par sa traduction
 * française) : l'étiquette SEULE, les textes de l'article ne sont pas lus.
 */
export function deciderArticle(
  retenu: boolean,
  textesEtEtiquettes: () => Proposition | null,
  etiquetteSeule: () => Proposition | null,
): { finale: Proposition | null; seule: Proposition | null } {
  if (retenu) return { finale: textesEtEtiquettes(), seule: null };
  const seule = etiquetteSeule();
  return { finale: seule, seule };
}

/** Ids de `--only` qui ne correspondent à aucun contenu lu. Vide sans `--only`. */
export function idsInconnus(only: ReadonlySet<string> | null, connus: Iterable<string>): string[] {
  if (!only) return [];
  const vus = new Set(connus);
  return [...only].filter((id) => !vus.has(id)).sort();
}

/** Section du rapport. Vide si tous les ids sont connus. */
export function sectionIdsInconnus(ids: readonly string[]): string[] {
  if (ids.length === 0) return [];
  return ["", "## Ids de --only sans contenu correspondant", "", ...ids.map((id) => `- ${id}`)];
}
