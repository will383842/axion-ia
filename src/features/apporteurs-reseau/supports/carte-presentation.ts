// La carte « Présenter un contact » (lot 5-F2) : textes et forme, sans rendu (importables par l'écran).
// Le QR et le PDF sont fabriqués par `rendu/carte-presentation.tsx`. Aucune somme, aucun nom.

export const TEXTES_CARTE_PRESENTATION = {
  titre: "Présenter un contact",
  recto: "Devenir apporteur d’affaires chez Axion-IA.com",
  verso: "Scannez ce code pour découvrir l’activité et candidater.",
  libre: "Sans engagement.",
} as const;

export interface CartePresentation {
  /** Le QR seul, PNG en `data:` (la CSP de l'espace autorise `img-src data:`). */
  readonly qr: string;
  /** La carte recto verso, PDF en `data:`. */
  readonly pdf: string;
  readonly nomQr: string;
  readonly nomPdf: string;
}
