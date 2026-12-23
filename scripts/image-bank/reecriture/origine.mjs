// G9-11 : avant tout téléchargement d'artefact, le run source doit être un run
// MANUEL de ce workflow, depuis `main`, lancé par le propriétaire (dépôt public).
//   node scripts/image-bank/reecriture/origine.mjs --run 123
//   node scripts/image-bank/reecriture/origine.mjs --run 123 --workflow image-bank-seed.yml

import { execFileSync } from "node:child_process";

import { estLance, lireArguments } from "./commun.mjs";

export const WORKFLOW = ".github/workflows/galerie-reecriture.yml";

export function ecartsOrigine(run, { depot, proprietaire, workflow = WORKFLOW }) {
  const ecarts = [];
  if (String(run?.path ?? "").split("@")[0] !== workflow) ecarts.push("autre workflow");
  if (run?.event !== "workflow_dispatch") ecarts.push("déclenchement non manuel");
  if (run?.head_branch !== "main") ecarts.push("branche autre que main");
  if (
    !proprietaire ||
    run?.actor?.login !== proprietaire ||
    run?.triggering_actor?.login !== proprietaire
  ) {
    ecarts.push("lancé par un autre que le propriétaire");
  }
  if (!depot || run?.head_repository?.full_name !== depot) ecarts.push("autre dépôt");
  return ecarts;
}

if (estLance(import.meta.url)) {
  const options = lireArguments();
  const numero = String(options.run ?? "");
  if (!/^[0-9]+$/.test(numero)) throw new Error("Numéro de run illisible");
  const depot = process.env.GITHUB_REPOSITORY;
  const run = JSON.parse(
    execFileSync("gh", ["api", `repos/${depot}/actions/runs/${numero}`], { encoding: "utf8" }),
  );
  const ecarts = ecartsOrigine(run, {
    depot,
    proprietaire: process.env.GITHUB_REPOSITORY_OWNER,
    workflow: options.workflow ? `.github/workflows/${options.workflow}` : undefined,
  });
  if (ecarts.length) throw new Error(`Run ${numero} refusé : ${ecarts.join(", ")}`);
}
