// Un parcours qui ne peut pas tourner doit se SAUTER en local (poste sans build) mais ÉCHOUER en CI :
// un saut silencieux y rendrait la suite verte sans rien tester (build absent, base mal posée).
// Pur, sans dépendance : testé par `tests/unit/e2e-harness/saut-ou-echec.spec.ts`.

/** `CI` posé et non vide / non « false » / non « 0 » : c'est le cas de GitHub Actions (`CI=true`). */
export function enCi(env: Record<string, string | undefined> = process.env): boolean {
  const v = (env["CI"] ?? "").trim().toLowerCase();
  return v !== "" && v !== "false" && v !== "0";
}

/**
 * Rend le motif de saut tel quel hors CI ; en CI, lève : le parcours « allumé » qui ne peut pas
 * tourner échoue au lieu de sauter.
 */
export function motifDeSautHorsCi(
  motif: string,
  env: Record<string, string | undefined> = process.env,
): string {
  if (enCi(env))
    throw new Error(`Parcours impossible en CI (un saut serait un vert muet) : ${motif}`);
  return motif;
}
