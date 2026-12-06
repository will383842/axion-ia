// L'affiche A4 d'un challenge EN PDF (une page), depuis la console : brouillon, publié ou archivé. Elle montre la
// dernière version ENREGISTRÉE. Aucune donnée d'apporteur n'est lue, aucun lien vers l'espace.
// Gardes : hors console → 404 ; sans session → 401 ; rôle sans consultation → 403.

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { rendreAffichePdf, reponsePdf } from "@/features/apporteurs-reseau/challenge-affiche-pdf";
import { lireChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { vueDeChallenge } from "@/features/apporteurs-reseau/challenge-vue-console";
import { dispositionDemandee } from "@/lib/content-disposition";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { refuserSiHorsConsole } from "@/server/auth/garde-route-console";
import { peutConsulter } from "@/server/auth/habilitations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refus(statut: number, texte: string): NextResponse {
  return new NextResponse(texte, {
    status: statut,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; adminPrefix: string; id: string }> },
): Promise<Response> {
  const horsConsole = await refuserSiHorsConsole(params);
  if (horsConsole) return horsConsole;
  const session = await auth();
  if (!session?.user?.id) return refus(401, "Session expirée : reconnectez-vous.");
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutConsulter(role)) return refus(403, "Accès refusé.");
  if (!challengesConsoleActifs()) return refus(404, "Affiche introuvable.");
  const { id } = await params;
  if (!UUID.test(id)) return refus(404, "Affiche introuvable.");
  const c = await lireChallenge(id.toLowerCase());
  if (!c) return refus(404, "Affiche introuvable.");
  const vue = vueDeChallenge(c);
  try {
    const octets = await rendreAffichePdf(modeleAffiche(vue));
    const disposition = dispositionDemandee(req.url);
    return reponsePdf(octets, vue.debutLe, disposition);
  } catch {
    return refus(404, "Affiche introuvable.");
  }
}
