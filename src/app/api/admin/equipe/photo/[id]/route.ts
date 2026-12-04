// Aperçu ADMIN de la photo d'un collaborateur (variante 256), quel que soit le statut de la fiche.
//
// Pourquoi une route à part : la route publique (`/api/equipe/photo/<jeton>/<taille>`) répond 404 tant que la
// fiche n'est pas publiée, c'est-à-dire au moment même où l'administrateur doit juger la photo (lot 39, PR 6).
// Celle-ci exige le rôle administrateur, ne sert que la variante 256 (jamais l'original privé) et n'est
// jamais mise en cache : une photo refusée ou retirée disparaît à la requête suivante.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { prisma } from "@/lib/prisma";
import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur } from "@/server/equipe-garde";
import { racinePublique } from "@/server/equipe/photo-collaborateur";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SANS_CACHE = { "Cache-Control": "no-store" } as const;
const refus = (status: number) =>
  new Response(status === 404 ? "Not found" : "Forbidden", { status, headers: SANS_CACHE });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  // Le rôle d'abord : aucune lecture de base pour un visiteur qui n'est pas administrateur.
  try {
    await exigerAdministrateur();
  } catch {
    return refus(403);
  }
  const { id } = await params;
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return refus(404);
  const m = await prisma.teamMember.findUnique({
    where: { id: idOk.data },
    select: { photoKind: true, photoUrl256: true },
  });
  const jeton = /^\/api\/equipe\/photo\/([a-f0-9]{32})\/256$/.exec(m?.photoUrl256 ?? "")?.[1];
  if (!m || m.photoKind !== "reelle" || !jeton) return refus(404);
  try {
    const octets = await readFile(join(racinePublique(), `${jeton}-256.webp`));
    return new Response(new Uint8Array(octets), {
      headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", ...SANS_CACHE },
    });
  } catch {
    return refus(404);
  }
}
