/**
 * Espace client : le bouton « Entrer » (ADR 0086, lot L4). POST `/fr/espace-client/acces/valider`.
 *
 * LE SEUL endroit qui pose le cookie de session. Gestionnaire de route, pas Server Action : sous
 * `no-referrer`, `Origin` vaut « null » et une Server Action serait refusée. Le jeton est lu dans le
 * cookie de pré-entrée, jamais dans le formulaire.
 */
import type { NextRequest, NextResponse } from "next/server";

import { entrerParLien } from "@/server/espace-client/acces/entrer";
import {
  limiterParIp,
  oterPreEntree,
  poserSession,
  refuserSiFerme,
  versPage,
  vientDuSite,
} from "@/server/espace-client/acces/http";
import {
  CHEMIN_ACCES_INVALIDE,
  CHEMIN_ESPACE_CLIENT,
  COOKIE_PRE_ENTREE,
  COOKIE_SESSION,
} from "@/server/espace-client/routes";

export async function POST(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
): Promise<NextResponse> {
  const ferme = await refuserSiFerme((await params).locale);
  if (ferme) return ferme;
  if (!vientDuSite(requete.headers)) return versPage(CHEMIN_ACCES_INVALIDE);
  if (!(await limiterParIp("entree", requete.headers)).allowed) {
    return versPage(`${CHEMIN_ACCES_INVALIDE}?etat=patientez`);
  }

  const session = await entrerParLien(
    requete.cookies.get(COOKIE_PRE_ENTREE)?.value,
    requete.cookies.get(COOKIE_SESSION)?.value,
  );
  const reponse = versPage(session === null ? CHEMIN_ACCES_INVALIDE : CHEMIN_ESPACE_CLIENT);
  oterPreEntree(reponse);
  if (session !== null) poserSession(reponse, session);
  return reponse;
}
