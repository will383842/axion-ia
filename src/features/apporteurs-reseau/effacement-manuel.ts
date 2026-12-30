// L'effacement d'un apporteur FAIT À LA MAIN : sa page publique sort de ligne, puis son dossier est effacé.
// C'est le point d'entrée du geste humain ; la demande d'effacement, elle, ne retire rien d'elle-même.
//
// Séparé de `rgpd-erase.ts` à dessein : le worker d'e-mails charge ce dernier, et le retrait d'une page tire
// des modules qui ne se chargent pas hors de Next.

import { pagePubliqueEnLigne } from "@/lib/rgpd-page-publique";
import { eraseReseauApporteurForEmail, type EraseReseauApporteurResult } from "@/lib/rgpd-erase";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { retirerPageEquipeDeLApporteur } from "./page-equipe-retrait";
import { signalerErreurReseau } from "./signaler";

export type EffacementManuel = EraseReseauApporteurResult & {
  /** Une page publique était en ligne ; son retrait a été demandé. */
  readonly pagePublique?: true;
  /** Le retrait a échoué. ⚠️ À retirer à la main depuis la console. */
  readonly pageNonRetiree?: true;
};

export async function effacerApporteurALaMain(email: string): Promise<EffacementManuel> {
  // Le dossier se lit AVANT l'effacement, qui ôte l'empreinte d'adresse qui le désigne.
  const emailHash = hashEmailForLookup(email);
  const a = emailHash
    ? await prisma.apporteurReseau.findUnique({ where: { emailHash }, select: { id: true } })
    : null;
  let page: Pick<EffacementManuel, "pagePublique" | "pageNonRetiree"> = {};
  if (emailHash && a) {
    let enLigne = false;
    try {
      enLigne = (await pagePubliqueEnLigne({ emailHash, apporteurId: a.id })) !== null;
    } catch (err) {
      signalerErreurReseau("effacement : page publique non vérifiée", err);
    }
    const r = await retirerPageEquipeDeLApporteur(a.id, "personne");
    page = {
      ...(enLigne ? { pagePublique: true as const } : {}),
      ...(r.etat === "erreur" ? { pageNonRetiree: true as const } : {}),
    };
  }
  return { ...(await eraseReseauApporteurForEmail(email)), ...page };
}
