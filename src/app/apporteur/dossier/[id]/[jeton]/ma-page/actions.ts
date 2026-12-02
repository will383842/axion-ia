/**
 * L'action de l'écran « Ma page sur le site » (lot 39, PR 4) : met en forme ce que le navigateur envoie et
 * appelle `demanderMaPage` (le serveur de la PR 3), qui refait TOUS les contrôles : lien, contrat, case, photo.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { demanderMaPage } from "@/features/apporteurs-reseau/page-equipe";
import { QUESTIONNAIRES } from "@/lib/equipe/donnees/questionnaires";

export type ResultatPageEquipe = { ok: true } | { ok: false; message: string };

const txt = (fd: FormData, nom: string, max = 900): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

export async function demanderMaPageAction(fd: FormData): Promise<ResultatPageEquipe> {
  try {
    const categorie: Record<string, string> = {};
    for (const q of QUESTIONNAIRES.apporteur.v1!.questions) {
      const v = txt(fd, `q_${q.id}`, q.max);
      if (v) categorie[q.id] = v;
    }
    const fichier = fd.get("photo");
    const photo =
      fichier instanceof File && fichier.size > 0 ? Buffer.from(await fichier.arrayBuffer()) : null;
    const langues = txt(fd, "langues", 200)
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 8);
    const r = await demanderMaPage({
      apporteurId: txt(fd, "id", 100),
      jeton: txt(fd, "jeton", 100),
      reponse: {
        commun: {
          prenom: txt(fd, "prenom", 80),
          lieu: txt(fd, "lieu", 120),
          intitule: txt(fd, "intitule", 120),
          presentation: txt(fd, "presentation"),
          apport: txt(fd, "apport"),
          langues,
        },
        categorie,
      },
      accord: fd.get("accord") === "oui",
      photo,
      afficherVille: fd.get("afficherVille") === "oui",
      ip: await getClientIp(),
      userAgent: await getClientUserAgent(),
    });
    return r.ok ? { ok: true } : { ok: false, message: r.message };
  } catch (err) {
    Sentry.captureException(err, { tags: { service: "apporteur-page-equipe" } });
    return {
      ok: false,
      message:
        "Votre page n'a pas pu être enregistrée de notre côté. Réessayez dans quelques minutes ; si cela bloque encore, écrivez-nous depuis « Besoin d'aide ? ».",
    };
  }
}
