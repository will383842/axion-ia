"use server";
// P-mesure-5 : « Vue / Réglée / Fausse alerte » sur une alerte du pilotage SEO. Mêmes gardes que les
// autres actions de la console : session, puis droit d'écriture (une Server Action est appelable hors page).

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { peutEcrire } from "@/server/auth/habilitations";
import {
  CLE_ETATS_ALERTES,
  ETATS_MARQUABLES,
  lireEtatsSur,
  marquerAlerte,
  type EtatMarquable,
} from "@/server/seo-pilotage/alertes/etat";

export type ResultatMarquage =
  | { ok: true; fausses: number }
  | { ok: false; status: 400 | 401 | 403 | 404 | 500; message: string };

export async function marquerAlerteSeoAction(
  cle: string,
  etat: EtatMarquable,
): Promise<ResultatMarquage> {
  const session = await auth();
  if (!session?.user) return { ok: false, status: 401, message: "Session expirée" };
  if (!peutEcrire((session.user as { role?: string }).role)) {
    return { ok: false, status: 403, message: "Droits insuffisants" };
  }
  if (
    typeof cle !== "string" ||
    cle === "" ||
    cle.length > 300 ||
    !ETATS_MARQUABLES.includes(etat)
  ) {
    return { ok: false, status: 400, message: "Demande invalide" };
  }
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_ETATS_ALERTES } });
    const lus = lireEtatsSur(ligne?.value ?? null);
    // Document illisible ou de version inconnue : on n'écrit rien (jamais écraser dans le doute).
    if (!lus) return { ok: false, status: 500, message: "États illisibles : rien n'a été modifié" };
    const r = marquerAlerte(lus, cle, etat, new Date());
    if (!r.ok) return { ok: false, status: 404, message: "Alerte inconnue" };
    const value = JSON.parse(JSON.stringify(r.etats));
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_ETATS_ALERTES },
      create: { key: CLE_ETATS_ALERTES, value },
      update: { value },
    });
    return { ok: true, fausses: r.etats.fausses };
  } catch {
    return { ok: false, status: 500, message: "Écriture impossible" };
  }
}
