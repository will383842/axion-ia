/**
 * Espace client : ouvrir ou télécharger une pièce (ADR 0086, lot L7). Toute la décision est dans
 * `servirPiece`. Hors périmètre, hors rôle, annulée, mal formée ou absente : le même 404, octet pour octet.
 *
 * Aucune réponse ne se met en cache, redirection et 404 compris (`ENTETES_ESPACE_CLIENT`).
 */
import { NextResponse, type NextRequest } from "next/server";

import { dispositionDemandee } from "@/lib/content-disposition";
import { refuserSiFerme, versPage } from "@/server/espace-client/acces/http";
import { lireSession, type MembreConnecte } from "@/server/espace-client/acces/session";
import { CHEMIN_DOCUMENTS_ECHEC } from "@/server/espace-client/lecture/types";
import { servirPiece } from "@/server/espace-client/pieces/servir";
import {
  CHEMIN_DEMANDER,
  COOKIE_SESSION,
  ENTETES_ESPACE_CLIENT,
} from "@/server/espace-client/routes";

export async function GET(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string; genre: string; id: string }> },
): Promise<NextResponse> {
  const { locale, genre, id } = await params;
  const ferme = await refuserSiFerme(locale);
  if (ferme) return ferme;

  let membre: MembreConnecte | null;
  try {
    membre = await lireSession(requete.cookies.get(COOKIE_SESSION)?.value);
  } catch (e) {
    // Base en panne : l'écran d'échec de l'espace. Le nom de l'erreur seulement, jamais son message.
    console.error(`[espace-client] session illisible : ${e instanceof Error ? e.name : "erreur"}`);
    return versPage(CHEMIN_DOCUMENTS_ECHEC);
  }
  if (membre === null) return versPage(CHEMIN_DEMANDER);

  const r = await servirPiece(membre, {
    genre,
    id,
    disposition: dispositionDemandee(requete.url),
  });
  if (r.etat === "introuvable") {
    return new NextResponse("not found", {
      status: 404,
      headers: { ...ENTETES_ESPACE_CLIENT, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (r.etat === "echec") return versPage(CHEMIN_DOCUMENTS_ECHEC);
  return NextResponse.redirect(r.url, { status: 302, headers: ENTETES_ESPACE_CLIENT });
}
