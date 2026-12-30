/**
 * Interrupteur des PDF charte v2 (refonte 2027) — une clé par lot de pièces.
 *
 * `"ancienne"` = la pièce actuelle, seule émise. `"nouvelle"` = la version `templates/v2027/`.
 * Devis et facture (avoir compris) sont basculés depuis le 30/12/2026 (accord de Will du 29/12) : leur
 * rendu est désormais DANS `../devis.tsx` et `../facture.tsx`, leur clé dit seulement cet état. Les
 * autres familles restent à `"ancienne"` : leurs gabarits sont dans ce dossier, non émis. La bascule se fait famille par famille, sur oui écrit de
 * Williams (PB), et change aussi le fichier archivé et `GABARIT_VERSIONS` : ce n'est PAS qu'une ligne ici.
 *
 * Aucun import, aucune lecture d'environnement, de cookie ou de session : le fichier est sûr dans le
 * worker comme dans l'application. L'aperçu admin est passé par l'appelant (`apercu`), sur le modèle
 * de `pageNouvelle` (`src/lib/refonte/choix.ts`).
 *
 * P5 (documents apporteur) n'a pas de clé : zone confiée à la session apporteurs.
 */

export type ChoixPdf = "ancienne" | "nouvelle";

export const PDF_V2027 = {
  /** P1 — devis. */
  devis: "nouvelle",
  /** P2 — facture et autofacture. */
  facture: "nouvelle",
  /** P3a — conventions, contrat de formation, pièces de la charte. */
  conventions: "ancienne",
  /** P3b — contrats des intervenants, lettres de mission, mandat OPCO. */
  contrats: "ancienne",
  /** P4 — attestations, certificat, relevé de connexion, pièces remplies. */
  attestations: "ancienne",
  /** P6a — documents de formation (convocation, programme, livret, émargement…). */
  formation: "ancienne",
  /** P6b — évaluations, audit, kits financeurs. */
  evaluations: "ancienne",
  /** P6c — CGV et guides du réseau. */
  "cgv-guides": "ancienne",
} as const satisfies Record<string, ChoixPdf>;

export type FamillePdf2027 = keyof typeof PDF_V2027;

export const FAMILLES_PDF_2027 = Object.keys(PDF_V2027) as FamillePdf2027[];

/**
 * Vrai si la famille doit sortir en charte v2 : clé à « nouvelle » (pour tout le monde), ou aperçu
 * admin demandé par l'appelant (`apercu: true`, jamais déduit ici). Sans aperçu et clé à « ancienne » :
 * faux, donc rendu inchangé.
 */
export function pdfNouveau(famille: FamillePdf2027, contexte: { apercu?: boolean } = {}): boolean {
  if ((PDF_V2027[famille] as ChoixPdf) === "nouvelle") return true;
  return contexte.apercu === true;
}
