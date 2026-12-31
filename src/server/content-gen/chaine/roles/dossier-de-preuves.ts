/**
 * Le dossier de preuves tel que les vérificateurs le lisent (module pur). Chaque fait dit aussi QUI
 * le publie et QUAND : sans cela, le modèle reproche à tort une année « absente du dossier ».
 */
import type { FaitSource } from "./collecteur-faits";

export function ligneDuDossier(f: FaitSource): string {
  const source = [
    f.editeur?.trim(),
    /^\d{4}-\d{2}-\d{2}/.test(f.datePublication ?? "")
      ? `publié le ${f.datePublication.slice(0, 10)}`
      : "",
  ]
    .filter(Boolean)
    .join(", ");
  return `- ${f.enonce} [${f.url}]${source ? ` (${source})` : ""} « ${f.extrait} »`;
}

export const dossierDePreuves = (faits: ReadonlyArray<FaitSource>): string =>
  faits.map(ligneDuDossier).join("\n") || "(aucun fait)";
