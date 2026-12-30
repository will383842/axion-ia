/**
 * Espace client (ADR 0086, lot L7) : LE contrat de lecture. Tout ce que les pages et la route des pièces
 * lisent est décrit ici. Aucune requête.
 *
 * Trois réponses possibles, à ne jamais confondre :
 *   · une valeur : l'accès est ouvert (une liste vide veut alors bien dire « rien ») ;
 *   · `null` : aucun périmètre. À traiter comme un accès retiré (retour à « demander un lien ») ;
 *   · une exception : panne. Écran d'erreur, jamais « aucun document ».
 *
 * Où trouver chaque fonction :
 *   · `lecture/prestations.ts` : `lireMesPrestations` ;
 *   · `lecture/pieces.ts` : `lireMesPieces`, `lireMaPrestation` ;
 *   · `lecture/compte.ts` : `lireMonCompte` ;
 *   · `lecture/presentation.ts` (pur) : `statutDePrestation`, `versPrestationResumee`, `versDocumentClient`, `famillesVisibles`,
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

/** `projet:<uuid>` s'écrit `projet-<uuid>` dans l'adresse. */
export const cheminPrestation = (cle: string): string =>
  `${CHEMIN_ESPACE_CLIENT}/prestations/${cle.replace(":", "-")}`;

/** Le segment `[cle]` de l'adresse, ou `null` s'il n'a pas la forme attendue. */
export function cleDepuisAdresse(segment: string): string | null {
  const m = /^(projet|devis|session|mission|coaching)-([0-9a-f-]{36})$/.exec(segment);
  return m && `${m[1]}:${m[2]}`;
}

/** Lien `<a>` simple, jamais `<Link>` : un préchargement écrirait une fausse trace d'ouverture. */
export const cheminPiece = (piece: Pick<PieceVue, "genre" | "id">): string =>
  `${CHEMIN_ESPACE_CLIENT}/pieces/${piece.genre}/${piece.id}`;

// ── Bornes ───────────────────────────────────────────────────────────────────

/** Au-delà, `tronque` est vrai : « Les 200 plus récents sont affichés », jamais un faux total. */
export const MAX_AFFICHES = 200;

// ── Pièces ───────────────────────────────────────────────────────────────────

/** Le genre dit QUELLE table l'identifiant désigne. Liste fermée, lue dans l'adresse. */
export const GENRES_PIECE = ["devis", "facture", "document", "document_projet"] as const;
export type GenrePiece = (typeof GENRES_PIECE)[number];

/** Aucune attestation en V1 : elle imprime la réussite et le score du salarié. */
export type TypePiece =
  | "devis"
  | "facture"
  | "avoir"
  | "convention"
  | "convention_tripartite"
  | "programme"
  | "certificat_realisation"
  /** Un compte rendu envoyé : la seule nature montrée (`perimetre-espace-client.ts`). */
  | "document_projet";

/** `attestations` ne contient que des certificats de réalisation, `livrables` que des documents de projet. */
export type FamilleVisible = FamilleDocument;

export interface PieceVue {
  readonly genre: GenrePiece;
  readonly id: string;
  readonly type: TypePiece;
  readonly famille: FamilleVisible;
  /** Vide pour un document de projet : il n'en a pas. Ni son titre interne, ni son nom de fichier ne sont lus. */
  readonly numero: string;
  /** Pour un document de projet, la date d'envoi DÉCLARÉE par l'équipe. */
  readonly date: Date;
  /** Ce qui se télécharge, en clair : « PDF », « Word ». */
  readonly format: string;
  /**
   * Un fichier existe, et peut lui être donné. `false` : la ligne se montre sans bouton. C'est aussi le cas
   * d'une facture de session dont le fichier nomme les salariés d'une autre entreprise, ou des stagiaires
   * pas encore informés.
   */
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
  /**
   * Au moins une session dont les pièces au nom des stagiaires restent hors de l'espace, ou une pièce de
   * l'entreprise que ce rôle verrait et qui n'y est pas servie : l'écran dit qui les remet, et n'affirme pas
   * qu'il n'y a rien à signer.
   */
  readonly remisAutrement: boolean;
}

