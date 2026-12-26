// Export des demandes de contact du collaborateur (art. 15) : même lien que l'espace, JSON téléchargé.
// Interrupteur éteint, lien faux, dossier non signé ou mode restreint ⇒ 404 neutre.
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { NextResponse } from "next/server";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import {
  accesDemandesContactAllume,
  lireAccesDemandesContact,
} from "@/server/equipe/demandes/acces-collaborateur";

export const dynamic = "force-dynamic";

const ENTETES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const introuvable = () => new NextResponse("Introuvable", { status: 404, headers: ENTETES });

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string; jeton: string }> },
): Promise<NextResponse> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  // Plafond large : un usage normal ne l'atteint pas. Une panne du compteur laisse passer.
  const debit = await checkRateLimit(`apporteur-dossier:demandes-contact:${ip ?? "sans-ip"}`, {
    limit: 60,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) {
    return new NextResponse("Trop de demandes. Réessayez dans quelques minutes.", {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES },
    });
  }
  const { id, jeton } = await ctx.params;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  if (!(await accesDemandesContactAllume())) return introuvable();
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return introuvable();
  try {
    const donnees = await lireAccesDemandesContact(dossier.id, new Date(), null);
    return new NextResponse(JSON.stringify(donnees, null, 2), {
      status: 200,
      headers: {
        ...ENTETES,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="mes-demandes-de-contact.json"',
      },
    });
  } catch {
    return new NextResponse("L'export n'a pas pu être préparé. Réessayez dans quelques minutes.", {
      status: 500,
      headers: ENTETES,
    });
  }
}
