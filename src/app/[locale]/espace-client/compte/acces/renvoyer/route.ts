/** Espace client : le Responsable renvoie une invitation en attente (ADR 0086, lot L10). POST. */
import type { NextRequest, NextResponse } from "next/server";

import {
  lireFormulaire,
  limiterParIp,
  refuserSiFerme,
  versPage,
  vientDuSite,
} from "@/server/espace-client/acces/http";
import { renvoyerInvitation } from "@/server/espace-client/acces/responsable";
import { CHEMIN_COMPTE } from "@/server/espace-client/lecture/types";
import { COOKIE_SESSION } from "@/server/espace-client/routes";

import { suiteDuGeste, versCompte, versInvitationEnvoyee } from "../_retour";

export async function POST(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
): Promise<NextResponse> {
  const ferme = await refuserSiFerme((await params).locale);
  if (ferme) return ferme;
  if (!vientDuSite(requete.headers)) return versPage(CHEMIN_COMPTE);
  if (!(await limiterParIp("gestion", requete.headers)).allowed) return versCompte("trop_d_essais");

  const jeton = requete.cookies.get(COOKIE_SESSION)?.value;
  const membreId = (await lireFormulaire(requete))?.get("membreId");
  return suiteDuGeste(
    jeton,
    () => renvoyerInvitation(jeton, { membreId }),
    (fait) => versInvitationEnvoyee(fait.membreId, fait.autreDomaine),
  );
}