// ── Prestations ──────────────────────────────────────────────────────────────

export interface MesPrestations {
  /**
   * La plus récente d'abord. `presence.taux` et `satisfaction` ne viennent que des chiffres figés (lot L8) :
   * rien n'est calculé à la lecture. Pas encore publiés, seule la phrase s'affiche.
   * Absents : un projet perdu ou abandonné (jugement interne), un devis seul refusé ou expiré, des
   * exécutions toutes annulées sans devis vivant (leurs pièces restent dans les documents).
   */
  readonly prestations: readonly PrestationVue[];
  readonly tronque: boolean;
}

export interface MaPrestation {
  readonly prestation: PrestationVue;
  readonly pieces: readonly PieceVue[];
  /** L'espace porte plus de pièces que `MAX_AFFICHES` : les plus anciennes de cette prestation manquent. */
  readonly tronque: boolean;
  /** Comme `MesPieces.remisAutrement`, pour cette seule prestation. */
  readonly remisAutrement: boolean;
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
/** `segment` : le `[cle]` de l'adresse. `null` aussi quand il est mal formé, inconnu, ou d'une autre entreprise : `notFound()`. */
export type LireMaPrestation = (membre: Membre, segment: string) => Promise<MaPrestation | null>;
export type LireMesPieces = (membre: Membre) => Promise<MesPieces | null>;
export type LireMonCompte = (membre: MembreConnecte) => Promise<MonCompte | null>;

/**
 * `pieces` : celles de l'espace. Une pièce à signer met sa prestation « à faire ». `maintenant` : une
 * prestation dont toutes les dates sont après ce jour (Paris) est « à venir ».
 */
export type StatutDePrestation = (
  p: PrestationVue,
  pieces: readonly PieceVue[],
  maintenant?: Date,
) => StatutPrestation;
/**
 * `numero` est vide quand le seul numéro est celui d'un devis que ce rôle ne voit pas : ne pas écrire « N° ».
 * `etape` n'est jamais remplie en V1 : aucune donnée ne prouve un rang.
 */
export type VersPrestationResumee = (
  p: PrestationVue,
  pieces: readonly PieceVue[],
  maintenant?: Date,
) => PrestationResumee;
export type VersDocumentClient = (p: PieceVue) => DocumentClient;
/** Les familles que ce rôle peut voir, dans l'ordre des filtres. Une famille interdite en est absente. */
export type FamillesVisibles = (role: RoleEspaceClient) => readonly FamilleVisible[];
/** `?famille=` (`FamilleDemandee`) : `null` (toutes) si la valeur est absente, inconnue OU interdite à ce rôle. */
export type DocumentsASigner = (pieces: readonly PieceVue[]) => readonly PieceVue[];
export type FamilleDemandee = (role: RoleEspaceClient, valeur: unknown) => FamilleVisible | null;

/** Ce que la route des pièces reçoit. Aucune variante ne porte la clé de stockage. */
export type ResultatPiece =
  /** Hors périmètre, hors rôle, annulée, remplacée, spécimen, mal formée, absente : la MÊME réponse. */
  | { readonly etat: "introuvable" }
  /** Débit dépassé, base, stockage ou journal en panne, fichier absent ou changé : retour à la liste. */
  | { readonly etat: "echec" }
  /** Adresse signée, courte. La trace est déjà écrite. */
  | { readonly etat: "servie"; readonly url: string }
  /** Document de projet : ses octets, vérifiés. `nom` est neutre. La trace est déjà écrite. */
  | { readonly etat: "octets"; readonly octets: Uint8Array; readonly nom: string };

export type ServirPiece = (
  /** `sessionId` : la session d'accès est relue juste avant de servir. */
  membre: Membre & Pick<MembreConnecte, "sessionId">,
  demande: {
    readonly genre: string;
    readonly id: string;
    readonly disposition: DispositionFichier;
  },
) => Promise<ResultatPiece>;
