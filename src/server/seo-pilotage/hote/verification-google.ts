/**
 * « Le site est-il réclamé chez Google ? » La seule preuve est le droit d'accès lu par l'API Search
 * Console (relevé `seo:hote`) : la propriété peut être validée par DNS, sans aucune balise. Sans relevé
 * frais, on dit « non lu » : ni feu vert, ni « à configurer ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { FRAICHEUR_HOTE_JOURS } from "../alertes/detecteurs";

import { CLE_CONFIG_HOTE } from "./tache";

export interface VerificationGoogle {
  readonly ok: boolean;
  readonly nonLu: boolean;
  readonly detail: string;
}

const NON_LU: VerificationGoogle = {
  ok: false,
  nonLu: true,
  detail: "Droit d'accès à la Search Console non lu : aucun relevé récent.",
};

export function verificationGoogle(valeur: unknown, maintenant: Date): VerificationGoogle {
  const v = valeur as {
    leJour?: unknown;
    propriete?: { etat?: unknown; motif?: unknown };
  } | null;
  if (!v || typeof v.leJour !== "string") return NON_LU;
  const age = (maintenant.getTime() - Date.parse(`${v.leJour}T00:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(age) || age > FRAICHEUR_HOTE_JOURS + 1) return NON_LU;
  if (v.propriete?.etat === "ok") {
    return {
      ok: true,
      nonLu: false,
      detail: `Droit d'accès lu par l'API Search Console le ${v.leJour}.`,
    };
  }
  if (v.propriete?.etat === "ecart") {
    return {
      ok: false,
      nonLu: false,
      detail:
        v.propriete.motif === "droit_insuffisant"
          ? `Le ${v.leJour}, l'API Search Console n'a lu qu'un droit insuffisant.`
          : `Le ${v.leJour}, l'API Search Console n'a pas trouvé la propriété.`,
    };
  }
  return NON_LU;
}

export async function lireVerificationGoogle(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date = new Date(),
): Promise<VerificationGoogle> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_HOTE } });
    return verificationGoogle(ligne?.value ?? null, maintenant);
  } catch {
    return NON_LU;
  }
}
