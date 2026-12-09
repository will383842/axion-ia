/**
 * Régénère `hub-maquette-css.ts` (feuille rendue en ligne par le serveur) depuis `hub-maquette.css`.
 * Usage : pnpm exec tsx scripts/equipe/generer-css-hub.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dossier = join(process.cwd(), "src/components/equipe/hub-maquette");
const css = readFileSync(join(dossier, "hub-maquette.css"), "utf8");
if (css.includes("`") || css.includes("${") || css.includes("\\")) {
  throw new Error("hub-maquette.css : caractère à échapper (` ${ \\) : le retirer de la feuille.");
}
const entete = `/**
 * Feuille du hub fidèle à la maquette validée (gabarit/final/maquette-hub.html, 08/12/2026), cadrée sous \`.hubm\`.
 * Les couleurs sont des jetons de globals.css (aucun hex). GÉNÉRÉ depuis hub-maquette.css par
 * \`pnpm exec tsx scripts/equipe/generer-css-hub.ts\` : ne pas modifier à la main.
 */
`;
writeFileSync(
  join(dossier, "hub-maquette-css.ts"),
  `${entete}export const CSS_HUB = \`${css}\`;\n`,
);
console.log("hub-maquette-css.ts régénéré");
