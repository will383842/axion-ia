// G9-11 : plafond de dépense CUMULÉ entre exécutions. Additionne les artefacts
// `galerie-g9-11-depense` de tous les runs précédents ; toute lecture ratée lève.
// Écrit `DEJA_USD` pour l'étape suivante et remet à zéro la dépense de CE run.
//   node scripts/image-bank/reecriture/budget.mjs --dossier travail

import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ecrireJson, estLance, lireArguments, lireJson } from "./commun.mjs";

const ARTEFACT = "galerie-g9-11-depense";
const EN_ATTENTE = ["queued", "pending", "waiting", "requested"];

/** Un run a pu payer si « Proposer » a démarré après la lecture du budget. */
const aPuPayer = (jobs) =>
  jobs.some((job) => {
    const etape = (nom) => (job.steps ?? []).find((s) => s.name === nom);
    const proposer = etape("Proposer");
    return (
      etape("Dépense déjà engagée")?.conclusion === "success" &&
      Boolean(proposer) &&
      proposer.conclusion !== "skipped"
    );
  });

export function depenseAnterieure({ runCourant, lister, jobs, lireDepense }) {
  let total = 0;
  for (const run of lister()) {
    if (String(run.id) === String(runCourant)) continue;
    // En file d'attente : rien dépensé. En cours : dépense inconnue.
    if (EN_ATTENTE.includes(run.status)) continue;
    if (run.status !== "completed") throw new Error(`Run ${run.id} encore en cours : refus`);
    if (!aPuPayer(jobs(run.id))) continue;
    const montant = lireDepense(run.id)?.total_usd;
    if (!Number.isFinite(montant) || montant < 0) {
      throw new Error(`Dépense du run ${run.id} illisible : refus`);
    }
    total += montant;
  }
  return total;
}

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const lignes = (chemin, filtre) =>
  gh("api", "--paginate", chemin, "--jq", filtre)
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));

if (estLance(import.meta.url)) {
  const dossier = lireArguments().dossier ?? "travail";
  const depot = process.env.GITHUB_REPOSITORY;
  const base = `repos/${depot}/actions`;
  const deja = depenseAnterieure({
    runCourant: process.env.GITHUB_RUN_ID,
    lister: () =>
      lignes(
        `${base}/workflows/galerie-reecriture.yml/runs?per_page=100`,
        ".workflow_runs[] | {id, status}",
      ),
    jobs: (id) => lignes(`${base}/runs/${id}/jobs?filter=all&per_page=100`, ".jobs[] | {steps}"),
    lireDepense: (id) => {
      const cible = mkdtempSync(join(tmpdir(), "depense-"));
      gh("run", "download", String(id), "-R", depot, "-n", ARTEFACT, "-D", cible);
      return lireJson(join(cible, "depense.json"));
    },
  });
  ecrireJson(join(dossier, "depense.json"), { total_usd: 0, appels: 0 });
  appendFileSync(process.env.GITHUB_ENV, `DEJA_USD=${deja}\n`);
  console.log(`Dépense des runs précédents : ${deja.toFixed(2)} $.`);
}
