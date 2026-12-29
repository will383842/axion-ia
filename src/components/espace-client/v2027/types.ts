/**
 * Types des écrans de l'espace client entreprise. Composants PURS : tout arrive par props, déjà filtré par le serveur
 * (périmètre et rôle, ADR 0086). Aucun type ne prévoit de nom de participant ni de taux individuel.
 */
import type { ReactNode } from "react";

import type { NomPicto } from "./Pictos";

/** Liste fermée (ADR 0086, Q11). Mêmes valeurs que `acces-membre.ts` : un test compare les deux. */
export type RoleEspace = "responsable" | "facturation" | "formation_rh" | "lecteur";

export const LIBELLE_ROLE: Readonly<Record<RoleEspace, string>> = {
  responsable: "Responsable",
  facturation: "Facturation",
  formation_rh: "Formation-RH",
  lecteur: "Lecteur",
};

export const ROLES: readonly RoleEspace[] = [
  "responsable",
  "facturation",
  "formation_rh",
  "lecteur",
];

export type PageEspace = "accueil" | "documents" | "compte";

/** Nombre de lignes lues au plus. Même valeur que `MAX_AFFICHES` du serveur : un test compare les deux. */
export const MAX_AFFICHES = 200;

export interface CadreEspace {
  /** Nom affiché de la personne connectée. */
  readonly personne: string;
  readonly entreprise: string;
  readonly role: RoleEspace;
  readonly liens: Readonly<Record<PageEspace, string>> & { readonly ecrire: string };
  /** Nombre de documents à signer : pastille sur « Documents ». */
  readonly aSigner?: number;
  /** Emplacement : bouton « Quitter » de l'en-tête (lot L4). */
  readonly quitter?: ReactNode;
  /**
   * « Mes prestations » dans la barre latérale. Rempli SEULEMENT par la page qui lit déjà cette liste (l'accueil) :
   * ailleurs la section n'existe pas, pour n'ajouter aucune requête.
   */
  readonly prestations?: ReadonlyArray<
    Pick<PrestationResumee, "cle" | "href" | "libelle" | "type">
  >;
}

export interface Lien {
  readonly libelle: string;
  readonly href: string;
  readonly picto?: NomPicto;
}

export type StatutPrestation = "a_faire" | "a_venir" | "en_cours" | "terminee";

export type TypePrestation =
  | "journee_ia"
  | "formation"
  | "audit"
  | "coaching"
  | "integration_automatisation"
  | "site_internet"
  | "conference"
  | "autre";

export interface PrestationResumee {
  readonly cle: string;
  readonly href: string;
  readonly type: TypePrestation;
  /** Nom de l'offre, jamais le titre interne du projet (Q4). */
  readonly libelle: string;
  /** Vide quand le rôle ne voit pas la pièce qui porte ce numéro : rien n'est alors écrit. */
  readonly numero: string;
  readonly statut: StatutPrestation;
  /** Absent pour un coaching : aucun avancement en V1 (Q13), même si une étape est fournie. */
  readonly etape?: { readonly rang: number; readonly total: number; readonly nom: string };
}

export type FamilleDocument = "devis" | "conventions" | "factures" | "attestations" | "livrables";

export type EtatDocument =
  "a_signer" | "signe" | "signee" | "a_regler" | "reglee" | "nouveau" | "facture_opco" | "refuse";

export interface DocumentClient {
  readonly cle: string;
  readonly famille: FamilleDocument;
  /** Sinon, celui de la famille. */
  readonly picto?: NomPicto;
  readonly titre: string;
  /** Avec son article, pour les lecteurs d'écran : « la convention de formation ». */
  readonly titreAvecArticle: string;
  readonly prestation?: string;
  readonly date?: string;
  /** Format du fichier, en clair (« PDF », « Word ») : lu par les lecteurs d'écran avec « Télécharger ». */
  readonly format: string;
  readonly etat?: EtatDocument;
  /** Absents : la ligne seule est montrée (facture adressée à l'OPCO, Q5). */
  readonly hrefLecture?: string;
  readonly hrefTelechargement?: string;
  readonly signature?: string;
  /** Pièce annulée : numéro de celle qui la remplace. */
  readonly remplaceePar?: string;
}
