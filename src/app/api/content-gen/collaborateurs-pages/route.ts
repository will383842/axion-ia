/**
 * `GET /api/content-gen/collaborateurs-pages` — le Studio lit la liste des pages de
 * collaborateurs en ligne (accord de publication v2 donné) pour fabriquer leurs posts.
 *
 * Même signature HMAC que `articles-epingles` (`controlerEntree`, secret
 * `GUIDES_RESEAU_HMAC_SECRET`, aucune nouvelle variable). La signature est contrôlée
 * AVANT toute lecture ; l'interrupteur `equipe.liste_pour_studio` (éteint par défaut)
 * est lu juste après (le `drapeau` de `controlerEntree` est synchrone).
 *
 * Une lecture en échec rend 503, JAMAIS une liste vide : le Studio retire ce qui manque.
 * La chaîne de requête n'est jamais lue. Aucune coordonnée, aucun nom de famille.
 */
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees/consentements";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  COLONNES_LISTE_STUDIO,
  LIMITE_LISTE_STUDIO,
  construireListeStudio,
} from "@/server/content-gen/pages-collaborateurs/liste-studio";
import { secretsOppositionsReseau } from "@/server/guides-reseau/config";
import { controlerEntree } from "@/server/videos/entree";
import { refus, reponseJson } from "@/server/videos/reponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const entree = await controlerEntree(req, {
    methode: "GET",
    chemin: "/api/content-gen/collaborateurs-pages",
    drapeau: () => true,
    secrets: () => secretsOppositionsReseau(),
    prefixeDebit: "internal:collaborateurs-pages",
  });
  if (!entree.ok) return entree.reponse;

  if (!(await interrupteurEquipeActif(CLES_EQUIPE.listePourStudio))) {
    return refus(503, "reception_eteinte");
  }

  try {
    const membres = await prisma.teamMember.findMany({
      where: {
        status: "publie",
        publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
        erasureRequestedAt: null,
        apporteurReseauId: { not: null },
      },
      select: COLONNES_LISTE_STUDIO,
      orderBy: { publishedAt: "asc" },
      take: LIMITE_LISTE_STUDIO,
    });
    const ids = membres.flatMap((m) => (m.apporteurReseauId ? [m.apporteurReseauId] : []));
    const [resilies, retires] = await Promise.all([
      prisma.apporteurResiliation.findMany({
        where: { apporteurId: { in: ids } },
        select: { apporteurId: true },
      }),
      prisma.apporteurReseauRetrait.findMany({
        where: { apporteurId: { in: ids }, remisLe: null },
        select: { apporteurId: true },
      }),
    ]);
    const exclus = new Set([...resilies, ...retires].map((l) => l.apporteurId));
    const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
    return reponseJson(200, {
      schemaVersion: 1,
      luLe: new Date().toISOString(),
      enLigne: construireListeStudio(membres, exclus, SITE_URL, logoPhoto),
    });
  } catch {
    // Rien d'autre que l'événement fixe : jamais le message d'erreur ni un secret.
    console.error(JSON.stringify({ event: "collaborateurs_pages", erreur: "lecture_impossible" }));
    return refus(503, "lecture_impossible");
  }
}
