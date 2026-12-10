// « Pour démarrer » (lot DS-26) : l'état de chaque étape, calculé à partir de données EXISTANTES.
// Aucune migration, aucune table. Une étape sans signal fiable reste « à faire » : on n'invente rien.
//
//   · étape 1 « page »    : faite quand la page de la personne est PUBLIÉE sur le site
//                           (fiche d'équipe au statut « publié », `lireVuePageEquipe().etat === "en_ligne"`) ;
//   · étape 2 « carte »   : faite quand le code du QR de sa carte existe (`apporteur_carte_codes`, posé à la
//                           première ouverture de « Mes supports » ou du PDF de la carte) ;
//   · étape 3 « réseaux » : AUCUN signal existant (le téléchargement des images du kit n'est pas journalisé) :
//                           toujours « à faire ».

import { lireCodeCarte } from "../carte-code";
import type { DossierVue } from "../donnees";
import { lireVuePageEquipe } from "../page-equipe-lecture";
import { kitReseauxActif } from "../supports/interrupteur-kit-reseaux";
import type { CleEtape } from "./textes";

export interface SignauxPourDemarrer {
  readonly pageEnLigne: boolean;
  readonly carteCreee: boolean;
  /** Aucun signal fiable aujourd'hui : reste `false`. */
  readonly reseauxFaits: boolean;
}

export interface EtapeEtat {
  readonly cle: CleEtape;
  readonly fait: boolean;
  /** Adresse de l'espace de la personne (id et jeton de SON dossier). */
  readonly href: string;
}

/** Fonction pure : trois étapes, toujours dans le même ordre, avec leur lien. */
export function calculerEtapes(
  signaux: SignauxPourDemarrer,
  base: string,
  kitAllume: boolean,
): readonly EtapeEtat[] {
  return [
    { cle: "page", fait: signaux.pageEnLigne, href: `${base}/ma-page` },
    { cle: "carte", fait: signaux.carteCreee, href: `${base}/supports` },
    {
      cle: "reseaux",
      fait: signaux.reseauxFaits,
      href: kitAllume ? `${base}/supports/kit-reseaux` : `${base}/supports`,
    },
  ];
}

/** Le bloc disparaît quand les trois étapes sont faites. */
export function toutEstFait(etapes: readonly EtapeEtat[]): boolean {
  return etapes.every((e) => e.fait);
}

/** Lecture seule. Une erreur de lecture ne casse jamais l'accueil : l'étape reste « à faire ». */
export async function lirePourDemarrer(
  dossier: DossierVue,
  base: string,
): Promise<readonly EtapeEtat[]> {
  const [pageEnLigne, carteCreee] = await Promise.all([
    (async () => (await lireVuePageEquipe(dossier)).etat === "en_ligne")().catch(() => false),
    (async () => (await lireCodeCarte(dossier.id)) !== null)().catch(() => false),
  ]);
  return calculerEtapes({ pageEnLigne, carteCreee, reseauxFaits: false }, base, kitReseauxActif());
}
