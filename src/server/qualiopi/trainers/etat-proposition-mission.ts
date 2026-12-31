/**
 * REFONTE-514 — faut-il parler de « proposition » pour ce formateur ?
 *
 * Aucune proposition n'est due à un formateur interne (`accordRequis`) : sans ligne de mission,
 * l'écran de la session ne doit pas laisser croire à un e-mail non parti.
 */
import type { TrainerStatut } from "../../../../prisma/generated/client";
import { accordRequis } from "./delai-reponse-mission";

export const ETAT_ACCORD_NON_DEMANDE = "accord non demandé : formateur interne.";
export const ETAT_AUCUNE_PROPOSITION =
  "aucune proposition envoyée (affectation antérieure au 3 septembre 2026, ou e-mail non parti).";

/** Statut inconnu (formateur absent de la liste chargée) : comportement d'un sous-traitant. */
export function propositionDue(statut: TrainerStatut | undefined): boolean {
  return statut === undefined || accordRequis(statut);
}

export function etatSansProposition(statut: TrainerStatut | undefined): string {
  return propositionDue(statut) ? ETAT_AUCUNE_PROPOSITION : ETAT_ACCORD_NON_DEMANDE;
}
