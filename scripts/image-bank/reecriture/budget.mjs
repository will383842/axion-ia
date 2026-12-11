// G9-11 : plafond de dépense CUMULÉ entre exécutions. Chaque run reporte le cumul
// des précédents (`anterieur_usd`) à côté de sa dépense : la lecture remonte du
// run le plus récent jusqu'au premier cumul reporté, sans relire les plus anciens
// (dont les artefacts peuvent avoir expiré). Le même couple est écrit en
// annotation du run, gardée plus longtemps qu'un artefact. Une dépense qu'aucune
// des deux sources ne donne lève : jamais de sous-compte.
// Écrit `DEJA_USD` pour l'étape suivante et remet à zéro la dépense de CE run.
//   node scripts/image-bank/reecriture/budget.mjs --dossier travail
//   node scripts/image-bank/reecriture/budget.mjs --dossier travail --reporter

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

const estMontant = (n) => Number.isFinite(n) && n >= 0;

export function depenseAnterieure({ runCourant, lister, jobs, lireDepense }) {
  // En file d'attente : rien dépensé. En cours : dépense inconnue.
  const autres = lister().filter(
    (run) => String(run.id) !== String(runCourant) && !EN_ATTENTE.includes(run.status),
  );
  for (const run of autres) {
    if (run.status !== "completed") throw new Error(`Run ${run.id} encore en cours : refus`);
  }
  let total = 0;
  // Les runs ne se chevauchent pas (`concurrency`) : le cumul d'un run couvre les plus anciens.
  for (const run of autres.sort((a, b) => Number(b.id) - Number(a.id))) {
    const travaux = jobs(run.id);
    if (!aPuPayer(travaux)) continue;
    const depense = lireDepense(run.id, travaux);
    const reporte = depense?.anterieur_usd;
    if (!estMontant(depense?.total_usd) || (reporte !== undefined && !estMontant(reporte))) {
      throw new Error(`Dépense du run ${run.id} illisible : refus`);
    }
    total += depense.total_usd;
    if (reporte !== undefined) return total + reporte;
  }
  return total;
}

export const TITRE_ANNOTATION = "galerie-g9-11-cumul";

export const annotationDepense = (depense) =>
  `::notice title=${TITRE_ANNOTATION}::${JSON.stringify(depense)}`;

/** L'artefact, sinon (expiré) l'annotation du run ; sans les deux, l'erreur remonte. */
export function lireAvecRepli(lireArtefact, lireAnnotations) {
  try {
    return lireArtefact();
  } catch (erreur) {
    const reportees = lireAnnotations()
      .filter((a) => a.title === TITRE_ANNOTATION)
      .map((a) => JSON.parse(a.message));
    if (reportees.length === 0) throw erreur;
    const cumul = (d) => d.total_usd + (d.anterieur_usd ?? 0);
    return reportees.reduce((a, b) => (cumul(b) > cumul(a) ? b : a));
  }
}

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const lignes = (chemin, filtre) =>
  gh("api", "--paginate", chemin, "--jq", filtre)
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));

if (estLance(import.meta.url)) {
  const options = lireArguments();
  const dossier = options.dossier ?? "travail";
  const fichier = join(dossier, "depense.json");
  if (options.reporter) {
    const depense = lireJson(fichier);
    if (!depense) throw new Error("depense.json absent : rien à reporter");
    console.log(annotationDepense(depense));
  } else {
    const depot = process.env.GITHUB_REPOSITORY;
    const base = `repos/${depot}/actions`;
    const deja = depenseAnterieure({
      runCourant: process.env.GITHUB_RUN_ID,
      lister: () =>
        lignes(
          `${base}/workflows/galerie-reecriture.yml/runs?per_page=100`,
          ".workflow_runs[] | {id, status}",
        ),
      jobs: (id) =>
        lignes(`${base}/runs/${id}/jobs?filter=all&per_page=100`, ".jobs[] | {id, steps}"),
      lireDepense: (id, travaux) =>
        lireAvecRepli(
          () => {
            const cible = mkdtempSync(join(tmpdir(), "depense-"));
            gh("run", "download", String(id), "-R", depot, "-n", ARTEFACT, "-D", cible);
            return lireJson(join(cible, "depense.json"));
          },
          () =>
            travaux.flatMap((job) =>
              lignes(
                `repos/${depot}/check-runs/${job.id}/annotations?per_page=100`,
                ".[] | {title, message}",
              ),
            ),
        ),
    });
    ecrireJson(fichier, { total_usd: 0, appels: 0, anterieur_usd: deja });
    appendFileSync(process.env.GITHUB_ENV, `DEJA_USD=${deja}\n`);
    console.log(`Dépense des runs précédents : ${deja.toFixed(2)} $.`);
  }
}
