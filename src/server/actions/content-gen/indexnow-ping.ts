"use server";
// Ping manuel IndexNow (onglet « IA et Bing » de l'écran Visibilité). Déplacé tel quel de
// l'ancien écran de statistiques : mêmes gardes (session, droit d'écriture), même appel.

import { auth } from "@/auth";
import { env } from "@/env";
import { signalerAuxMoteurs } from "@/lib/indexnow";
import { CHEMINS_NOTIFIES } from "@/lib/indexnow-chemins";
import { SITE_URL } from "@/lib/seo";
import { peutEcrire } from "@/server/auth/habilitations";

export interface PingResult {
  ok: boolean;
  status: number;
  message: string;
  urlsPinged: number;
}

export async function pingIndexNowAction(): Promise<PingResult> {
  const session = await auth();
  if (!session?.user) {
    return { ok: false, status: 401, message: "Session expirée", urlsPinged: 0 };
  }
  // Une session ne suffit pas : une Server Action est appelable hors de la page.
  if (!peutEcrire((session.user as { role?: string }).role)) {
    return { ok: false, status: 403, message: "Droits insuffisants", urlsPinged: 0 };
  }
  if (!env.INDEXNOW_KEY) {
    return {
      ok: false,
      status: 400,
      message: "INDEXNOW_KEY non configurée — voir .env.example",
      urlsPinged: 0,
    };
  }

  const urlList = CHEMINS_NOTIFIES.map((p) => `${SITE_URL}${p}`);

  try {
    // Appel direct (pas d'appel HTTP vers sa propre route) : la route refuse sans jeton interne.
    const rapport = await signalerAuxMoteurs(
      new URL(SITE_URL).host,
      env.INDEXNOW_KEY,
      urlList,
      "visibilite-ping",
    );
    const accepte = Boolean(rapport.indexnow?.accepted) || (rapport.bing?.submitted ?? 0) > 0;
    return {
      ok: accepte,
      status: accepte ? 200 : 502,
      message: accepte
        ? `${urlList.length} URLs notifiées à Bing (+ autres moteurs IndexNow)`
        : "Aucune porte n'a accepté le signalement — vérifier les logs serveur",
      urlsPinged: accepte ? urlList.length : 0,
    };
  } catch (err) {
    // Détail technique dans les logs serveur — l'écran affiche un message métier fixe.
    console.error("[visibilite] ping IndexNow en échec :", err);
    return {
      ok: false,
      status: 0,
      message: "Erreur réseau — le ping IndexNow n'a pas abouti. Détail dans les logs serveur.",
      urlsPinged: 0,
    };
  }
}
