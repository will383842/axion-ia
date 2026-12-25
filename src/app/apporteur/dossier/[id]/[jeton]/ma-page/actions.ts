/**
 * L'action de l'écran « Ma page web » (lot 39, PR 4) : met en forme ce que le navigateur envoie et
 * appelle `demanderMaPage` (le serveur de la PR 3), qui refait TOUS les contrôles : lien, contrat, case, photo.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { captureException } from "@sentry/nextjs";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import {
  demanderMaPage,
  MESSAGE_PAGE_INDISPONIBLE,
} from "@/features/apporteurs-reseau/page-equipe";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { QUESTIONNAIRES } from "@/lib/equipe/donnees/questionnaires";

export type ResultatPageEquipe =
  { ok: true; dejaEnLigne?: boolean } | { ok: false; message: string };

const txt = (fd: FormData, nom: string, max = 900): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

export async function demanderMaPageAction(fd: FormData): Promise<ResultatPageEquipe> {
  try {
    // « Voir en tant que » sur un apporteur RÉEL : l'accord de publication est celui de l'apporteur
    // (consentement daté avec l'IP de la requête) ; rien n'est lu ni écrit.
    const refus = await refusActeEnEmprunt(
      txt(fd, "id", 100).toLowerCase(),
      txt(fd, "jeton", 100),
      "consentement_publication",
    );
    if (refus) return { ok: false, message: refus };
    // Le lien et l'état du dossier se vérifient AVANT de lire le fichier en mémoire : un lien invalide,
    // un dossier restreint ou non signé sont refusés sans le lire.
    const dossier = await lireDossierParLien(txt(fd, "id", 100), txt(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return { ok: false, message: MESSAGE_PAGE_INDISPONIBLE };
    }
    const categorie: Record<string, string> = {};
    for (const q of QUESTIONNAIRES.apporteur.v1!.questions) {
      const v = txt(fd, `q_${q.id}`, q.max);
      if (v) categorie[q.id] = v;
    }
    const fichier = fd.get("photo");
    // La taille se teste avant la copie en mémoire ; un trop gros fichier est refusé par le serveur (5 Mo).
    const photo =
      fichier instanceof File && fichier.size > 0
        ? fichier.size > 5 * 1024 * 1024
          ? Buffer.alloc(5 * 1024 * 1024 + 1)
          : Buffer.from(await fichier.arrayBuffer())
        : null;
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
    if (!r.ok) return { ok: false, message: r.message };
    if (r.photo === "echec") {
      return {
        ok: false,
        message: "Votre photo n'a pas pu être enregistrée. Réessayez : vos réponses sont gardées.",
      };
    }
    // Fiche déjà publiée retrouvée par l'empreinte : rien n'a été modifié, on ne promet pas de relecture.
    if (!r.appliquee) return { ok: true, dejaEnLigne: true };
    return { ok: true };
  } catch {
    // Aucune donnée personnelle dans Sentry : ni l'erreur d'origine, ni jeton, ni identifiant.
    captureException(new Error("apporteur-page-equipe : demande échouée"), {
      tags: { service: "apporteur-page-equipe" },
    });
    return {
      ok: false,
      message:
        "Votre page n'a pas pu être enregistrée de notre côté. Réessayez dans quelques minutes ; si cela bloque encore, écrivez-nous depuis « Besoin d'aide ? ».",
    };
  }
}
