// « Pour démarrer » (lot DS-26) : l'état de chaque étape, calculé à partir de données EXISTANTES.
// Aucune migration, aucune table. Une étape sans signal fiable reste « à faire » : on n'invente rien.
//
//   · étape 1 « page »    : faite quand la fiche d'équipe est PUBLIÉE (`lireVuePageEquipe().slug !== null`,
//                           non nul seulement si le statut est « publié »). On ne lit pas `etat === "en_ligne"` :
//                           une page publiée dont la photo est à refaire (`photo_a_refaire`) compte aussi ;
//   · étape 2 « carte »   : AUCUN signal fiable. Le code du QR (`apporteur_carte_codes`) est créé AUTOMATIQUEMENT
//                           pour tout le monde (PR 3512) : son existence ne prouve rien. Le téléchargement du PDF
//                           de la carte (route `supports/carte/pdf`) n'est pas journalisé, et il n'existe ni
//                           commande d'imprimeur ni visuel de carte enregistré. Toujours « à faire » tant
//                           qu'un signal réel n'est pas enregistré (cela demanderait une table : hors périmètre) ;
//   · étape 3 « réseaux » : AUCUN signal existant (le téléchargement des images du kit n'est pas journalisé) :
//                           toujours « à faire ».
//
// Conséquence : l'étape 3 (et pour l'instant la 2) ne se cochent jamais, donc le bloc reste affiché.

import type { DossierVue } from "../donnees";
import { lireVuePageEquipe } from "../page-equipe-lecture";
import { kitReseauxActif } from "../supports/interrupteur-kit-reseaux";
import type { CleEtape } from "./textes";

export interface SignauxPourDemarrer {
  readonly pageEnLigne: boolean;
  /** Aucun signal fiable aujourd'hui : reste `false` (le code du QR existe pour tous, il ne compte pas). */
  readonly carteFaite: boolean;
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
    { cle: "carte", fait: signaux.carteFaite, href: `${base}/supports` },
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
  /** Seulement quand « Bien démarrer » (DS-16) est allumé : les étapes 2 et 3 se lisent alors dans ses cases. */
  deBienDemarrer?: Pick<SignauxPourDemarrer, "carteFaite" | "reseauxFaits">,
): Promise<readonly EtapeEtat[]> {
  const pageEnLigne = await (async () => (await lireVuePageEquipe(dossier)).slug !== null)().catch(
    () => false,
  );
  return calculerEtapes(
    {
      pageEnLigne,
      carteFaite: deBienDemarrer?.carteFaite ?? false,
      reseauxFaits: deBienDemarrer?.reseauxFaits ?? false,
    },
    base,
    kitReseauxActif(),
  );
}
