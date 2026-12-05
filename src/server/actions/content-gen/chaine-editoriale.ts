"use server";

/**
 * Chaîne éditoriale IA : lecture de la console (C14) et décisions sur les propositions de
 * l'analyse hebdomadaire (C15). L'application d'un changement est TOUJOURS une décision humaine ;
 * rien ne s'applique seul (§ 7.4).
 */

import { redirect } from "next/navigation";

import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";
import { analyseHebdoActive } from "@/server/content-gen/chaine/analyse-hebdo/interrupteur";
import { lireVueChaine } from "@/server/content-gen/chaine/vue-console-io";
import type { VueChaine } from "@/server/content-gen/chaine/vue-console";
import {
  lirePanneauJob,
  lireSuiviChaine,
  type PanneauJob,
  type SuiviChaine,
} from "@/server/content-gen/chaine/vue-job-io";
import {
  appliquerPropositionPrisma,
  listerPropositions,
  refuserPropositionPrisma,
  reporterPropositionPrisma,
  retourArrierePropositionPrisma,
  type PropositionVue,
} from "@/server/content-gen/chaine/analyse-hebdo/application-prisma";
import type { ResultatDecision } from "@/server/content-gen/chaine/analyse-hebdo/application";

export async function getVueChaineEditoriale(periodeJours: number): Promise<VueChaine> {
  await requireAdmin();
  const p = Number.isFinite(periodeJours)
    ? Math.min(Math.max(Math.trunc(periodeJours), 7), 180)
    : 30;
  return lireVueChaine(p);
}

/** Panneau « Chaîne » d'un job (lecture seule, aucune saisie). */
export async function getPanneauChaineJob(jobId: string): Promise<PanneauJob> {
  await requireAdmin();
  return lirePanneauJob(jobId);
}

/** Contenus en cours et alarme de la porte (lecture seule). */
export async function getSuiviChaine(periodeJours: number): Promise<SuiviChaine> {
  await requireAdmin();
  const p = Number.isFinite(periodeJours)
    ? Math.min(Math.max(Math.trunc(periodeJours), 7), 180)
    : 30;
  return lireSuiviChaine(p);
}

export async function getPropositionsSemaine(): Promise<ReadonlyArray<PropositionVue>> {
  await requireAdmin();
  return listerPropositions();
}

function cheminRetour(brut: string): string {
  // Chemin interne seulement : jamais d'URL absolue ni de « protocole relatif » (//hôte).
  return brut.startsWith("/") && !brut.startsWith("//") ? brut : "/";
}

/**
 * Applique / refuse / reporte une proposition, ou annule un changement de prompt appliqué.
 * Les garde-fous (« un changement à la fois », version, retour arrière) vivent dans le module pur.
 */
export async function deciderPropositionAction(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("chaine-proposition");
  const id = String(formData.get("id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  const retour = cheminRetour(String(formData.get("retour") ?? ""));
  const decidePar = session.email;

  // Aucune décision tant que la chaîne éditoriale n'est pas explicitement allumée : la console
  // peut rester lisible, mais appliquer/refuser/reporter/annuler est interdit interrupteur éteint.
  if (!analyseHebdoActive()) {
    const separateur = retour.includes("?") ? "&" : "?";
    redirect(`${retour}${separateur}erreur=${encodeURIComponent("Chaîne éditoriale éteinte")}`);
  }

  let resultat: ResultatDecision;
  switch (decision) {
    case "appliquer":
      resultat = await appliquerPropositionPrisma(id, decidePar);
      break;
    case "refuser":
      resultat = await refuserPropositionPrisma(id, decidePar);
      break;
    case "reporter":
      resultat = await reporterPropositionPrisma(id, decidePar);
      break;
    case "retour-arriere":
      resultat = await retourArrierePropositionPrisma(id, decidePar);
      break;
    default:
      resultat = { ok: false, raison: "Décision inconnue" };
  }

  const separateur = retour.includes("?") ? "&" : "?";
  const parametre = resultat.ok
    ? `decision=${encodeURIComponent(decision)}`
    : `erreur=${encodeURIComponent(resultat.raison)}`;
  redirect(`${retour}${separateur}${parametre}`);
}
