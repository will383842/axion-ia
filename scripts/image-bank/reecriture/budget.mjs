// G9-11 : plafond de dépense CUMULÉ entre exécutions. Dépôt PUBLIC : AUCUN montant ne sort
// en clair (ni journal, ni résumé, ni annotation, ni artefact). La dépense d'un run est
// gardée dans un fichier CHIFFRÉ (`depense.json.enc`, AES-256-GCM, clé = secret du dépôt
// `DEPENSE_CLE`), seul artefact de dépense. Chaque run reporte le cumul des précédents
// (`anterieur_usd`) à côté de sa dépense : la lecture remonte du run le plus récent
// jusqu'au premier cumul reporté. Sans clé ou sans lecture possible : refus, jamais de
// sous-compte. Les anciens runs (artefact ou annotation en clair) restent lisibles.
// Écrit `DEJA_USD` pour l'étape suivante et remet à zéro la dépense de CE run.
//   node scripts/image-bank/reecriture/budget.mjs --dossier travail --depense prive/depense.json
//   node scripts/image-bank/reecriture/budget.mjs --depense prive/depense.json --chiffrer

import { execFileSync } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ecrireJson, estLance, lireArguments, lireJson } from "./commun.mjs";

const ARTEFACT = "galerie-g9-11-depense";

const cleDe = (secret) => {
  if (!secret) throw new Error("Clé de la dépense absente : refus");
  return createHash("sha256").update(secret).digest();
};

/** AES-256-GCM, rendu en base64 : iv (12) + étiquette (16) + texte chiffré. */
export function chiffrerDepense(depense, secret) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cleDe(secret), iv);
  const corps = Buffer.concat([c.update(JSON.stringify(depense), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corps]).toString("base64");
}

export function dechiffrerDepense(texte, secret) {
  const tampon = Buffer.from(String(texte).trim(), "base64");
  const d = createDecipheriv("aes-256-gcm", cleDe(secret), tampon.subarray(0, 12));
  d.setAuthTag(tampon.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(tampon.subarray(28)), d.final()]).toString("utf8"));
}

/** Lit la dépense d'un artefact téléchargé : chiffrée, sinon (ancien run) en clair. */
export function lireDepenseDossier(dossier, secret) {
  const chiffre = join(dossier, "depense.json.enc");
  if (existsSync(chiffre)) return dechiffrerDepense(readFileSync(chiffre, "utf8"), secret);
  return lireJson(join(dossier, "depense.json"));
}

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

/**
 * L'artefact, sinon (expiré) l'annotation d'un ANCIEN run (écrite avant le chiffrement, jamais
 * réécrite) ; sans les deux, l'erreur remonte.
 */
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
  const fichier = options.depense ?? join(dossier, "depense.json");
  if (options.chiffrer) {
    const depense = lireJson(fichier);
    if (!depense) throw new Error("depense.json absent : rien à reporter");
    writeFileSync(`${fichier}.enc`, chiffrerDepense(depense, process.env.DEPENSE_CLE), "utf8");
  } else {
    cleDe(process.env.DEPENSE_CLE);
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
            return lireDepenseDossier(cible, process.env.DEPENSE_CLE);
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
    console.log("Dépense des runs précédents relue (montant non publié).");
  }
}
