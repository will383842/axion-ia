"use server";

// « Recevoir un nouveau lien » depuis la page d'un lien expiré (30 jours).
//
//   · le jeton est vérifié D'ABORD : falsifié, ancien ou mal formé → ni quota, ni envoi, ni écriture ;
//   · le destinataire est TOUJOURS l'adresse enregistrée sur la fiche, jamais un champ du formulaire ;
//   · limites : par IP, puis par dossier (1 / 10 min, 3 / jour) ; limite indisponible → on refuse ;
//   · la réponse ne contient ni prénom ni adresse.

import { etatLienDossier } from "@/features/apporteurs-reseau/donnees";
import { renouvelerLienExpire } from "@/features/apporteurs-reseau/renouvellement-lien";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export interface EtatNouveauLien {
  envoye: boolean;
  message: string;
}

const MESSAGE_NEUTRE =
  "Ce lien n'est plus utilisable. Si vous attendez un contrat, contactez-nous.";
const MESSAGE_DEJA =
  "Un lien vient déjà de vous être envoyé, regardez votre boîte (et les indésirables).";
const MESSAGE_FAIT =
  "C'est fait : un nouveau lien vient de partir à l'adresse enregistrée pour ce dossier.";

export async function demanderNouveauLien(
  _prec: EtatNouveauLien | undefined,
  formData: FormData,
): Promise<EtatNouveauLien> {
  const id = String(formData.get("id") ?? "");
  const jeton = String(formData.get("jeton") ?? "");
  try {
    const ip = await getClientIp();
    const parIp = await checkRateLimit(`apporteur:lien-expire:ip:${ip}`, {
      limit: 10,
      windowSec: 3600,
      surPanne: "refuser",
    });
    if (!parIp.allowed) return { envoye: false, message: MESSAGE_DEJA };

    const etat = await etatLienDossier(id, jeton);
    if (etat !== "expire") return { envoye: false, message: MESSAGE_NEUTRE };

    const cle = id.toLowerCase();
    const parDix = await checkRateLimit(`apporteur:lien-expire:10min:${cle}`, {
      limit: 1,
      windowSec: 600,
      surPanne: "refuser",
    });
    const parJour = await checkRateLimit(`apporteur:lien-expire:jour:${cle}`, {
      limit: 3,
      windowSec: 86_400,
      surPanne: "refuser",
    });
    if (!parDix.allowed || !parJour.allowed) return { envoye: false, message: MESSAGE_DEJA };

    // La version vue sert de garde : deux clics simultanés ne renouvellent qu'une fois.
    const versionVue = await versionDuLien(cle);
    if (versionVue === null) return { envoye: false, message: MESSAGE_NEUTRE };
    await renouvelerLienExpire(cle, versionVue);
    return { envoye: true, message: MESSAGE_FAIT };
  } catch (err) {
    signalerErreurReseau("lien expiré : nouveau lien", err);
    return { envoye: false, message: "Un problème est survenu, réessayez dans quelques minutes." };
  }
}

async function versionDuLien(id: string): Promise<number | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id },
    select: { versionLien: true },
  });
  return a?.versionLien ?? null;
}
