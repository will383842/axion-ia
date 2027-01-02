// Réunit les index partiels. Usage : node assembler-index.mjs <partiel.json>…
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const racine = join(import.meta.dirname, "..");
const vues = new Map();
for (const f of process.argv.slice(2))
  for (const e of JSON.parse(readFileSync(f, "utf8"))) vues.set(e.nom, e);
const pages = new Map();
for (const e of vues.values()) {
  if (!existsSync(join(racine, e.fichier))) continue;
  const cle = `${e.page}-${e.etat}`;
  const p = pages.get(cle) ?? {
    page: e.page,
    etat: e.etat,
    chemin: e.chemin,
    titre: e.mesures?.titre?.replace(/\s+/g, " "),
    fichiers: {},
    mesures: {},
  };
  p.fichiers[e.format] = e.fichier;
  const m = e.mesures ?? {};
  p.mesures[e.format] = {
    statut: e.statut,
    hauteur: m.hauteur,
    deborde: m.deborde,
    mots: m.mots,
    ciblesSous48: m.ciblesSous48,
    textesSous18: m.textesSous18,
  };
  pages.set(cle, p);
}
const liste = [...pages.values()].sort((a, b) => (a.page + a.etat).localeCompare(b.page + b.etat));
writeFileSync(join(racine, "index.json"), JSON.stringify(liste, null, 1) + "\n");
console.log(liste.length, "pages et états,", vues.size, "photos");
