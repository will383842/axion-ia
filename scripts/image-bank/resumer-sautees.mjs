// Fiches sautées par « maj-textes-lots » ou son retour arrière : un avertissement par motif,
// et la liste complète dans le résumé du run. Une fiche sautée n'est pas une panne : ce
// script sort toujours en 0, c'est le semis qui dit si le passage a échoué.
//   node scripts/image-bank/resumer-sautees.mjs <journal du semis>
// Lit les lignes ✋ ∅ … écrites par `majTextesLots` et `retablirTextesLots` (seed-images.cjs).

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MOTIFS = {
  "✋": "retouchée(s) à la main",
  "∅": "cachée(s)",
  "…": "absente(s) en base",
};

/** Journal → { bilans: lignes « ── … ── », sautees: Map(signe → lignes) }. */
export function lireJournal(texte) {
  const bilans = [];
  const sautees = new Map();
  for (const ligne of texte.split(/\r?\n/)) {
    if (/^── (Avant|Après|\d+ fiche)/.test(ligne)) bilans.push(ligne.replace(/^── | ──$/g, ""));
    const m = /^ {2}(✋|∅|…) (.+)$/.exec(ligne);
    if (m) sautees.set(m[1], [...(sautees.get(m[1]) ?? []), m[2]]);
  }
  return { bilans, sautees };
}

/** Une commande de workflow par motif (`%` échappé : GitHub le décode). */
export const avertissements = ({ sautees }) =>
  [...sautees].map(
    ([signe, lignes]) =>
      `::warning title=Fiches sautées::${lignes.length} fiche(s) ${MOTIFS[signe]}, sautée(s) : ${lignes[0].replaceAll("%", "%25")}${lignes.length > 1 ? " … (liste complète dans le résumé du run)" : ""}`,
  );

export function resume({ bilans, sautees }) {
  const blocs = ["## Textes des images", "", ...bilans.map((b) => `- ${b}`), ""];
  if (sautees.size === 0) blocs.push("Aucune fiche sautée.", "");
  for (const [signe, lignes] of sautees) {
    blocs.push(`### ⚠️ ${lignes.length} fiche(s) ${MOTIFS[signe]}, sautée(s)`, "");
    blocs.push("```text", ...lignes, "```", "");
  }
  return `${blocs.join("\n")}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const journal = process.argv[2];
  if (!journal || !existsSync(journal)) {
    console.log("Pas de journal du semis : rien à résumer.");
  } else {
    const lu = lireJournal(readFileSync(journal, "utf8"));
    for (const a of avertissements(lu)) console.log(a);
    // Aucun bilan : le semis s'est arrêté avant de compter, « aucune fiche sautée » serait faux.
    if (process.env.GITHUB_STEP_SUMMARY && lu.bilans.length > 0) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume(lu));
    }
  }
}
