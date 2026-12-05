#!/usr/bin/env node
/**
 * Plafond de poids PAR PAGE de l'espace apporteur (/apporteur…) — ADR 0079.
 * Plafond = poids mesuré + 5 Ko (scripts/ci/plafonds-poids-apporteur.json), cliquet.
 * Réutilise la mesure de mesure-poids-routes.mjs sur le build déjà présent dans .next
 * (aucun build supplémentaire). Échoue si : une page dépasse son plafond, une page
 * n'a pas de plafond, un plafond n'a pas de page mesurée, un chunk listé est absent du disque, ou aucune page n'est mesurée (build absent = rien mesuré).
 * Usage : node verifie-plafonds-apporteur.mjs [dossier-du-build=.]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ici = path.dirname(fileURLToPath(import.meta.url));
const dir = process.argv[2] ?? ".";
const sortie = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "poids-apporteur-")), "m.json");
const r = spawnSync(
  process.execPath,
  [path.join(ici, "mesure-poids-routes.mjs"), dir, sortie, "/apporteur", "--strict"],
  { stdio: "inherit" },
);
if (r.status !== 0) process.exit(r.status ?? 1);

const mesure = JSON.parse(fs.readFileSync(sortie, "utf8"));
const { routes: plafonds } = JSON.parse(
  fs.readFileSync(path.join(ici, "plafonds-poids-apporteur.json"), "utf8"),
);
const fautes = [];
if (Object.keys(mesure).length === 0)
  fautes.push("aucune page /apporteur mesurée (build absent ?)");
for (const [route, { ko }] of Object.entries(mesure).sort()) {
  const p = plafonds[route]?.plafond_ko;
  if (p == null) {
    fautes.push(
      `${route} : ${ko} Ko, AUCUN plafond (ajouter mesure + 5 Ko dans plafonds-poids-apporteur.json, ADR)`,
    );
  } else if (ko > p) {
    fautes.push(`${route} : ${ko} Ko > plafond ${p} Ko`);
  } else console.log(`  ✔ ${route} ${ko} Ko ≤ ${p} Ko`);
}
for (const route of Object.keys(plafonds)) {
  if (!(route in mesure))
    fautes.push(
      `${route} : plafond sans page mesurée (page retirée ? retirer alors sa ligne de plafonds-poids-apporteur.json)`,
    );
}
if (fautes.length) {
  console.error(
    "✖ Plafond de poids de l'espace apporteur :\n" + fautes.map((f) => "  " + f).join("\n"),
  );
  process.exit(1);
}
console.log("✔ Espace apporteur : toutes les pages sous leur plafond.");
