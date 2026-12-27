/**
 * Pièces montrées au client sur la page de documents de son devis. LECTURE SEULE : rien n'est écrit ici.
 *
 * Aujourd'hui, la seule pièce réellement jointe à un devis est son PDF (aucune table ne rattache d'autre
 * fichier à un devis). La liste réelle n'a donc qu'une entrée ; elle s'allongera avec le rattachement.
 *
 * L'appelant a DÉJÀ vérifié le jeton (`verifierTokenDocument`). Une pièce que la route du PDF refuserait
 * (annulée, autre qu'un devis, devis brouillon, refusé ou expiré) est refusée ici aussi : jamais de bouton
 * qui mènerait à une page introuvable.
 *
 * Node runtime (Prisma).
 */
import { prisma } from "@/lib/prisma";

import type { EtatInterrupteur } from "../socle/interrupteurs";

export interface PieceDuDevis {
  readonly cle: string;
  readonly intitule: string;
  readonly type: string;
  readonly date: Date;
  /** Vrai seulement si une route existante sert le fichier avec le même jeton (`portail/signer/[token]/pdf`). */
  readonly telechargeable: boolean;
}

export type LectureDocumentsDevis =
  | {
      readonly etat: "liste";
      readonly essai: boolean;
      readonly pieces: ReadonlyArray<PieceDuDevis>;
    }
  /** Même écran qu'un jeton refusé. */
  | { readonly etat: "refus" }
  /** Interrupteur en « essai » et client réel : la page n'existe pas pour lui. */
  | { readonly etat: "absente" };

/** Jeu d'essai : aucun nom, aucun numéro réel, aucun fichier derrière (donc aucun bouton). */
export const PIECES_ESSAI: ReadonlyArray<PieceDuDevis> = [
  {
    cle: "essai-devis",
    intitule: "Devis d’exemple",
    type: "Devis",
    date: new Date("2027-01-04T09:00:00Z"),
    telechargeable: false,
  },
  {
    cle: "essai-programme",
    intitule: "Programme d’exemple",
    type: "Programme",
    date: new Date("2027-01-04T09:00:00Z"),
    telechargeable: false,
  },
  {
    cle: "essai-conditions",
    intitule: "Conditions générales d’exemple",
    type: "Conditions générales",
    date: new Date("2027-01-05T09:00:00Z"),
    telechargeable: false,
  },
  {
    cle: "essai-presentation",
    intitule: "Présentation d’exemple",
    type: "Présentation",
    date: new Date("2027-01-05T09:00:00Z"),
    telechargeable: false,
  },
];

const STATUTS_LISIBLES: ReadonlySet<string> = new Set([
  "envoye",
  "accepte",
  "transforme_convention",
]);

export async function lireDocumentsDevis(
  documentGenereId: string,
  etat: Exclude<EtatInterrupteur, "eteint">,
): Promise<LectureDocumentsDevis> {
  const devis = await prisma.devis.findFirst({
    where: { documentGenereId },
    select: {
      numero: true,
      statut: true,
      sentAt: true,
      clientId: true,
      documentGenere: {
        select: { type: true, pdfUrl: true, createdAt: true, annuleeAt: true },
      },
    },
  });
  const piece = devis?.documentGenere ?? null;
  if (devis === null || piece === null) return { etat: "refus" };

  if (etat === "essai") {
    const fiche = await prisma.clientTestInterne.findUnique({
      where: { clientId: devis.clientId },
      select: { clientId: true },
    });
    if (fiche === null) return { etat: "absente" };
  }

  if (piece.type !== "devis" || piece.annuleeAt !== null || !STATUTS_LISIBLES.has(devis.statut)) {
    return { etat: "refus" };
  }

  if (etat === "essai") return { etat: "liste", essai: true, pieces: PIECES_ESSAI };

  return {
    etat: "liste",
    essai: false,
    pieces: [
      {
        cle: "devis",
        intitule: `Devis ${devis.numero}`,
        type: "Devis",
        date: devis.sentAt ?? piece.createdAt,
        telechargeable: piece.pdfUrl !== null && piece.pdfUrl !== "",
      },
    ],
  };
}
