/** Espace client : le Responsable retire un accès, ou quitte l'espace (ADR 0086, lot L10). POST. */
import type { NextRequest, NextResponse } from "next/server";

import {
  lireFormulaire,
  limiterRetrait,
  oterSession,
  refuserSiFerme,
  versPage,
  vientDuSite,
} from "@/server/espace-client/acces/http";
import { retirerCollegue } from "@/server/espace-client/acces/responsable";
import { CHEMIN_COMPTE } from "@/server/espace-client/lecture/types";
import { CHEMIN_DEMANDER, COOKIE_SESSION } from "@/server/espace-client/routes";

import { ACCES_RETIRE, suiteDuGeste, versCompte } from "../_retour";

export async function POST(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
): Promise<NextResponse> {
  const ferme = await refuserSiFerme((await params).locale);
  if (ferme) return ferme;
  if (!vientDuSite(requete.headers)) return versPage(CHEMIN_COMPTE);
  const jeton = requete.cookies.get(COOKIE_SESSION)?.value;
  if (!(await limiterRetrait(jeton)).allowed) return versCompte("trop_d_essais");

  const membreId = (await lireFormulaire(requete))?.get("membreId");
  return suiteDuGeste(
    jeton,
    () => retirerCollegue(jeton, { membreId }),
    ({ soiMeme }) => {
      if (!soiMeme) return versCompte(ACCES_RETIRE);
      const sortie = versPage(`${CHEMIN_DEMANDER}?etat=quitte`);
      oterSession(sortie);
      return sortie;
    },
  );
}
