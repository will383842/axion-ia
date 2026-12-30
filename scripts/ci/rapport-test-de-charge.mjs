#!/usr/bin/env node
/**
 * Rapport du test de charge « pic télé » : lit le résumé k6 et les relevés `docker stats`,
 * écrit un tableau par palier (Markdown).
 *
 *   node scripts/ci/rapport-test-de-charge.mjs <resume.json> <releves.txt> [image]
 *
 * Relevés : une ligne par mesure, `epoch_ms;CPU%;mémoire utilisée / limite`.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { SEUIL_ERREURS, SEUIL_P95_MS } from "../load-test-pic-tele-plan.js";

export const LIMITES = [
  "Machine GitHub partagée (pas le serveur de production), et le générateur k6 tourne sur la même : il prend une part du processeur.",
  "Base de données presque vide (migrations seules), aucun jeton Calendly : les pages travaillent moins qu'en production.",
  "Ni Cloudflare ni Caddy devant : pas de cache, pas de compression. Seul le HTML est demandé.",
  "Le serveur de production héberge aussi le staging, le worker, l'espace apporteurs, DocuSeal et le Studio, qui ne tournent pas ici.",
  "Le résultat est un ORDRE DE GRANDEUR, jamais une garantie.",
];

const UNITES = {
  B: 1 / 1024 ** 2,
  KiB: 1 / 1024,
  MiB: 1,
  GiB: 1024,
  kB: 1 / 1049,
  MB: 0.954,
  GB: 954,
};

export function lireReleves(texte) {
  const releves = [];
  for (const ligne of texte.split(/\r?\n/)) {
    const [t, cpu, memoire] = ligne.split(";");
    const mem = /^\s*([0-9.]+)\s*([A-Za-z]+)/.exec(memoire ?? "");
    const releve = {
      t: Number(t),
      cpu: parseFloat(cpu),
      memMio: mem ? Number(mem[1]) * (UNITES[mem[2]] ?? NaN) : NaN,
    };
    if ([releve.t, releve.cpu, releve.memMio].every(Number.isFinite)) releves.push(releve);
  }
  return releves;
}

export function lignesParPalier(resume, releves) {
  return resume.fenetres.map((f) => {
    const mesure = (nom) => resume.metriques[`${nom}{scenario:${f.nom}}`]?.values ?? {};
    const demandes = mesure("http_reqs").count ?? 0;
    const debut = f.debutS * 1000;
    const joueMs = Math.min(f.dureeS * 1000, resume.dureeTestMs - debut);
    if (joueMs <= 0) return { visites: f.visites, verdict: "non joué" };

    const duree = mesure("http_req_duration");
    const erreurs = mesure("http_req_failed").rate ?? 0;
    const abandonnees = mesure("dropped_iterations").count ?? 0;
    const pendant = releves.filter(
      (r) => r.t >= resume.debutMs + debut && r.t <= resume.debutMs + debut + joueMs,
    );
    let verdict = "tenu";
    if (demandes === 0) verdict = "aucune réponse";
    else if (duree["p(95)"] > SEUIL_P95_MS || erreurs > SEUIL_ERREURS) verdict = "ROMPU";
    else if (joueMs < f.dureeS * 1000 - 1000) verdict = "interrompu";
    else if (abandonnees > demandes * 0.01) verdict = "douteux (visites abandonnées)";

    return {
      visites: f.visites,
      verdict,
      demandesParSeconde: demandes / (joueMs / 1000),
      p50: duree.med,
      p95: duree["p(95)"],
      p99: duree["p(99)"],
      erreurs,
      abandonnees,
      cpuMoyen: pendant.length ? pendant.reduce((s, r) => s + r.cpu, 0) / pendant.length : null,
      cpuMax: pendant.length ? Math.max(...pendant.map((r) => r.cpu)) : null,
      memMax: pendant.length ? Math.max(...pendant.map((r) => r.memMio)) : null,
    };
  });
}

const nombre = (v, decimales = 0) =>
  v === null || v === undefined ? "—" : v.toFixed(decimales).replace(".", ",");

export function rapport(resume, releves, image = "") {
  const lignes = lignesParPalier(resume, releves);
  const tenus = [];
  for (const l of lignes) {
    if (l.verdict !== "tenu") break;
    tenus.push(l);
  }
  const dernier = tenus.at(-1);
  return [
    `## Test de charge « pic télé » — mode ${resume.mode}`,
    "",
    image ? `Image : \`${image}\`` : "",
    dernier
      ? `Dernier palier tenu : **${dernier.visites} visites/s** (${nombre(dernier.demandesParSeconde, 1)} requêtes/s au serveur).`
      : "**Aucun palier tenu.**",
    "",
    "| Visites/s | Requêtes/s | p50 (ms) | p95 (ms) | p99 (ms) | Erreurs (%) | Visites abandonnées | CPU moyen (%) | CPU max (%) | Mémoire max (Mio) | Verdict |",
    "| --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | :-- |",
    ...lignes.map(
      (l) =>
        `| ${l.visites} | ${nombre(l.demandesParSeconde, 1)} | ${nombre(l.p50)} | ${nombre(l.p95)} | ${nombre(l.p99)} | ` +
        `${l.erreurs === undefined ? "—" : nombre(l.erreurs * 100, 2)} | ${nombre(l.abandonnees)} | ` +
        `${nombre(l.cpuMoyen)} | ${nombre(l.cpuMax)} | ${nombre(l.memMax)} | ${l.verdict} |`,
    ),
    "",
    `Seuils d'arrêt : p95 > ${SEUIL_P95_MS / 1000} s ou erreurs > ${SEUIL_ERREURS * 100} %. ` +
      "CPU : 100 % = un cœur du conteneur du site.",
    "",
    "### Limites de cette mesure",
    "",
    ...LIMITES.map((l) => `- ${l}`),
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [fichierResume, fichierReleves, image] = process.argv.slice(2);
  if (!fichierResume || !fichierReleves) {
    console.error("Usage : rapport-test-de-charge.mjs <resume.json> <releves.txt> [image]");
    process.exit(1);
  }
  process.stdout.write(
    rapport(
      JSON.parse(readFileSync(fichierResume, "utf8")),
      lireReleves(readFileSync(fichierReleves, "utf8")),
      image,
    ),
  );
}
