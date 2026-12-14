/**
 * Rendu HTML de la page d'une fiche, côté serveur (lot G3) : lit `/fr/equipe/<slug>?apercu=<jeton>` (origine
 * `SITE_URL`) pour que `controlerRendu` examine le vrai HTML, y compris AVANT la première publication.
 *
 * L'examen a lieu avant la mise en ligne : l'adresse publique d'une fiche non publiée répond 404. On lit donc
 * l'aperçu signé (HMAC de l'id de la fiche, valable 10 min, `noindex`, `no-store`) que le site sert même non
 * publiée, et seulement avec un jeton valide. Le jeton ne sort jamais de cette fonction : l'adresse rendue est
 * l'adresse publique, sans jeton.
 *
 * Repli propre : sans secret exploitable, ou si la page ne se rend pas (404, erreur réseau, délai), on renvoie
 * `null` ET on alerte (journal + incident) : jamais un blocage silencieux, jamais un blocage de l'examen.
 */
import { creerJetonApercu } from "@/lib/equipe/apercu-signe";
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
    const jeton = creerJetonApercu(memberId);
    if (!jeton) {
      await alerterRenduImpossible(memberId, "aucun secret exploitable pour signer l'aperçu");
      return null;
    }
    const url = `${SITE_URL.replace(/\/+$/, "")}/fr/equipe/${m.slug}`;
    const r = await fetcher(`${url}?apercu=${encodeURIComponent(jeton)}`, {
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
