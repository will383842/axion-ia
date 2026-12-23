// N2 — fin d'annonce à `validThrough`.
//
// Quand la date de fin d'une offre ouverte est passée, la page reste en 200 mais
// passe en noindex et ne porte plus de JobPosting : Google doit la relire pour
// retirer l'annonce. On lui envoie `URL_UPDATED` (jamais `URL_DELETED` : la page
// existe toujours), une seule fois par offre, dans les 48 h qui suivent l'échéance.
//
// La charge du job BullMQ reste `{ tick }` : l'état est relu en base à chaque passage.
import { SITE_URL } from "@/lib/seo";

/** Fenêtre après l'échéance pendant laquelle l'envoi est tenté (48 h). */
export const FENETRE_FIN_ANNONCE_MS = 48 * 3_600_000;

/** La date de fin entre dans la clé : une offre prolongée puis expirée à nouveau est re-signalée. */
export function cleDejaEnvoye(slug: string, validThrough: Date): string {
  return `envoye:offre-fin:${slug}:${validThrough.toISOString().slice(0, 10)}`;
}

export interface OffreAEcheance {
  slug: string;
  validThrough: Date | null;
}

export interface FinsDAnnonceEntree {
  now: Date;
  /** Vrai si `OFFRES_FIN_NOTIFIER_ENABLED === "true"`. */
  interrupteurAllume: boolean;
  lister: () => Promise<OffreAEcheance[]>;
  /** Pose le marqueur et dit s'il existait déjà (SET NX côté Redis). */
  dejaEnvoye: (cle: string) => Promise<boolean>;
  /** Vrai si l'envoi a bien été mis en file. */
  envoyer: (url: string) => Promise<boolean>;
  /** Retire le marqueur quand l'envoi n'a pas eu lieu : le passage suivant réessaie. */
  liberer: (cle: string) => Promise<void>;
}

export async function notifierFinsDAnnonce(e: FinsDAnnonceEntree): Promise<{ envoyees: string[] }> {
  if (!e.interrupteurAllume) return { envoyees: [] };
  const envoyees: string[] = [];
  for (const o of await e.lister()) {
    if (!o.validThrough) continue;
    const age = e.now.getTime() - o.validThrough.getTime();
    if (age < 0 || age > FENETRE_FIN_ANNONCE_MS) continue;
    if (await e.dejaEnvoye(cleDejaEnvoye(o.slug, o.validThrough))) continue;
    let parti = false;
    try {
      parti = await e.envoyer(`${SITE_URL}/fr/carrieres/${o.slug}`);
    } finally {
      if (!parti) await e.liberer(cleDejaEnvoye(o.slug, o.validThrough));
    }
    if (parti) envoyees.push(o.slug);
  }
  return { envoyees };
}
