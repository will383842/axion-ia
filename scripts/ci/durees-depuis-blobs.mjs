#!/usr/bin/env node
/**
 * Durées par fichier de test, lues dans les rapports blob de « Gate A · couverture » (Vitest 2.1.9), au format de
 * `couverture-morceaux.mjs repartir` : évite de relancer la suite entière (~35 min) pour rééquilibrer.
 *
 *   gh run download <run> -p 'rapport-blob-*' -D blobs/<run>     (3 CI vertes au moins ; ~160 Mo par run)
 *   node scripts/ci/durees-depuis-blobs.mjs blobs durees.json
 *   node scripts/ci/couverture-morceaux.mjs repartir durees.json
 *
 * Les machines de GitHub vont du simple à +60 % : chaque blob est ramené à la même vitesse (rapport médian, sur ses
 * fichiers de plus de 1 s, à la médiane des runs), puis on garde la médiane par fichier.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TOTAL } from "./couverture-morceaux.mjs";

const mediane = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Le blob est au format « flatted » : un tableau plat, où chaque chaîne est l'indice d'une autre case. */
export function lireBlob(texte) {
  const a = JSON.parse(texte);
  const val = (i) => a[Number(i)];
  const ms = (x) => (Number.isFinite(x) ? x : 0);
  return val(a[0][1]).map((i) => {
    const f = val(i);
    const r = f.result ? val(f.result) : {};
    return {
      name: String(val(f.filepath)).replace(/^\/home\/runner\/work\/[^/]+\/[^/]+\//, ""),
      secondes:
        (ms(r.duration) +
          ms(f.collectDuration) +
          ms(f.setupDuration) +
          ms(f.prepareDuration) +
          ms(f.environmentLoad)) /
        1000,
    };
  });
}

/** @param {{name: string, secondes: number}[][]} blobs un tableau par blob */
export function combiner(blobs) {
  const parFichier = (listes) => {
    const m = new Map();
    for (const l of listes)
      for (const x of l) m.set(x.name, [...(m.get(x.name) ?? []), x.secondes]);
    return new Map([...m].map(([f, v]) => [f, mediane(v)]));
  };
  const ref = parFichier(blobs);
  const ramenes = blobs.map((l) => {
    const rapports = l.filter((x) => ref.get(x.name) > 1).map((x) => x.secondes / ref.get(x.name));
    const lenteur = rapports.length ? mediane(rapports) : 1;
    return l.map((x) => ({ name: x.name, secondes: x.secondes / lenteur }));
  });
  return [...parFichier(ramenes)].map(([name, secondes]) => ({ name, secondes }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dossier, sortie] = process.argv.slice(2);
  if (!dossier || !sortie) {
    console.error("usage: durees-depuis-blobs.mjs <dossier des blobs> <durees.json>");
    process.exit(2);
  }
  const fichiers = readdirSync(dossier, { recursive: true }).filter((f) =>
    /blob-\d+-\d+\.json$/.test(f),
  );
  if (fichiers.length < 3 * TOTAL) {
    console.error(
      `${fichiers.length} blobs : il en faut ${3 * TOTAL} (3 runs de ${TOTAL} morceaux).`,
    );
    process.exit(1);
  }
  const durees = combiner(
    fichiers.map((f) => lireBlob(readFileSync(path.join(dossier, f), "utf8"))),
  );
  writeFileSync(sortie, JSON.stringify(durees));
  console.log(
    `${durees.length} fichiers, ${Math.round(durees.reduce((s, d) => s + d.secondes, 0))} s de travail`,
  );
}
