/**
 * L'ÉTAT D'UNE SESSION QU'ON ANNONCE (L5d) : une empreinte de ce que disent les e-mails de
 * changement de session (statut, dates, journées, lieu, formateur).
 *
 * L'émetteur la pose dans la charge (`etat`) ; le filet du départ la recalcule. Si elle diffère,
 * l'e-mail préparé n'est plus vrai et il est retenu. Une seule fonction et une seule sélection
 * pour les deux côtés : deux listes de champs finiraient par diverger.
 *
 * Module PUR : ni Prisma, ni Next, ni `server-only` (trajet du worker d'e-mails).
 */

import { createHash } from "node:crypto";

export interface EtatSessionAnnonce {
  readonly statut: string;
  readonly dateDebut: Date;
  readonly dateFin: Date;
  readonly jours: ReadonlyArray<{
    readonly date: Date;
    readonly heureDebut: string;
    readonly heureFin: string;
    readonly trainerId: string | null;
  }>;
  readonly lieuType: string | null;
  readonly lieuIntitule: string | null;
  readonly lieuAdresse: string | null;
  readonly lieuCodePostal: string | null;
  readonly lieuVille: string | null;
  readonly lieuSalle: string | null;
  readonly lieuVisioUrl: string | null;
  readonly formateurPrincipalId: string | null;
}

/** La sélection Prisma qui rend un `EtatSessionAnnonce`. */
export const SELECTION_ETAT_ANNONCE = {
  statut: true,
  dateDebut: true,
  dateFin: true,
  jours: { select: { date: true, heureDebut: true, heureFin: true, trainerId: true } },
  lieuType: true,
  lieuIntitule: true,
  lieuAdresse: true,
  lieuCodePostal: true,
  lieuVille: true,
  lieuSalle: true,
  lieuVisioUrl: true,
  formateurPrincipalId: true,
} as const;

/** Vide et absent disent la même chose : rien à annoncer. */
const texte = (v: string | null): string | null => v?.trim() || null;

/** Empreinte stable (16 caractères hexadécimaux). L'ordre des journées lues ne compte pas. */
export function empreinteEtatSession(etat: EtatSessionAnnonce): string {
  const jours = etat.jours
    .map((j) => [j.date.toISOString(), j.heureDebut, j.heureFin, j.trainerId])
    .sort((a, b) => String(a).localeCompare(String(b)));
  const canonique = JSON.stringify([
    etat.statut,
    etat.dateDebut.toISOString(),
    etat.dateFin.toISOString(),
    jours,
    [
      etat.lieuType,
      texte(etat.lieuIntitule),
      texte(etat.lieuAdresse),
      texte(etat.lieuCodePostal),
      texte(etat.lieuVille),
      texte(etat.lieuSalle),
      texte(etat.lieuVisioUrl),
    ],
    etat.formateurPrincipalId,
  ]);
  return createHash("sha256").update(canonique).digest("hex").slice(0, 16);
}
