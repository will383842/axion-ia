/**
 * Rendu HTML de la page publique d'une fiche, côté serveur (lot G3) : lit la page telle que le site la sert
 * (`/fr/equipe/<slug>`, origine `SITE_URL`) pour que `controlerRendu` examine le vrai HTML. Repli propre : si la
 * page ne se rend pas (fiche non servie, erreur réseau, délai), on renvoie `null` ET on alerte (journal +
 * incident) : ce n'est jamais un blocage silencieux, et jamais un blocage de l'examen.
 */
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";

const DELAI_MS = 8000;

async function alerterRenduImpossible(memberId: string, motif: string): Promise<void> {
  console.error(`[pages-collaborateurs] rendu de la page impossible (${memberId}) : ${motif}`);
  try {
    const { alertIncident } = await import("@/lib/telegram");
    await alertIncident("Contrôle du rendu des pages collaborateurs : page non rendue", {
      error: `${memberId} : ${motif}`,
    });
  } catch {
    // L'alerte ne fait jamais échouer l'examen.
  }
}

export async function rendrePagePublique(
  memberId: string,
  fetcher: typeof fetch = fetch,
): Promise<{ html: string; url: string } | null> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { id: memberId },
      select: { slug: true },
    });
    if (!m?.slug) {
      await alerterRenduImpossible(memberId, "fiche ou adresse introuvable");
      return null;
    }
    const url = `${SITE_URL.replace(/\/+$/, "")}/fr/equipe/${m.slug}`;
    const r = await fetcher(url, {
      headers: { accept: "text/html" },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!r.ok) {
      await alerterRenduImpossible(memberId, `réponse ${r.status}`);
      return null;
    }
    return { html: await r.text(), url };
  } catch (e) {
    await alerterRenduImpossible(memberId, e instanceof Error ? e.message : "erreur inconnue");
    return null;
  }
}
