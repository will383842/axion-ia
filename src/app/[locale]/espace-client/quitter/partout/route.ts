/**
 * Espace client : quitter tous les appareils, POUR CETTE ENTREPRISE (ADR 0086, lot L7). Les sessions du
 * membre sont révoquées en base, puis le cookie ôté. Sans session, même réponse : un double clic aboutit.
 */
import type { NextRequest, NextResponse } from "next/server";

import {
  oterSession,
  refuserSiFerme,
  versPage,
  vientDuSite,
} from "@/server/espace-client/acces/http";
import { fermerSessionsDuMembre } from "@/server/espace-client/acces/session";
import {
  CHEMIN_DEMANDER,
  CHEMIN_ESPACE_CLIENT,
  COOKIE_SESSION,
} from "@/server/espace-client/routes";

export async function POST(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
): Promise<NextResponse> {
  const ferme = await refuserSiFerme((await params).locale);
  if (ferme) return ferme;
  if (!vientDuSite(requete.headers)) return versPage(CHEMIN_ESPACE_CLIENT);

  await fermerSessionsDuMembre(requete.cookies.get(COOKIE_SESSION)?.value);
  const reponse = versPage(`${CHEMIN_DEMANDER}?etat=quitte`);
  oterSession(reponse);
  return reponse;
}
