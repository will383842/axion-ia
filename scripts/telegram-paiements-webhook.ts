/**
 * Webhook du bot Telegram DÉDIÉ aux paiements apporteurs (plan F5, 2026-12-10).
 *
 *     pnpm tsx scripts/telegram-paiements-webhook.ts            # getWebhookInfo puis setWebhook
 *     pnpm tsx scripts/telegram-paiements-webhook.ts --info     # lecture seule
 *     pnpm tsx scripts/telegram-paiements-webhook.ts --retirer  # deleteWebhook (retour arrière)
 *     ... --purger  # avec la pose ou avec --retirer : jette aussi les mises à jour en attente
 *                   # (par défaut, drop_pending_updates vaut false : rien n'est perdu)
 *
 * À lancer À LA MAIN, et SEULEMENT APRÈS la mise en ligne de la route /api/telegram/paiements :
 * poser le webhook avant, c'est faire répondre 404 à Telegram, qui réessaie puis abandonne.
 * Variables lues :
 *   - TELEGRAM_PAIEMENTS_BOT_TOKEN (obligatoire, la seule variable de jeton lue : jamais le bot principal) ;
 *   - TELEGRAM_PAIEMENTS_WEBHOOK_SECRET (obligatoire pour poser le webhook) ;
 *   - SITE_URL, sinon NEXT_PUBLIC_SITE_URL (https obligatoire pour poser le webhook).
 *
 * N'affiche JAMAIS le jeton ni le secret.
 */

const API = "https://api.telegram.org";
const DELAI_MS = 10_000;

const args = new Set(process.argv.slice(2));
const modeInfo = args.has("--info");
const modeRetirer = args.has("--retirer");
// Par défaut les mises à jour en attente sont CONSERVÉES ; `--purger` les jette (explicite).
const purger = args.has("--purger");

const jeton = process.env.TELEGRAM_PAIEMENTS_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_PAIEMENTS_WEBHOOK_SECRET?.trim();
const site = (process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

function echec(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

if (modeInfo && modeRetirer) echec("--info et --retirer s'excluent.");
if (modeInfo && purger) echec("--info et --purger s'excluent.");
if (!jeton) echec("TELEGRAM_PAIEMENTS_BOT_TOKEN est absent : rien n'est fait.");
if (jeton === process.env.TELEGRAM_BOT_TOKEN?.trim()) {
  echec("TELEGRAM_PAIEMENTS_BOT_TOKEN est identique au jeton du bot principal : rien n'est fait.");
}

async function appeler(methode: string, corps?: Record<string, unknown>): Promise<unknown> {
  try {
    const res = await fetch(`${API}/bot${jeton}/${methode}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps ?? {}),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    const json = (await res.json()) as { ok?: boolean; result?: unknown; description?: string };
    if (!res.ok || !json.ok) {
      // La description de Telegram ne contient pas le jeton, mais on ne l'affiche pas sans filtre.
      const d = String(json.description ?? "")
        .split(jeton!)
        .join("***");
      echec(`${methode} refusé (HTTP ${res.status}) : ${d}`);
    }
    return json.result;
  } catch (e) {
    echec(`${methode} : ${e instanceof Error ? e.name : "erreur inconnue"}`);
  }
}

type Info = {
  url?: string;
  pending_update_count?: number;
  last_error_date?: number;
  last_error_message?: string;
  max_connections?: number;
  allowed_updates?: string[];
};

function afficher(info: Info): void {
  console.log(`  URL            : ${info.url ? info.url : "(aucun webhook)"}`);
  console.log(`  En attente     : ${info.pending_update_count ?? 0}`);
  console.log(`  Connexions max : ${info.max_connections ?? "(défaut)"}`);
  console.log(`  Mises à jour   : ${(info.allowed_updates ?? []).join(", ") || "(toutes)"}`);
  if (info.last_error_message) {
    const quand = info.last_error_date
      ? new Date(info.last_error_date * 1000).toISOString()
      : "date inconnue";
    console.log(`  Dernière erreur: ${info.last_error_message} (${quand})`);
  }
}

async function main(): Promise<void> {
  console.log("État actuel du webhook :");
  afficher(((await appeler("getWebhookInfo")) ?? {}) as Info);
  if (modeInfo) return;

  if (modeRetirer) {
    await appeler("deleteWebhook", { drop_pending_updates: purger });
    console.log("✔ Webhook retiré.");
    return;
  }

  if (!secret) echec("TELEGRAM_PAIEMENTS_WEBHOOK_SECRET est absent : webhook non posé.");
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
    echec(
      "TELEGRAM_PAIEMENTS_WEBHOOK_SECRET : 1 à 256 caractères parmi A-Z a-z 0-9 _ - exigés par Telegram.",
    );
  }
  if (!site.startsWith("https://"))
    echec("SITE_URL (ou NEXT_PUBLIC_SITE_URL) doit être une adresse https.");

  const url = `${site}/api/telegram/paiements`;
  await appeler("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["callback_query", "message", "edited_message"],
    drop_pending_updates: purger,
    max_connections: 5,
  });
  console.log(`✔ Webhook posé sur ${url}`);
  console.log("Nouvel état :");
  afficher(((await appeler("getWebhookInfo")) ?? {}) as Info);
  await verifierSuppression();
}

/**
 * Les 4 caractères tapés sont toujours SUPPRIMÉS par le bot : il doit pouvoir le faire (droit « supprimer des
 * messages » dans le salon). Avertissement seulement : le webhook est déjà posé, le code refuse de lui-même
 * d'enregistrer un virement si la suppression échoue.
 */
async function verifierSuppression(): Promise<void> {
  const salon = process.env.TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS?.trim();
  if (!salon) {
    console.warn(
      "⚠ TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS absent : droit de suppression non vérifié.",
    );
    return;
  }
  const moi = (await appeler("getMe")) as { id?: number } | undefined;
  if (typeof moi?.id !== "number") {
    console.warn("⚠ getMe sans identifiant : droit de suppression non vérifié.");
    return;
  }
  const m = (await appeler("getChatMember", { chat_id: salon, user_id: moi.id })) as
    { status?: string; can_delete_messages?: boolean } | undefined;
  if (
    m?.status === "creator" ||
    (m?.status === "administrator" && m.can_delete_messages === true)
  ) {
    console.log("✔ Le bot peut supprimer des messages dans le salon.");
    return;
  }
  console.warn(
    "⚠ Le bot N'A PAS le droit de supprimer des messages dans le salon : l'étape des 4 caractères refusera " +
      "tout virement (« Supprime ton message »). Le passer administrateur avec « Supprimer des messages ».",
  );
}

void main();

// Fichier traité comme un module : évite la collision de `main` avec les autres scripts (TS2393).
export {};
