/**
 * Le contrôle d'accès de « Trouver », commun à l'écran et aux actions : annuaire allumé, lien
 * personnel valide, contrat signé qui ouvre l'annuaire, dossier non restreint, nouvel espace ouvert à cet apporteur.
 * Module serveur.
 */

import "server-only";

import { notFound } from "next/navigation";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien, type DossierVue } from "@/features/apporteurs-reseau/donnees";
import {
  annuaireOuvert,
  annuaireOuvertPour,
} from "@/features/apporteurs-reseau/annuaire/ouverture";
import { annuaireActif } from "@/features/apporteurs-reseau/interrupteur-annuaire";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

export async function accesAnnuaire(dossier: DossierVue | null): Promise<DossierVue> {
  if (!annuaireActif()) notFound();
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();
  if (!(await annuaireOuvertPour(dossier.id))) notFound();
  return dossier;
}

export async function accesParLien(id: string, jeton: string): Promise<DossierVue> {
  if (!annuaireActif()) notFound();
  return accesAnnuaire(await lireDossierParLien(id, jeton));
}

/**
 * L'entrée « Trouver » du menu : les conditions de `accesAnnuaire`, sans 404. Au moindre doute, fermé :
 * le menu reste alors celui d'avant.
 */
export async function entreeTrouverOuverte(id: string, jeton: string): Promise<boolean> {
  if (!annuaireActif() || !espaceV10Pour(id)) return false;
  try {
    const dossier = await lireDossierParLien(id, jeton);
    return !!dossier && (await annuaireOuvert(dossier));
  } catch {
    return false;
  }
}
