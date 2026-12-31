/**
 * Lecture du programme annexé à une convention, gardée par le jeton de signature de CETTE
 * convention. Mêmes refus que le PDF de la pièce à signer (`lirePieceParJeton`), et même 404 muet.
 * La route ne prend aucun identifiant : seul le programme de la session de la convention du jeton
 * peut sortir. Elle ne produit aucune pièce.
 */

import { NextResponse, type NextRequest } from "next/server";

import { signedDocumentPdfUrl } from "@/lib/r2-storage";
import { refuserSiLocaleInconnue } from "@/server/auth/garde-route-console";
import { programmeDeLaConvention } from "@/server/qualiopi/documents/signature/annexe-programme";
import { lirePieceParJeton } from "@/server/qualiopi/documents/signature/lecture-par-jeton";

export const dynamic = "force-dynamic";

/** Court : l'URL est consommée par la redirection qui suit immédiatement. */
const TTL_LECTURE_S = 5 * 60;

const EN_TETES = {
  "Cache-Control": "private, no-store",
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
  const programme = await programmeDeLaConvention(piece);
  if (programme === null) return introuvable();

  let url: string | null = null;
  try {
    url = await signedDocumentPdfUrl(programme, TTL_LECTURE_S);
  } catch {
    url = null;
  }
  if (url === null) return introuvable();

  const reponse = NextResponse.redirect(url, 302);
  for (const [nom, valeur] of Object.entries(EN_TETES)) reponse.headers.set(nom, valeur);
  return reponse;
}
