/**
 * Espace client (ADR 0086, lot L7) : LE contrat de lecture. Tout ce que les pages et la route des pièces
 * lisent est décrit ici. Aucune requête, aucun import exécuté.
 *
 * Trois réponses possibles, à ne jamais confondre :
 *   · une valeur : l'accès est ouvert (une liste vide veut alors bien dire « rien ») ;
 *   · `null` : aucun périmètre. À traiter comme un accès retiré (retour à « demander un lien ») ;
 *   · une exception : panne. Écran d'erreur, jamais « aucun document ».
 *
 * Où trouver chaque fonction :
 *   · `lecture/prestations.ts` : `lireMesPrestations`, `lireMaPrestation` ;
 *   · `lecture/pieces.ts` : `lireMesPieces` ;
 *   · `lecture/compte.ts` : `lireMonCompte` ;
 *   · `lecture/presentation.ts` (pur) : `versPrestationResumee`, `versDocumentClient`, `famillesVisibles`,
 *     `familleDemandee`, `documentsASigner` ;
 *   · `pieces/servir.ts` : `servirPiece`, pour la seule route des pièces.
 */
import type {
  DocumentClient,
  FamilleDocument,
  PrestationResumee,
  StatutPrestation,
} from "@/components/espace-client/v2027/types";
import type { DispositionFichier } from "@/lib/content-disposition";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

import type { MembreConnecte } from "../acces/session";
import { CHEMIN_ESPACE_CLIENT } from "../routes";

// ── Adresses ─────────────────────────────────────────────────────────────────

export const CHEMIN_DOCUMENTS = `${CHEMIN_ESPACE_CLIENT}/documents`;
export const CHEMIN_COMPTE = `${CHEMIN_ESPACE_CLIENT}/compte`;
/** Le téléchargement a échoué (stockage ou journal en panne) : la page le dit et propose de réessayer. */
export const CHEMIN_DOCUMENTS_ECHEC = `${CHEMIN_DOCUMENTS}?echec=1`;

export const cheminPrestation = (cle: string): string =>
  `${CHEMIN_ESPACE_CLIENT}/prestations/${cle}`;

/** Lien `<a>` simple, jamais `<Link>` : un préchargement écrirait une fausse trace d'ouverture. */
export const cheminPiece = (piece: Pick<PieceVue, "genre" | "id">): string =>
  `${CHEMIN_ESPACE_CLIENT}/pieces/${piece.genre}/${piece.id}`;

// ── Bornes ───────────────────────────────────────────────────────────────────

/** Au-delà, `tronque` est vrai : « Les 200 plus récents sont affichés », jamais un faux total. */
export const MAX_AFFICHES = 200;

// ── Pièces ───────────────────────────────────────────────────────────────────

/** Le genre dit QUELLE table l'identifiant désigne. Liste fermée, lue dans l'adresse. */
export const GENRES_PIECE = ["devis", "facture", "document"] as const;
export type GenrePiece = (typeof GENRES_PIECE)[number];

/** Aucune attestation en V1 : elle imprime la réussite et le score du salarié. */
export type TypePiece =
  | "devis"
  | "facture"
  | "avoir"
  | "convention"
  | "convention_tripartite"
  | "programme"
  | "certificat_realisation";

/** `livrables` : pas avant le lot L9. `attestations` ne contient que des certificats de réalisation. */
export type FamilleVisible = Exclude<FamilleDocument, "livrables">;

export interface PieceVue {
  readonly genre: GenrePiece;
  readonly id: string;
  readonly type: TypePiece;
  readonly famille: FamilleVisible;
  readonly numero: string;
  readonly date: Date;
  /** Un fichier existe pour elle. `false` : la ligne se montre sans bouton. */
  readonly servable: boolean;
  /** Statut du devis ou de la facture ; `null` pour un document. */
  readonly statut: string | null;
  readonly signature:
    | { readonly etat: "signee" }
    /** `lienEnvoye` : un lien de signature encore valide existe. Sinon, ne pas dire qu'il a été envoyé. */
    | { readonly etat: "a_signer"; readonly lienEnvoye: boolean }
    | null;
  /** La prestation à laquelle elle se rattache, si cette prestation est elle-même montrée. */
  readonly prestation: { readonly cle: string; readonly libelle: string } | null;
}

export interface MesPieces {
  /** La plus récente d'abord. */
  readonly pieces: readonly PieceVue[];
  readonly tronque: boolean;
}

// ── Prestations ──────────────────────────────────────────────────────────────

export interface MesPrestations {
  /** La plus récente d'abord. En V1, `presence.tauxPct` vaut TOUJOURS `null` : seule la phrase s'affiche. */
  readonly prestations: readonly PrestationVue[];
  readonly tronque: boolean;
}

export interface MaPrestation {
  readonly prestation: PrestationVue;
  readonly pieces: readonly PieceVue[];
}

// ── Compte ───────────────────────────────────────────────────────────────────

export interface MonCompte {
  readonly entreprise: string;
  /** Sur une ligne ; `null` si la fiche n'en porte pas. */
  readonly adresse: string | null;
  readonly personne: string;
  /** L'adresse invitée, celle qui reçoit les liens. */
  readonly email: string;
  readonly role: RoleEspaceClient;
}

// ── Signatures ───────────────────────────────────────────────────────────────

type Membre = Pick<MembreConnecte, "membreId" | "clientId" | "role">;

export type LireMesPrestations = (membre: Membre) => Promise<MesPrestations | null>;
/** `null` aussi quand la clé est mal formée, inconnue, ou d'une autre entreprise : `notFound()`. */
export type LireMaPrestation = (membre: Membre, cle: string) => Promise<MaPrestation | null>;
export type LireMesPieces = (membre: Membre) => Promise<MesPieces | null>;
export type LireMonCompte = (membre: MembreConnecte) => Promise<MonCompte | null>;

export type VersPrestationResumee = (p: PrestationVue) => PrestationResumee;
export type StatutDePrestation = (p: PrestationVue) => StatutPrestation;
export type VersDocumentClient = (p: PieceVue) => DocumentClient;
/** Les familles que ce rôle peut voir, dans l'ordre des filtres. Une famille interdite en est absente. */
export type FamillesVisibles = (role: RoleEspaceClient) => readonly FamilleVisible[];
/** `?famille=` : `null` (toutes) si la valeur est absente, inconnue OU interdite à ce rôle. */
export type FamilleDemandee = (role: RoleEspaceClient, valeur: unknown) => FamilleVisible | null;

/** Ce que la route des pièces reçoit. Aucune variante ne porte la clé de stockage. */
export type ResultatPiece =
  /** Hors périmètre, hors rôle, annulée, remplacée, spécimen, mal formée, absente : la MÊME réponse. */
  | { readonly etat: "introuvable" }
  /** Débit dépassé, stockage ou journal en panne, fichier absent : retour à la liste, sans pièce. */
  | { readonly etat: "echec" }
  /** Adresse signée, courte. La trace est déjà écrite. */
  | { readonly etat: "servie"; readonly url: string };

export type ServirPiece = (
  membre: Membre,
  demande: {
    readonly genre: string;
    readonly id: string;
    readonly disposition: DispositionFichier;
  },
) => Promise<ResultatPiece>;
