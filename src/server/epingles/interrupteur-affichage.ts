/**
 * Interrupteur d'AFFICHAGE des infographies sur les pages (lot S-3, plan § 3.1).
 *
 * Même variable que la réception du lot S-2 (`EPINGLES_SUR_PAGES_ENABLED`), lue ici en
 * `process.env` brut et au RUNTIME. ÉTEINT PAR DÉFAUT : seule la valeur exacte `"true"` allume.
 * Tant qu'il est éteint, le composant ne rend RIEN (pas même un titre) et ne lit pas la base.
 *
 * ⛔ Jamais un build-arg : un drapeau lu par une page statique serait figé au build.
 */
export function affichageEpinglesActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env.EPINGLES_SUR_PAGES_ENABLED === "true";
}

/** Vrai pendant le build GH Actions (contrat « stub.invalid », ADR 0026). */
export function baseDuBuildBouchon(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env.DATABASE_URL?.includes("stub.invalid") ?? false;
}
