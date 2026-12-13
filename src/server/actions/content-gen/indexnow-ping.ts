"use server";
// Ping manuel IndexNow (onglet « IA et Bing » de l'écran Visibilité). Déplacé tel quel de
// l'ancien écran de statistiques : mêmes gardes (session, droit d'écriture), même appel.

import { auth } from "@/auth";
import { env } from "@/env";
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
    const res = await fetch(`${SITE_URL}/api/indexnow`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ urlList }),
      signal: AbortSignal.timeout(10_000),
    });
    return {
      ok: res.ok,
      status: res.status,
      message: res.ok
        ? `${urlList.length} URLs notifiées à Bing (+ autres moteurs IndexNow)`
        : `HTTP ${res.status} — vérifier logs serveur`,
      urlsPinged: res.ok ? urlList.length : 0,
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
