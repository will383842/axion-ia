// Vignette de la photo DU DOSSIER du lien, pour le cadre de l'espace (barre latérale, en-tête, « Moi ») et l'écran
// « Ma photo ». Id + jeton contrôlés AVANT toute lecture ; la photo lue est celle de la fiche de CE dossier, jamais
// un identifiant reçu du client. Jamais en cache partagé ; 404 neutre sinon (lien faux, pas de photo, retrait).

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SANS_CACHE = { "Cache-Control": "private, no-store" } as const;
const NON_TROUVE = () => new Response("Not found", { status: 404, headers: SANS_CACHE });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; jeton: string }> },
): Promise<Response> {
  const { id, jeton } = await params;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return NON_TROUVE();
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return NON_TROUVE();
  if (!espaceV10Pour(dossier.id)) return NON_TROUVE();
  try {
    const fiche = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossier.id },
      select: {
        photoUrl256: true,
        photoKind: true,
        photoEtat: true,
        photoEffaceeAt: true,
        erasureRequestedAt: true,
      },
    });
    if (!fiche || fiche.photoEffaceeAt || fiche.erasureRequestedAt) return NON_TROUVE();
    // Photo masquée par la console (`photoEtat` « aucune ») ou pas encore validée : rien à montrer.
    if (fiche.photoKind !== "reelle" || fiche.photoEtat !== "validee") return NON_TROUVE();
    const jetonPhoto = jetonDeUrl(fiche.photoUrl256);
    if (!jetonPhoto) return NON_TROUVE();
    const octets = await readFile(join(racinePublique(), `${jetonPhoto}-256.webp`));
    return new Response(new Uint8Array(octets), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
        ...SANS_CACHE,
      },
    });
  } catch {
    return NON_TROUVE();
  }
}
