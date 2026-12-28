/**
 * Espace client : « recevoir un nouveau lien » (ADR 0086, lot L4). POST.
 *
 * Adresse connue ou inconnue : MÊME réponse, MÊME délai. Ici, on ne lit que des compteurs ; la recherche
 * de l'adresse, la création du lien et l'envoi se font après la réponse (`after`). Un compteur en panne
 * refuse, pour tout le monde pareil.
 */
import { after, type NextRequest, type NextResponse } from "next/server";
import { z } from "zod";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { traiterDemandeDeLien } from "@/server/espace-client/acces/demander";
import {
  limiterParAdresse,
  limiterParIp,
  refuserSiFerme,
  versPage,
  vientDuSite,
} from "@/server/espace-client/acces/http";
import { CHEMIN_DEMANDER } from "@/server/espace-client/routes";

const ADRESSE = z.string().trim().email().max(254);
const CORPS_MAX_OCTETS = 4096;

async function lireAdresse(requete: NextRequest): Promise<string | null> {
  const taille = Number(requete.headers.get("content-length") ?? Number.NaN);
  if (!(taille <= CORPS_MAX_OCTETS)) return null;
  try {
    const lu = ADRESSE.safeParse((await requete.formData()).get("email"));
    return lu.success ? lu.data : null;
  } catch {
    return null;
  }
}

export async function POST(
  requete: NextRequest,
  { params }: { params: Promise<{ locale: string }> },
): Promise<NextResponse> {
  const ferme = await refuserSiFerme((await params).locale);
  if (ferme) return ferme;
  const vers = (etat: string) => versPage(`${CHEMIN_DEMANDER}?etat=${etat}`);

  if (!vientDuSite(requete.headers)) return vers("patientez");
  if (!(await limiterParIp("demande", requete.headers)).allowed) return vers("patientez");
  const adresse = await lireAdresse(requete);
  const empreinte = hashEmailForLookup(adresse);
  if (adresse === null || empreinte === null) return vers("adresse");

  const limite = await limiterParAdresse(empreinte);
  if (limite.panne) return vers("patientez");
  // Trop de demandes pour cette adresse : même réponse, sans travail. Le dire apprendrait à un tiers
  // que quelqu'un d'autre vient de la saisir.
  if (limite.allowed) after(() => traiterDemandeDeLien(adresse));
  return vers("envoye");
}
