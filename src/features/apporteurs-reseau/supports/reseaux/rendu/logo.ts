import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Logo officiel couleur (charte § 3). viewBox 12 364 1229 521, ratio 2,359:1. Jamais recoloré. */
export const FICHIER_LOGO = "axion-ia-logo-vectoriel-couleur.svg";
export const RATIO_LOGO = 1229 / 521;

let memo: Promise<string> | null = null;

/** Le fichier officiel, octet pour octet, en data URL : aucune transformation (pas même le `fill-rule`). */
export function logoOfficiel(): Promise<string> {
  memo ??= readFile(join(process.cwd(), "public", "images", FICHIER_LOGO)).then(
    (o) => `data:image/svg+xml;base64,${o.toString("base64")}`,
  );
  return memo;
}
