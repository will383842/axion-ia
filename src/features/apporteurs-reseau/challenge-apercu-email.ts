// Rendu HTML RÉEL de l'e-mail d'annonce, pour l'aperçu de la console. Rend seulement : rien n'est
// envoyé, rien n'entre dans la file, aucun destinataire n'est lu. Tolérant : un échec rend null.

import { renderEmailTemplate } from "@/lib/email/templates";

export async function rendreEmailApercu(
  charge: Record<string, unknown>,
): Promise<{ objet: string; html: string } | null> {
  try {
    const r = await renderEmailTemplate("apporteur-challenge-annonce", "fr", charge);
    return { objet: r.subject, html: r.html };
  } catch {
    return null;
  }
}
