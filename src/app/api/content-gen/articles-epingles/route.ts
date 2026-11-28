/**
 * `GET /api/content-gen/articles-epingles` — le Studio lit la liste des articles du
 * blog publiés et indexables pour fabriquer ses épingles d'articles.
 *
 * Même signature HMAC que les autres adresses `/api/interne/*`
 * (`controlerEntree`) : horodatage dans la fenêtre de 300 s, signature comparée
 * à temps constant. Le nonce est contrôlé EN FORME seulement : un GET ne lit ni
 * n'écrit en base, donc rejouer une lecture est inoffensif.
 *
 * Secret : `GUIDES_RESEAU_HMAC_SECRET` (côté Studio, la clé déjà utilisée pour
 * lire le site), SANS repli sur le secret des vidéos — aucune nouvelle variable.
 *
 * La chaîne de requête n'est JAMAIS lue : elle ne fait pas partie de la chaîne
 * signée, donc un paramètre ajouté à l'adresse ne peut pas changer la réponse.
 */
import type { NextRequest } from "next/server";
import { listPublishedArticles, type ArticleSummary } from "@/lib/knowledge/readers";
import { SITE_URL } from "@/lib/site-url";
import { articlesPourEpingles } from "@/server/content-gen/epingles/articles-du-site";
import { secretsOppositionsReseau } from "@/server/guides-reseau/config";
import { controlerEntree } from "@/server/videos/entree";
import { refus, reponseJson } from "@/server/videos/reponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function lireArticles(): Promise<readonly ArticleSummary[] | null> {
  try {
    return await listPublishedArticles("fr");
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest): Promise<Response> {
  const entree = await controlerEntree(req, {
    methode: "GET",
    chemin: "/api/content-gen/articles-epingles",
    drapeau: () => true,
    secrets: () => secretsOppositionsReseau(),
    prefixeDebit: "internal:articles-epingles",
  });
  if (!entree.ok) return entree.reponse;

  const liste = await lireArticles();
  if (liste === null) {
    // Rien d'autre que l'événement fixe : jamais le message d'erreur, les
    // en-têtes, la signature, le nonce ni le secret.
    console.error(JSON.stringify({ event: "articles_epingles", erreur: "lecture_impossible" }));
    return refus(503, "lecture_impossible");
  }

  return reponseJson(200, {
    schemaVersion: 1,
    luLe: new Date().toISOString(),
    articles: articlesPourEpingles(liste, SITE_URL),
  });
}
