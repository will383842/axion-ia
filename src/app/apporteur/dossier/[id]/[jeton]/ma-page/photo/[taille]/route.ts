// Photo de l'aperçu de « Ma page web » (B2c1) : la variante 256 ou 1024 de LA fiche liée au dossier, quel que soit son
// statut (la route publique répond 404 avant la mise en ligne). Le lien est contrôlé AVANT toute lecture de la
// fiche ; jamais de cache ; 404 neutre pour tout le reste.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { prisma } from "@/lib/prisma";
import { racinePublique } from "@/server/equipe/photo-collaborateur";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SANS_CACHE = { "Cache-Control": "no-store" } as const;
const NON_TROUVE = () => new Response("Not found", { status: 404, headers: SANS_CACHE });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; jeton: string; taille: string }> },
): Promise<Response> {
  const { id, jeton, taille } = await params;
  if (taille !== "256" && taille !== "1024") return NON_TROUVE();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return NON_TROUVE();
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    return NON_TROUVE();
  }
  const m = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossier.id },
    select: { photoKind: true, photoUrl256: true, photoUrl1024: true, erasureRequestedAt: true },
  });
  const url = taille === "256" ? m?.photoUrl256 : m?.photoUrl1024;
  const fichier = new RegExp(`^/api/equipe/photo/([a-f0-9]{32})/${taille}$`).exec(url ?? "")?.[1];
  if (!m || m.erasureRequestedAt || m.photoKind !== "reelle" || !fichier) return NON_TROUVE();
  try {
    const octets = await readFile(join(racinePublique(), `${fichier}-${taille}.webp`));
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
