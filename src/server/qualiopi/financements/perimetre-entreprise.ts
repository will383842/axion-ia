/**
 * Qualiopi — périmètre d'un dossier de financement : UNE entreprise. Module PUR.
 *
 * En session inter-entreprises, le dossier remis à une entreprise ne contient que ses pièces et ne
 * nomme que ses salariés. Une pièce NOMINATIVE (convention, kit OPCO) porte donc, à l'émission, la
 * liste des inscriptions qu'elle nomme (`metadata.perimetreEntreprise`, des identifiants, jamais un
 * nom) ; on la compare à l'employeur ACTUEL de chacune. Rattachement absent ou douteux : la pièce
 * n'est pas remise, et l'équipe lit pourquoi.
 *
 * Les lectures en base vivent dans `perimetre-entreprise-lecture.ts`.
 */

import type { DocumentType } from "../../../../prisma/generated/client";

/** Clé de `DocumentGenere.metadata`. */
export const CLE_PERIMETRE = "perimetreEntreprise";

export interface PerimetrePiece {
  readonly clientId: string;
  /** Inscriptions nommées sur la pièce. */
  readonly inscriptions: readonly string[];
}

/** Ce que l'émission fige sur une pièce nominative de session inter-entreprises. */
export function metadataPerimetre(
  clientId: string,
  inscriptions: ReadonlyArray<{ readonly id: string }>,
): Record<string, unknown> {
  const perimetre: PerimetrePiece = { clientId, inscriptions: inscriptions.map((i) => i.id) };
  return { [CLE_PERIMETRE]: perimetre };
}

/** Le périmètre figé sur une pièce ; `null` s'il est absent, vide ou illisible. */
export function perimetreDe(metadata: unknown): PerimetrePiece | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const brut = (metadata as Record<string, unknown>)[CLE_PERIMETRE];
  if (typeof brut !== "object" || brut === null) return null;
  const { clientId, inscriptions } = brut as Record<string, unknown>;
  if (typeof clientId !== "string" || !Array.isArray(inscriptions)) return null;
  if (inscriptions.length === 0 || !inscriptions.every((i) => typeof i === "string")) return null;
  return { clientId, inscriptions: inscriptions as string[] };
}

export interface PieceAControler {
  readonly type: DocumentType;
  readonly clientId: string | null;
  readonly metadata: unknown;
}

export interface SessionPerimetre {
  readonly clientId: string | null;
  readonly interEntreprises: boolean;
}

export const MOTIFS_PERIMETRE = {
  autreEntreprise: "rattachée à une autre entreprise",
  sansEntreprise: "aucune entreprise n'est indiquée sur la pièce",
  sansListe:
    "émise sans la liste des salariés de l'entreprise : à régénérer, puis à faire signer si besoin",
  autresPersonnes:
    "nomme une personne qui n'est pas rattachée à cette entreprise : vérifiez les inscriptions, " +
    "puis régénérez la pièce",
  fusions: "les fusions des fiches clients se contredisent : vérifiez-les",
} as const;

/** Pièces qui décrivent l'action, communes à toute la session : elles ne nomment aucun salarié. */
const PIECES_COMMUNES: ReadonlySet<DocumentType> = new Set(["programme", "organisation_action"]);

/**
 * Pourquoi cette pièce ne peut pas être remise à l'entreprise de la session ; `null` si elle le peut.
 *
 * `de` ramène une fiche client à celle qui survit aux fusions ; `employeurs` donne l'employeur
 * actuel de chaque inscription nommée (absente : inscription introuvable, donc douteuse).
 */
export function motifHorsPerimetre(
  session: SessionPerimetre,
  piece: PieceAControler,
  de: (clientId: string) => string,
  employeurs: ReadonlyMap<string, string | null>,
): string | null {
  const memeEntreprise = (id: string | null | undefined): boolean =>
    id != null && session.clientId !== null && de(id) === de(session.clientId);

  if (!session.interEntreprises) {
    // Intra : seule une pièce explicitement au nom d'une AUTRE entreprise est écartée.
    return session.clientId === null || piece.clientId === null || memeEntreprise(piece.clientId)
      ? null
      : MOTIFS_PERIMETRE.autreEntreprise;
  }
  if (piece.clientId !== null && !memeEntreprise(piece.clientId)) {
    return MOTIFS_PERIMETRE.autreEntreprise;
  }
  if (PIECES_COMMUNES.has(piece.type)) return null;
  // Le kit OPCO n'a pas de client en colonne : son entreprise est dans son périmètre.
  if (piece.clientId === null && piece.type !== "kit_opco") return MOTIFS_PERIMETRE.sansEntreprise;
  if (piece.type === "devis") return null;

  const perimetre = perimetreDe(piece.metadata);
  if (perimetre === null) return MOTIFS_PERIMETRE.sansListe;
  if (!memeEntreprise(perimetre.clientId)) return MOTIFS_PERIMETRE.autreEntreprise;
  return perimetre.inscriptions.every((id) => memeEntreprise(employeurs.get(id)))
    ? null
    : MOTIFS_PERIMETRE.autresPersonnes;
}

// ── Fichier remis (ZIP) ─────────────────────────────────────────────────────

const SUFFIXE_ZIP = "--perimetre-entreprise.zip";

/** Clé de stockage du ZIP : elle porte les numéros des pièces jointes, relus à chaque remise. */
export function cleZipDossier(dossierId: string, now: Date, joints: readonly string[]): string {
  return `opco-suivi/${dossierId}/${now.getTime()}--${joints.join("_")}${SUFFIXE_ZIP}`;
}

/** Numéros des pièces d'un ZIP ; `null` pour un ancien fichier, dont le contenu est inconnu. */
export function numerosDuZip(cle: string): string[] | null {
  if (!cle.endsWith(SUFFIXE_ZIP)) return null;
  const [, numeros = ""] = cle.slice(0, -SUFFIXE_ZIP.length).split(/\/\d+--/);
  const liste = numeros.split("_").filter((n) => n !== "");
  return liste.length > 0 ? liste : null;
}
