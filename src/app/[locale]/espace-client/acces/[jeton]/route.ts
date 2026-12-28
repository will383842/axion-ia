/**
 * Espace client : le lien reçu par e-mail (ADR 0086, lot L4). GET `/fr/espace-client/acces/<jeton>`.
 *
 * Ne consomme JAMAIS le lien : les messageries l'ouvrent avant la personne. Il pose le cookie de
 * pré-entrée (dix minutes) et renvoie vers une adresse sans jeton. Aucun HTML n'est rendu ici : le jeton
 * n'atteint ni la mesure d'audience, ni Sentry, ni un Referer.
 */
import type { NextRequest, NextResponse } from "next/server";

import {
  limiterParIp,
  poserPreEntree,
  refuserSiFerme,
  versPage,
} from "@/server/espace-client/acces/http";
import { verifierLien } from "@/server/espace-client/acces/liens";
import { CHEMIN_ACCES_INVALIDE, CHEMIN_ENTRER } from "@/server/espace-client/routes";

export const dynamic = "force-dynamic";

export async function GET(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string; jeton: string }> },
): Promise<NextResponse> {
  const { locale, jeton } = await params;
  const ferme = await refuserSiFerme(locale);
  if (ferme) return ferme;

  if (!(await limiterParIp("lien", requete.headers)).allowed) {
    return versPage(`${CHEMIN_ACCES_INVALIDE}?etat=patientez`);
  }
  if ((await verifierLien(jeton)) === null) return versPage(CHEMIN_ACCES_INVALIDE);

  const reponse = versPage(CHEMIN_ENTRER);
  poserPreEntree(reponse, jeton);
  return reponse;
}
