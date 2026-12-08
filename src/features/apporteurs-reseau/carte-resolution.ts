import "server-only";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { SITE_URL } from "@/lib/site-url";
import { normaliserCode } from "./carte-code";
import { retraitDe } from "./retrait";

/**
 * Résolution du QR d'une carte de visite : `/c/<code>` → la page publique de l'apporteur si elle est EN LIGNE,
 * sinon l'accueil. Tous les cas renvoient la même réponse (302), seule l'adresse change : aucune différence
 * observable entre « code inconnu », « page éteinte » et « trop de requêtes ». Aucune écriture, aucun journal,
 * aucun compteur : on ne trace pas qui scanne quoi.
 *
 * La cible ne dépend PAS de l'interrupteur `equipe.ma_page_v2` : une carte imprimée doit toujours mener quelque part.
 */

const ACCUEIL = "/fr";
const SLUG_CONFORME = /^[a-z0-9-]{1,120}$/;

export interface EtatScan {
  apporteur: { statut: string; effaceLe: Date | null; resilieAt: Date | null } | null;
  retrait: Date | null;
  slug: string | null;
  fiche: { type: string; slug: string | null; category: string | null } | null;
}

/** PURE : le chemin cible (relatif au site) d'après l'état lu. */
export function cibleDuScan(etat: EtatScan): string {
  const a = etat.apporteur;
  if (!a || a.statut !== "signe" || a.effaceLe || a.resilieAt) return ACCUEIL;
  if (etat.retrait) return ACCUEIL;
  const slug = etat.slug;
  if (!slug || !SLUG_CONFORME.test(slug)) return ACCUEIL;
  const f = etat.fiche;
  if (!f || f.type !== "membre" || f.category !== "apporteur" || f.slug !== slug) return ACCUEIL;
  return `/fr/equipe/${slug}`;
}

function absolue(chemin: string): string {
  return `${SITE_URL.replace(/\/+$/, "")}${chemin}`;
}

/** L'adresse ABSOLUE vers laquelle rediriger ; ne lève jamais. */
export async function resoudreScanCarte(
  segments: readonly string[],
  entetes: Pick<Headers, "get">,
): Promise<string> {
  try {
    const ip = hashIp(ipDepuisEntetes(entetes));
    const limite = await checkRateLimit(`carte:scan:${ip ?? "inconnue"}`, {
      limit: 30,
      windowSec: 60,
      surPanne: "laisser-passer",
    });
    if (!limite.allowed) return absolue(ACCUEIL);

    if (segments.length !== 1) return absolue(ACCUEIL);
    const code = normaliserCode(segments[0] ?? "");
    if (!code) return absolue(ACCUEIL);

    const carte = await prisma.apporteurCarteCode.findUnique({
      where: { code },
      select: { apporteurId: true },
    });
    if (!carte) return absolue(ACCUEIL);
    const id = carte.apporteurId;

    const apporteur = await prisma.apporteurReseau.findUnique({
      where: { id },
      select: { statut: true, effaceLe: true, resilieAt: true },
    });
    const retrait = await retraitDe(id);
    const membre = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: id },
      select: { slug: true },
    });
    const slug = membre?.slug ?? null;
    let fiche: EtatScan["fiche"] = null;
    if (slug && SLUG_CONFORME.test(slug)) {
      const r = await resoudreFicheEquipe(slug);
      fiche =
        r && r.type === "membre"
          ? { type: "membre", slug: r.membre.slug, category: r.membre.category }
          : { type: r?.type ?? "aucune", slug: null, category: null };
    }
    return absolue(cibleDuScan({ apporteur, retrait, slug, fiche }));
  } catch {
    return absolue(ACCUEIL);
  }
}
