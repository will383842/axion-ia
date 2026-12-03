// Les scripts de la chaîne (`.mjs` / `.cjs`) sont chargés par leur chemin : le
// typage du dépôt ne les suit pas.

import { createRequire } from "node:module";
import path from "node:path";

export const DOSSIER_CHAINE = path.resolve(process.cwd(), "scripts/image-bank/reecriture");

export async function charger(nom: string) {
  return await import(/* @vite-ignore */ path.join(DOSSIER_CHAINE, nom));
}

export function chargerCjs(nom: string) {
  return createRequire(path.join(DOSSIER_CHAINE, nom))(path.join(DOSSIER_CHAINE, nom));
}
