/**
 * Espace client : ouvrir ou télécharger une pièce (ADR 0086, lots L7 et L9). Toute la décision est dans
 * `servirPiece`. Hors périmètre, hors rôle, annulée, mal formée ou absente : le même 404, octet pour octet,
 * aux couleurs de l'espace.
 *
 * Base en panne : l'écran d'échec, pour qui présente un cookie de session bien formé. Aux autres, le 404
 * d'un espace éteint : la panne ne révèle pas que l'espace existe.
 *
 * Un document de projet se télécharge toujours, même si l'adresse demande de l'afficher : le fichier vient
 * d'un tiers, il ne s'ouvre jamais dans le site.
 *
 * Aucune réponse ne se met en cache, redirection et 404 compris (`ENTETES_ESPACE_CLIENT`).
 */
import { NextResponse, type NextRequest } from "next/server";

import { entetesTelechargement } from "@/features/dossier-client/documents/telecharger";
import { dispositionDemandee } from "@/lib/content-disposition";
import { refuserSiFerme, versPage } from "@/server/espace-client/acces/http";
import { aFormeDeJeton } from "@/server/espace-client/acces/regles";
import { lireSession, type MembreConnecte } from "@/server/espace-client/acces/session";
import { lireInterrupteur } from "@/server/espace-client/interrupteur";
import { CHEMIN_DOCUMENTS_ECHEC } from "@/server/espace-client/lecture/types";
import { HTML_PIECE_INTROUVABLE } from "@/server/espace-client/pieces/introuvable";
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
  const jeton = requete.cookies.get(COOKIE_SESSION)?.value;
  const connu = aFormeDeJeton(jeton);
  const ferme = await refuserSiFerme(locale, connu ? versPage(CHEMIN_DOCUMENTS_ECHEC) : null);
  if (ferme) return ferme;

  let membre: MembreConnecte | null;
  try {
    membre = await lireSession(jeton);
  } catch (e) {
    // Base en panne : l'écran d'échec de l'espace. Le nom de l'erreur seulement, jamais son message.
    console.error(`[espace-client] session illisible : ${e instanceof Error ? e.name : "erreur"}`);
    return versPage(CHEMIN_DOCUMENTS_ECHEC);
  }
  if (membre === null) {
    // `lireSession` relit l'interrupteur, et ne dit pas s'il l'a trouvé fermé ou illisible.
    const panne = connu && (await lireInterrupteur()) === "illisible";
    return versPage(panne ? CHEMIN_DOCUMENTS_ECHEC : CHEMIN_DEMANDER);
  }

  const r = await servirPiece(membre, {
    genre,
    id,
    disposition: dispositionDemandee(requete.url),
  });
  if (r.etat === "introuvable") {
    return new NextResponse(HTML_PIECE_INTROUVABLE, {
      status: 404,
      headers: { ...ENTETES_ESPACE_CLIENT, "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (r.etat === "echec") return versPage(CHEMIN_DOCUMENTS_ECHEC);
  if (r.etat === "octets") {
    return new NextResponse(new Uint8Array(r.octets), {
      headers: { ...entetesTelechargement(r.nom, r.octets.length), ...ENTETES_ESPACE_CLIENT },
    });
  }
  return NextResponse.redirect(r.url, { status: 302, headers: ENTETES_ESPACE_CLIENT });
}
