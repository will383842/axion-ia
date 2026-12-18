/**
 * Alerte Telegram « signature reçue, reste à contresigner » (devis signé par le client, ou toute
 * pièce à contresigner). Avant : `sendTelegram` + étiquette AUTO → catégorie `MONITORING_ALERT`
 * silencieuse, salon Technique, 30 messages/heure partagés avec la surveillance, message jeté au-delà
 * tout en répondant « réussi ». Maintenant : `notify` direct, `warn` (sonne), `force` (hors limite),
 * salon « Clients » avec repli sur le salon d'avant.
 *
 * 🔴 AUCUNE donnée personnelle (ADR 0010) : libellé, numéros, code de partie. Une pièce d'essai
 * (numéro `-ESSAI-`) n'alerte pas.
 */
import { notify } from "@/server/notifications";

export interface AlerteAContresigner {
  readonly documentGenereId: string;
  readonly libelle: string;
  readonly numero: string;
  /** Déjà formaté : « (n° AXI-DEV-…) » ou chaîne vide. */
  readonly numeroDevis: string;
  readonly partie: string;
  readonly manquantes: readonly string[];
  readonly essai: boolean;
}

/** Ne lève jamais : un envoi raté est journalisé, pas avalé. */
export async function alerterAContresigner(a: AlerteAContresigner): Promise<void> {
  if (a.essai) return;
  try {
    const res = await notify({
      category: "PIECE_A_CONTRESIGNER",
      payload: {
        texte: `✍️ ${a.libelle} ${a.numero}${a.numeroDevis} : signature reçue (${a.partie}). Reste à signer : ${a.manquantes.join(", ")}.`,
      },
      severity: "warn",
      force: true,
      dedupKey: `piece-a-contresigner:${a.documentGenereId}:${a.partie}`,
    });
    if (!res.ok) {
      console.warn("[alerte-a-contresigner] envoi Telegram non abouti", {
        documentGenereId: a.documentGenereId,
        canaux: res.channels,
      });
    }
  } catch (err) {
    console.warn("[alerte-a-contresigner] envoi Telegram en erreur", {
      documentGenereId: a.documentGenereId,
      err,
    });
  }
}
