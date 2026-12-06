/**
 * Logique pure du retrait de la mention « Mise en situation : » (sans base, sans service).
 * Importable par les tests ; `retirer-mise-en-situation.run.ts` assemble le tout.
 */

export const SLUGS_CONCERNES = [
  "axion-ia-williams-jullin-echange-atelier-ceramique",
  "axion-ia-williams-jullin-visite-atelier-industriel-tablette",
  "axion-ia-williams-jullin-discussion-atelier-bureau",
  "axion-ia-williams-jullin-presentation-ia-controle-qualite-industrie",
  "axion-ia-williams-jullin-reunion-dirigeant",
  "axion-ia-williams-jullin-plans-atelier-menuiserie",
  "axion-ia-williams-jullin-journee-ia-sante",
] as const;

/** Préfixe FR (les fiches sources n'ont pas de légende EN : aucun équivalent anglais à retirer). */
export const PREFIXE = /^\s*Mise en situation\s*:\s*/i;

export interface Options {
  ecrire: boolean;
}

export type ResultatLegende =
  | { etat: "inchangee"; legende: string }
  | { etat: "retiree"; legende: string }
  | { etat: "vide" };

export function analyserArguments(argv: string[]): Options {
  const opts: Options = { ecrire: false };
  for (const a of argv) {
    if (a === "--ecrire") opts.ecrire = true;
    else throw new Error(`Argument inconnu : ${a}`);
  }
  return opts;
}

/** Retire le préfixe, remet une majuscule initiale. Idempotent. */
export function retirerPrefixe(legende: string): ResultatLegende {
  if (!PREFIXE.test(legende)) return { etat: "inchangee", legende };
  const reste = legende.replace(PREFIXE, "").trim();
  if (reste === "") return { etat: "vide" };
  return { etat: "retiree", legende: reste.charAt(0).toUpperCase() + reste.slice(1) };
}

/** Erreur réduite à nom, code et première ligne tronquée : jamais de requête ni de valeurs. */
export function nettoyerErreur(err: unknown): string {
  const e = err as { name?: unknown; code?: unknown; message?: unknown } | null;
  const nom = typeof e?.name === "string" ? e.name : "Error";
  const code = typeof e?.code === "string" ? e.code : "-";
  const brut = typeof e?.message === "string" ? e.message : "";
  const ligne = (brut.split("\n").find((l) => l.trim() !== "") ?? "").trim().slice(0, 200);
  return `${nom} code=${code} ${ligne}`.trim();
}

export function tronquer(texte: string | null | undefined, n = 40): string {
  const t = texte ?? "";
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}
