/**
 * Espace ressources — vérification du lien magique (2026-06-13).
 *
 * GET /fr/espace-ressources/connexion/<token> : NE CONSOMME RIEN (les messageries ouvrent
 * les liens pour les contrôler). Page avec un bouton si le lien est utilisable, sinon
 * retour à la connexion avec erreur.
 *
 * POST (le bouton) : consomme le lien → cookie → redirection 303.
 */

import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  consumeRessourcesMagicLink,
  ressourcesMagicLinkUtilisable,
} from "@/server/ressources/magic-link";
import {
  ENTETES_PAGE_CONNEXION,
  pageConfirmerConnexion,
  TEXTES_PAGE_CONNEXION_RESSOURCES,
} from "@/server/formateur/page-confirmer-connexion";
import { signFormateurSession } from "@/lib/formateur-session";
import { empreinteSessionFormateur } from "@/server/qualiopi/formateurs-independants/version-session";
import { setRessourcesCookie } from "@/server/ressources/cookie";
import { RESSOURCES_BASE_PATH, RESSOURCES_CONNEXION_PATH } from "@/server/ressources/routes";
import { publicUrl } from "@/lib/public-url";
import { refuserSiLocaleInconnue } from "@/server/auth/garde-route-console";

export const dynamic = "force-dynamic";

/** 303 : après un POST, le navigateur suit la redirection en GET. */
const VOIR_AILLEURS = 303;

// 🔴 Même défaut que l'espace formateur : `request.url` porte l'adresse interne du
// conteneur derrière le proxy. Voir `@/lib/public-url`.
const urlEchec = () => publicUrl(`${RESSOURCES_CONNEXION_PATH}?erreur=lien_invalide`);

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string; locale: string }> },
): Promise<Response> {
  const { token, locale } = await params;
  const locInconnue = refuserSiLocaleInconnue(locale);
  if (locInconnue) return locInconnue;
  if (!(await ressourcesMagicLinkUtilisable(token))) return NextResponse.redirect(urlEchec());
  return new NextResponse(pageConfirmerConnexion(TEXTES_PAGE_CONNEXION_RESSOURCES), {
    status: 200,
    headers: ENTETES_PAGE_CONNEXION,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string; locale: string }> },
): Promise<Response> {
  const { token, locale } = await params;
  const locInconnue = refuserSiLocaleInconnue(locale);
  if (locInconnue) return locInconnue;
  const failureUrl = urlEchec();

  // Le bouton est sur la page elle-même : un envoi venu d'un AUTRE site ne consomme rien.
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.redirect(failureUrl, VOIR_AILLEURS);
  }

  const recipientId = await consumeRessourcesMagicLink(token);
  if (!recipientId) return NextResponse.redirect(failureUrl, VOIR_AILLEURS);

  const recipient = await prisma.documentRecipient.findUnique({
    where: { id: recipientId },
    select: { id: true, actif: true, email: true },
  });
  if (!recipient || !recipient.actif) return NextResponse.redirect(failureUrl, VOIR_AILLEURS);

  // La session porte l'empreinte de l'adresse : un changement d'adresse la fait tomber.
  const sessionToken = await signFormateurSession(
    recipient.id,
    "ressources",
    undefined,
    undefined,
    (typeof recipient.email === "string" ? empreinteSessionFormateur(recipient.email) : null) ??
      undefined,
  );
  await setRessourcesCookie(sessionToken);
  await prisma.documentRecipient.update({
    where: { id: recipient.id },
    data: { lastRessourcesLoginAt: new Date() },
  });

  return NextResponse.redirect(publicUrl(RESSOURCES_BASE_PATH), VOIR_AILLEURS);
}
