/**
 * Lecture du PDF d'une pièce à signer, gardée par le jeton de signature.
 *
 * L'URL de stockage est signée AU CLIC (courte durée) puis 302 : un lecteur qui reste plus de
 * 15 minutes sur la page ne tombe plus sur une erreur du stockage. Mêmes contrôles que la page,
 * portés par `lirePieceParJeton`.
 *
 * Tout refus rend le MÊME 404, au même corps vide : rien ne révèle ni l'existence d'une pièce,
 * ni le motif, ni une clé de stockage. Aucun identifiant n'est renvoyé.
 */

import { NextResponse, type NextRequest } from "next/server";

import { signedDocumentPdfUrl } from "@/lib/r2-storage";
import { refuserSiLocaleInconnue } from "@/server/auth/garde-route-console";
import { lirePieceParJeton } from "@/server/qualiopi/documents/signature/lecture-par-jeton";

export const dynamic = "force-dynamic";

/** Court : l'URL est consommée par la redirection qui suit immédiatement. */
const TTL_LECTURE_S = 5 * 60;

const EN_TETES = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
} as const;

const introuvable = (): NextResponse => new NextResponse(null, { status: 404, headers: EN_TETES });

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ locale: string; token: string }> },
): Promise<NextResponse> {
  const { locale, token } = await params;
  // Locale inconnue : 404 avant toute lecture du jeton (garde SEC-1b des routes publiques).
  if (refuserSiLocaleInconnue(locale) !== null) return introuvable();

  // Contrat du build SSG (ADR 0026).
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return introuvable();

  const piece = await lirePieceParJeton(token);
  if (piece === null) return introuvable();

  let url: string | null = null;
  try {
    url = await signedDocumentPdfUrl(piece, TTL_LECTURE_S);
  } catch {
    url = null;
  }
  if (url === null) return introuvable();

  const reponse = NextResponse.redirect(url, 302);
  for (const [nom, valeur] of Object.entries(EN_TETES)) reponse.headers.set(nom, valeur);
  return reponse;
}
