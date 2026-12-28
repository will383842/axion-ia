/** Espace client : « La liste est à jour », la revue annuelle du Responsable (ADR 0086, lot L10). POST. */
import type { NextRequest, NextResponse } from "next/server";

import {
  lireFormulaire,
  limiterParIp,
  refuserSiFerme,
  versPage,
  vientDuSite,
} from "@/server/espace-client/acces/http";
import { confirmerListe } from "@/server/espace-client/acces/responsable";
import { CHEMIN_COMPTE } from "@/server/espace-client/lecture/types";
import { COOKIE_SESSION } from "@/server/espace-client/routes";

import { suiteDuGeste, versCompte } from "../_retour";

export async function POST(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
): Promise<NextResponse> {
  const ferme = await refuserSiFerme((await params).locale);
  if (ferme) return ferme;
  if (!vientDuSite(requete.headers)) return versPage(CHEMIN_COMPTE);
  if (!(await limiterParIp("gestion", requete.headers)).allowed) return versCompte("trop_d_essais");

  const jeton = requete.cookies.get(COOKIE_SESSION)?.value;
  const vue = (await lireFormulaire(requete))?.get("vue");
  return suiteDuGeste(
    jeton,
    () => confirmerListe(jeton, { vue }),
    () => versCompte("liste_confirmee"),
  );
}
