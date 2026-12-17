/**
 * POST /api/demande-client : le CLIENT agit sur sa demande depuis la page signée (lot L5, plan § 8).
 *
 * - Le GET de la page n'écrit jamais ; seul ce POST (geste d'une personne) écrit.
 * - Le jeton est REVÉRIFIÉ ici (signature, échéance, action) ; limite de débit par IP hachée ; écriture
 *   conditionnelle (« déjà » au second POST) ; puis 303 vers la page avec `?statut=ok|deja|expire`.
 * - Interrupteur `equipe.garde_temoin_client` éteint : aucune écriture, page « indisponible ».
 * - Aucune donnée personnelle dans la réponse, l'adresse de retour ni les journaux.
 */
import type { NextRequest } from "next/server";

import { ipDepuisEntetes } from "@/lib/client-ip";
import { estIdentifiantDemande, lireLienClient } from "@/lib/equipe/lien-demande-client";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import {
  enregistrerCreneauClient,
  enregistrerRienRecu,
  type ResultatClient,
} from "@/server/equipe/demandes/client-garde";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMITE = {
  limit: 20,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;

type Statut = "ok" | "deja" | "expire" | "invalide" | "limite" | "indisponible";

function retour(id: string, jeton: string, statut: Statut): Response {
  const bon = estIdentifiantDemande(id) && jeton.length <= 200 && /^[A-Za-z0-9_.-]+$/.test(jeton);
  const chemin = bon
    ? `/fr/demande/${id}/${jeton}?statut=${statut}`
    : `/fr/demande/lien?statut=${statut}`;
  return new Response(null, {
    status: 303,
    headers: {
      Location: chemin,
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    },
  });
}

const texte = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

export async function POST(req: NextRequest): Promise<Response> {
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return retour("", "", "invalide");
  }
  const id = texte(fd, "id", 64);
  const jeton = texte(fd, "jeton", 200);
  const valeur = texte(fd, "valeur", 40);

  let ip: string | null = null;
  try {
    ip = hashIp(ipDepuisEntetes(req.headers));
  } catch {
    ip = null; // sel absent : jamais d'IP en clair
  }
  if (!(await checkRateLimit(`demande-client:${ip ?? "sans-ip"}`, LIMITE)).allowed) {
    return retour(id, jeton, "limite");
  }

  const lecture = lireLienClient(id, jeton);
  if (!lecture.ok) return retour(id, jeton, lecture.motif === "expire" ? "expire" : "invalide");

  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeTemoinClient))) {
    return retour(id, jeton, "indisponible");
  }

  const maintenant = new Date();
  let r: ResultatClient;
  try {
    // « Aucun message reçu ? Vous le dites depuis la même page » : la page du créneau porte aussi
    // « Je n'ai pas été appelé(e) ». Même demande, même personne : le jeton du créneau le permet.
    r =
      lecture.action === "rien_recu" || valeur === "rien_recu"
        ? await enregistrerRienRecu(id, maintenant)
        : await enregistrerCreneauClient(id, valeur, maintenant);
  } catch {
    console.error("[demande-client] écriture en échec");
    return retour(id, jeton, "indisponible");
  }
  if (r === "ok") return retour(id, jeton, "ok");
  if (r === "deja") return retour(id, jeton, "deja");
  return retour(id, jeton, r === "indisponible" ? "indisponible" : "invalide");
}

/** Tout autre verbe : rien n'est écrit, la page est l'unique entrée. */
export async function GET(): Promise<Response> {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
