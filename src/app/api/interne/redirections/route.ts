/**
 * `GET /api/interne/redirections` : redirections 301 validées à l'écran (K10), une par ligne
 * (`source<TAB>cible`), lues par le proxy (`src/lib/seo/redirections-edge.ts`).
 *
 * PUBLIQUE en lecture : une redirection active se voit déjà en ouvrant l'adresse. Éteint ou au build :
 * vide, sans accès à la base. Base en panne : 503 vide, le proxy ne redirige alors plus rien.
 */
import { prisma } from "@/lib/prisma";
import { redirectionsSeoActives } from "@/lib/seo/redirections-regles";
import { listerRedirectionsServies } from "@/server/seo-redirections/liste";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reponse = (statut: number, corps: string, cache: string): Response =>
  new Response(corps, {
    status: statut,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": cache,
      "x-robots-tag": "noindex, nofollow",
    },
  });

export async function GET(): Promise<Response> {
  if (!redirectionsSeoActives() || process.env.DATABASE_URL?.includes("stub.invalid"))
    return reponse(200, "", "no-store");
  try {
    const lignes = await listerRedirectionsServies(prisma);
    return reponse(
      200,
      lignes.map((l) => `${l.source}\t${l.cible}\n`).join(""),
      // Court : une annulation doit être vue vite ; borne aussi les lectures de la base.
      "public, max-age=0, s-maxage=30",
    );
  } catch {
    return reponse(503, "", "no-store");
  }
}
