#!/usr/bin/env node
/** node mesure-poids-tableau.mjs avant.json apres.json budgetKo → Markdown sur stdout. */
import fs from "node:fs";
const [a, b, budget = "75"] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(a, "utf8"));
const B = JSON.parse(fs.readFileSync(b, "utf8"));
const lignes = [
  "| Route | Avant (Ko gz) | Après (Ko gz) | Écart | Budget 75 Ko |",
  "|---|---:|---:|---:|---|",
];
for (const r of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) {
  const x = A[r]?.ko,
    y = B[r]?.ko;
  const ecart = x != null && y != null ? (y - x >= 0 ? "+" : "") + (y - x).toFixed(1) : "n/a";
  const ok = y == null ? "–" : y <= Number(budget) ? "ok" : "AU-DESSUS";
  lignes.push(`| \`${r}\` | ${x ?? "absente"} | ${y ?? "absente"} | ${ecart} | ${ok} |`);
}
console.log(lignes.join("\n"));
