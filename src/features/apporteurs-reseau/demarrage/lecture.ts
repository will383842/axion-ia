import "server-only";

// « Bien démarrer » (lot DS-16) : LECTURE seule. Les cases posées à la main viennent de la table
// `apporteur_demarrage_etapes` ; la photo, la page et la première entreprise se LISENT dans leurs tables
// d'origine (fiche d'équipe, présentations) et ne sont JAMAIS recopiées dans cette table. Toute lecture
// filtre par l'identifiant du dossier lu par le jeton. Éteint : on n'arrive jamais ici (l'appelant teste
// `demarrageActif()` avant).

import { prisma } from "@/lib/prisma";

import type { DossierVue } from "../donnees";
import { lireAccordPage, lireVuePageEquipe } from "../page-equipe-lecture";
import { ficheAUnePhotoUtilisable } from "../page-equipe-photo-espace";
import {
  CHOIX_ETAPE,
  CLES_ETAPES,
  CLE_PARCOURS_RANGE,
  calculerParcours,
  type Accord,
  type ChoixEtape,
  type CleEtapeDemarrage,
  type Parcours,
} from "./etapes";

export interface LectureDemarrage {
  readonly parcours: Parcours;
  /** Une présentation d'entreprise existe déjà : la carte « Déclarer ma première entreprise » passe à « faite ». */
  readonly premiereEntrepriseFaite: boolean;
  readonly accord: Accord;
}

const estCle = (s: string): s is CleEtapeDemarrage =>
  (CLES_ETAPES as readonly string[]).includes(s);
const estChoix = (s: string): s is ChoixEtape => (CHOIX_ETAPE as readonly string[]).includes(s);

/** Les cases de CETTE personne : lignes inconnues ou à la valeur inconnue ignorées. */
export async function lireCases(apporteurId: string): Promise<{
  cases: Partial<Record<CleEtapeDemarrage, ChoixEtape>>;
  range: boolean;
}> {
  const lignes = await prisma.apporteurDemarrageEtape.findMany({
    where: { apporteurId },
    select: { etape: true, etat: true },
  });
  const cases: Partial<Record<CleEtapeDemarrage, ChoixEtape>> = {};
  let range = false;
  for (const l of lignes) {
    if (l.etape === CLE_PARCOURS_RANGE) range = true;
    else if (estCle(l.etape) && estChoix(l.etat)) cases[l.etape] = l.etat;
  }
  return { cases, range };
}

export async function lireDemarrage(dossier: DossierVue): Promise<LectureDemarrage> {
  const [{ cases, range }, vue, entreprise, accord] = await Promise.all([
    lireCases(dossier.id),
    lireVuePageEquipe(dossier),
    prisma.presentationEntreprise.findFirst({
      where: { apporteurId: dossier.id },
      select: { id: true },
    }),
    lireAccordPage(dossier).catch((): Accord => "m"),
  ]);
  return {
    parcours: calculerParcours({
      cases,
      photoFaite: ficheAUnePhotoUtilisable(vue),
      pageFaite: vue.slug !== null,
      range,
    }),
    premiereEntrepriseFaite: entreprise !== null,
    accord,
  };
}
