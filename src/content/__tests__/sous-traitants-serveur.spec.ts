/**
 * 🔴 `D9-5-10` — l'autre moitié de la surface des sous-traitants.
 *
 * ## Le défaut que ce fichier ferme
 *
 * `/sous-processeurs` se déclare « **liste exhaustive** » (RGPD art. 13.1.e).
 * Elle omettait **ZeptoMail** — le relais SMTP qui achemine la TOTALITÉ des
 * e-mails du site, et à qui chaque envoi confie l'adresse du destinataire et le
 * corps complet du message.
 *
 * ## Pourquoi la garde existante ne pouvait pas le voir
 *
 * `subprocessors-coherence.spec.ts` a été écrite le 2026-07-26 après l'omission
 * de Calendly, et elle est adossée à `src/lib/csp.ts` — décrite dans le code
 * comme « le seul goulot qu'un tiers ne peut pas contourner pour charger ».
 *
 * L'affirmation est vraie des tiers qui chargent **dans le navigateur du
 * visiteur**. Elle est fausse de tous les autres : un relais SMTP appelé depuis
 * le worker BullMQ ne traverse aucune CSP, un client d'API serveur non plus.
 * La garde couvrait donc une moitié de la surface **en paraissant la couvrir
 * entière** — et rien, nulle part, ne le disait.
 *
 * 🔑 C'est le défaut que l'omission de Calendly avait censément fermé,
 * reproduit un étage plus bas. Une garde n'est jamais « la » garde : elle a un
 * périmètre, et le périmètre non couvert doit être nommé, sinon il se lit comme
 * couvert.
 *
 * ## Le point d'ancrage retenu, et pourquoi celui-là
 *
 * `src/env.ts`. Un tiers appelé **depuis le serveur** a nécessairement besoin
 * d'une URL ou d'un secret, et dans ce dépôt ils sont tous déclarés là. C'est le
 * goulot symétrique de la CSP : ce qu'un tiers ne peut pas contourner pour être
 * JOIGNABLE.
 *
 * Chaque variable de forme « tiers » doit donc être rattachée à un
 * sous-traitant de la SSOT, **ou** porter une exemption écrite. Une variable
 * nouvelle et non classée fait rougir ce fichier — c'est-à-dire qu'ajouter une
 * intégration force une décision, au lieu de la reporter indéfiniment.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SUBPROCESSORS } from "../subprocessors";

const RACINE = process.cwd();

/**
 * Variables d'environnement de forme « tiers » : une URL, un secret, une clé.
 * Volontairement LARGE — mieux vaut classer une variable inoffensive que rater
 * l'intégration qui achemine les e-mails.
 */
// 🔴 ÉLARGI LE 2026-09-20. La liste d'origine ne reconnaissait que les suffixes
// d'un SECRET ou d'une URL. Un tiers qui s'identifie par un numéro de compte et
// un point d'accès — c'est la forme exacte des variables de stockage objet —
// passait donc entre les mailles : `R2_ACCOUNT_ID` et `R2_ENDPOINT` n'ont
// jamais été recensés, et Cloudflare a pu héberger les pièces nominatives de
// l'organisme sans que cette garde ait le moindre mot à dire.
//
// 🔑 Mesuré : avant l'élargissement, retirer `R2_ACCOUNT_ID` du classement
// ci-dessous laissait les 5 tests VERTS. Une garde qui ne voit pas la variable
// ne garde rien, et son silence se lit comme un feu vert.
const FORME_TIERS =
  /_API_KEY$|_TOKEN$|^SMTP_|_SECRET$|_KEY$|_KEY_ID$|_DSN$|_URL$|_ENDPOINT$|_ACCOUNT_ID$/;

/** Rattachement à un sous-traitant de la SSOT. */
type Rattachement = { readonly tiers: string } | { readonly exempt: string };

/**
 * ⚠️ `tiers` doit correspondre au DÉBUT du `name` d'une entrée de
 * `SUBPROCESSORS`. `exempt` exige un motif — on ne raye pas une variable, on
 * écrit pourquoi elle ne désigne pas un sous-traitant.
 */
const CLASSEMENT: Readonly<Record<string, Rattachement>> = {
  // ── Infrastructure auto-hébergée : Axion-IA est seule responsable ──────────
  DATABASE_URL: { exempt: "Postgres auto-hébergé sur le VPS — cf. Hetzner, déjà déclaré." },
  DIRECT_URL: { exempt: "Même base Postgres, connexion directe (migrations Prisma)." },
  REDIS_URL: { exempt: "Redis auto-hébergé sur le VPS — cf. Hetzner, déjà déclaré." },
  AUTH_URL: { exempt: "URL du site lui-même (NextAuth). Aucun tiers." },
  IMAGE_BANK_CDN_URL: {
    exempt: "Sert les images depuis le domaine du site via Cloudflare, déjà déclaré.",
  },
  GOOGLE_FICHE_OFFICIELLE_URL: {
    exempt:
      "Lien public de la fiche Google d'Axion-IA.com, seulement AFFICHÉ au collaborateur (kit réseaux) : aucun appel serveur vers Google.",
  },
  GOOGLE_FICHE_AVIS_URL: {
    exempt:
      "Lien public de demande d'avis de la fiche, seulement AFFICHÉ et copié par le collaborateur : aucun appel serveur vers Google.",
  },

  // ── Le relais d'e-mails — LE constat `D9-5-10` ────────────────────────────
  SMTP_HOST: { tiers: "Zoho" },
  SMTP_PORT: { tiers: "Zoho" },
  SMTP_USER: { tiers: "Zoho" },
  SMTP_PASS: { tiers: "Zoho" },
  // 🔴 2026-08-20 — clé du webhook de rebonds (`D5-3-02`). MÊME tiers : c'est
  // l'agent ZeptoMail qui poste, et il nous renvoie le destinataire et le sujet
  // des messages rebondis. Le flux est entrant, le sous-traitant est le même.
  ZEPTOMAIL_WEBHOOK_KEY: { tiers: "Zoho" },
  // 2026-09-27 — lecture de la boîte Zoho Mail contact@ par le worker (réponses
  // des candidats apporteurs). MÊME groupe Zoho, même région UE ; le flux est
  // entrant : expéditeur, date, objet, résumé du corps. `ZOHO_MAIL_CLIENT_ID`
  // n'a pas la forme « tiers » (identifiant public du client OAuth).
  ZOHO_MAIL_CLIENT_SECRET: { tiers: "Zoho" },
  ZOHO_MAIL_REFRESH_TOKEN: { tiers: "Zoho" },
  ZOHO_MAIL_ACCOUNT_ID: { tiers: "Zoho" },
  // O12 : boîte dédiée aux messages de la Search Console. Même groupe Zoho, flux entrant, lecture seule.
  GSC_BOITE_ZOHO_CLIENT_SECRET: { tiers: "Zoho" },
  GSC_BOITE_ZOHO_REFRESH_TOKEN: { tiers: "Zoho" },
  GSC_BOITE_ZOHO_ACCOUNT_ID: { tiers: "Zoho" },
  SMTP_FROM_ADDRESS: { exempt: "Adresse d'expédition d'Axion-IA, pas un tiers." },
  SMTP_FROM_NAME: { exempt: "Nom d'expéditeur affiché, pas un tiers." },
  SMTP_FROM_MARKETING: { exempt: "Seconde adresse d'expédition d'Axion-IA." },

  // ── Auto-hébergés, référencés en transparence mais non sous-traitants ─────
  PMTA_API_URL: { exempt: "PowerMTA — auto-hébergé, et JAMAIS déployé (cf. lib/email/client.ts)." },
  PMTA_API_KEY: {
    exempt:
      "Clé de la même instance PowerMTA auto-hébergée que PMTA_API_URL, jamais déployée : aucun flux, aucun tiers.",
  },
  // ⚠️ ADR 0052 §h.2 : l'exemption ne vaut que tant qu'AUCUNE instance n'existe, ou
  // si Axion-IA l'exploite elle-même. Exploitée par une autre entité, elle devient
  // un sous-traitant : passer ces clés en `tiers` et la déclarer. Exploitée par
  // Axion-IA sur un serveur loué, c'est l'hébergeur qui est à déclarer.
  MAILWIZZ_API_URL: {
    exempt: "MailWizz — aucune instance aujourd'hui, variable inerte (ADR 0052).",
  },
  MAILWIZZ_API_KEY: {
    exempt:
      "Clé de la même instance MailWizz, inexistante aujourd'hui : aucun flux, aucun tiers (ADR 0052).",
  },
  DOCUSEAL_BASE_URL: { tiers: "DocuSeal" },
  DOCUSEAL_API_KEY: { tiers: "DocuSeal" },
  DOCUSEAL_WEBHOOK_SECRET: { tiers: "DocuSeal" },

  // ── Plateformes internes Axion-IA ─────────────────────────────────────────
  CRM_SYNC_URL: { exempt: "Axion CRM Pro — plateforme d'Axion-IA, pas un tiers." },
  SITE_SYNC_HMAC_SECRET: { exempt: "Secret partagé site ↔ CRM interne. Aucun tiers." },
  CRM_RESEAU_URL: { exempt: "Axion CRM Pro — plateforme d'Axion-IA, pas un tiers." },
  CRM_RESEAU_SECRET: { exempt: "Secret partagé site ↔ CRM interne. Aucun tiers." },
  CRM_RESEAU_LIEN_BASE_URL: {
    exempt: "Axion CRM Pro — plateforme d'Axion-IA, pas un tiers.",
  },
  KB_INGEST_SECRET: { exempt: "Secret d'une route interne d'ingestion. Aucun tiers." },
  BACKUP_INGEST_SECRET: { exempt: "Secret d'une route interne de sauvegarde. Aucun tiers." },

  // ── Tiers déjà déclarés ───────────────────────────────────────────────────
  TELEGRAM_BOT_TOKEN: { tiers: "Telegram" },
  TELEGRAM_CALENDLY_BOT_TOKEN: { tiers: "Telegram" },
  TURNSTILE_SECRET_KEY: { tiers: "Cloudflare" },
  CALENDLY_API_TOKEN: { tiers: "Calendly" },
  CALENDLY_WEBHOOK_SIGNING_KEY: { tiers: "Calendly" },
  // Lien de l'echange de 15 minutes propose aux apporteurs (2026-09-19) —
  // envoye sur invitation depuis la console, meme sous-traitant que /appel.
  CALENDLY_APPORTEUR_URL: { tiers: "Calendly" },
  // Lien de l'echange de 20 minutes propose aux formateurs independants
  // (lot F-CAL-1, 2026-10-09) — meme sous-traitant que /appel.
  CALENDLY_FORMATEUR_URL: { tiers: "Calendly" },
  // API Conversions Meta : envoi SERVEUR de l'evenement Lead, hache, et
  // seulement si le visiteur a accepte la banniere (server/meta/conversions-api.ts).
  META_CAPI_ACCESS_TOKEN: { tiers: "Meta" },

  // ── Agenda Google de la console (2026-08-26) ──────────────────────────────
  // Le tiers est Google, et il n'est PAS visible depuis une CSP : ces appels
  // partent du serveur, pas du navigateur. C'est exactement le trou que cette
  // garde-ci couvre — `subprocessors-coherence.spec.ts`, adossé à `csp.ts`, ne
  // pouvait pas le voir.
  GOOGLE_CALENDAR_CLIENT_EMAIL: { tiers: "Google" },
  GOOGLE_CALENDAR_PRIVATE_KEY: { tiers: "Google" },
  GOOGLE_CALENDAR_ID: {
    exempt:
      "Identifiant de l'agenda visé, côté Axion-IA. Le tiers est déclaré par les deux variables ci-dessus.",
  },
  HETZNER_STORAGE_KEY: { tiers: "Hetzner" },
  HETZNER_STORAGE_SECRET: { tiers: "Hetzner" },
  // Remonté par l'élargissement du 2026-09-20 : jamais recensé jusque-là.
  HETZNER_STORAGE_ENDPOINT: { tiers: "Hetzner" },

  // ── Stockage objet R2 (2026-09-20) ────────────────────────────────────────
  // Même cas que l'agenda Google ci-dessus — appel serveur, invisible en CSP —
  // sauf qu'ici le tiers détient les PIÈCES : conventions, attestations,
  // factures, images de signature manuscrite, relevés de connexion.
  // Jeton d'API Cloudflare — purge de l'edge après publication, depuis l'app
  // comme depuis le worker. Lu en `process.env` brut, et resté invisible ici
  // jusqu'au 2026-09-20 faute d'être déclaré dans `src/env.ts`.
  CLOUDFLARE_API_TOKEN: { tiers: "Cloudflare" },
  // Lecture seule des statistiques de trafic (relevé horaire, P-obs-6). Même tiers, déjà déclaré.
  CLOUDFLARE_ANALYTICS_TOKEN: { tiers: "Cloudflare" },
  CLOUDFLARE_ZONE_ID: {
    exempt:
      "Identifiant de la zone visée, côté Axion-IA. Le tiers est déclaré par le jeton ci-dessus.",
  },
  R2_ACCOUNT_ID: { tiers: "Cloudflare" },
  R2_ACCESS_KEY_ID: { tiers: "Cloudflare" },
  R2_SECRET_ACCESS_KEY: { tiers: "Cloudflare" },
  R2_ENDPOINT: { tiers: "Cloudflare" },
  R2_BUCKET_NAME: {
    exempt: "Nom du bucket visé, côté Axion-IA. Le tiers est déclaré par les variables ci-dessus.",
  },
  R2_BUCKET_IMMUTABLE: {
    exempt: "Nom du bucket de sauvegarde immuable, côté Axion-IA. Même tiers, déjà déclaré.",
  },
  // Candidatures unifiées L4 (ADR 0065) — bibliothèque de fichiers partagés,
  // compartiment R2 DÉDIÉ et son jeton limité. Même tiers (Cloudflare).
  R2_PARTAGES_BUCKET_NAME: {
    exempt:
      "Nom du compartiment de la bibliothèque de fichiers, côté Axion-IA. Même tiers, déjà déclaré.",
  },
  R2_PARTAGES_ACCESS_KEY_ID: { tiers: "Cloudflare" },
  R2_PARTAGES_SECRET_ACCESS_KEY: { tiers: "Cloudflare" },
  PARTAGES_SECRET: {
    exempt: "Clé HMAC interne des liens privés de fichiers. Aucun tiers ne la reçoit.",
  },
  OPPOSITION_JETON_SECRET: {
    exempt:
      "Clé interne du jeton de désinscription opaque (op2, AES-GCM). Aucun tiers ne la reçoit.",
  },
  METHODE_STUDIO_SECRET: {
    exempt:
      "Secret de la porte interne Studio de la couche Méthode, comparé à l'en-tête x-methode-secret par POST /api/internal/methode/studio. Aucun tiers ne le reçoit.",
  },
  BACKLINKS_SYNC_SECRET: {
    exempt:
      "Secret de la route interne POST /api/internal/backlinks, comparé à l'en-tête x-backlinks-secret. Aucun tiers ne le reçoit.",
  },
  SENTRY_DSN: { tiers: "Sentry" },
  SENTRY_AUTH_TOKEN: { tiers: "Sentry" },
  SENTRY_READ_TOKEN: { tiers: "Sentry" },
  OPENAI_API_KEY: { tiers: "OpenAI," },
  ANTHROPIC_API_KEY: { tiers: "Anthropic" },
  PERPLEXITY_API_KEY: { tiers: "Perplexity" },
  UNSPLASH_ACCESS_KEY: { tiers: "Unsplash" },
  VOYAGE_API_KEY: { tiers: "Voyage" },

  // ── Tiers qui ne reçoivent AUCUNE donnée personnelle ──────────────────────
  //
  // ⚠️ Exemptions ARBITRÉES le 2026-08-20, pas héritées. Les déclarer
  // sous-traitants serait sur-déclarer : un tableau de transparence dilué par
  // des tiers qui ne traitent rien perd sa valeur d'information, et la notion
  // de sous-traitant suppose un traitement de données personnelles pour le
  // compte du responsable (art. 4.8). Ils reçoivent des URL de pages PUBLIQUES.
  INDEXNOW_KEY: {
    exempt:
      "IndexNow ne reçoit que des URL de pages publiques, pour signaler leur mise à jour aux moteurs. Aucune donnée personnelle, aucun contenu.",
  },
  GOOGLE_PSI_API_KEY: {
    exempt:
      "PageSpeed Insights mesure des URL publiques du site. Aucune donnée personnelle ne lui est transmise.",
  },

  // ── Variables publiques : c'est la garde CSP qui les couvre ───────────────
  NEXT_PUBLIC_SITE_URL: {
    exempt:
      "URL canonique du site Axion-IA lui-même, utilisée pour construire les liens absolus. Ne désigne aucun tiers.",
  },
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: { exempt: "Cloudflare — couvert par la garde CSP." },
  NEXT_PUBLIC_PLAUSIBLE_API_URL: { exempt: "Plausible auto-hébergé — couvert par la garde CSP." },
  NEXT_PUBLIC_SENTRY_DSN: { exempt: "Sentry — couvert par la garde CSP." },
};

/** Variables serveur de forme « tiers », lues dans `src/env.ts`. */
function variablesTiers(): string[] {
  const source = readFileSync(join(RACINE, "src", "env.ts"), "utf8");
  const noms = [...source.matchAll(/^\s{4}([A-Z][A-Z0-9_]+):\s*z\./gm)].map((m) => m[1] as string);
  return [...new Set(noms)].filter((n) => FORME_TIERS.test(n));
}

describe("🔴 sous-traitants appelés depuis le SERVEUR", () => {
  it("le recensement trouve les variables — sinon la garde ne garde rien", () => {
    // Témoin de NON-VACUITÉ. Si `env.ts` change de forme et que la regex cesse
    // de reconnaître les déclarations, ce fichier passerait ENTIÈREMENT au vert
    // — et l'absence d'alerte se lirait comme une absence de problème. C'est
    // exactement ainsi que la purge de prospection journalisait « 0 ».
    expect(variablesTiers().length).toBeGreaterThanOrEqual(30);
  });

  it("chaque variable de forme « tiers » est rattachée, ou exemptée par écrit", () => {
    const nonClassees = variablesTiers().filter((v) => !(v in CLASSEMENT));
    expect(
      nonClassees,
      "Ces variables d'environnement désignent peut-être un tiers appelé depuis le " +
        "serveur, et ne sont classées nulle part. Un tel tiers ne traverse AUCUNE CSP : " +
        "la garde `subprocessors-coherence.spec.ts` ne peut pas le voir. Rattachez-les " +
        "à une entrée de `src/content/subprocessors.ts` (et à `_AUDIT/DPA-REGISTER.md`), " +
        "ou ajoutez-les à CLASSEMENT avec un motif d'exemption vérifié.",
    ).toEqual([]);
  });

  it("chaque rattachement désigne un sous-traitant qui existe VRAIMENT", () => {
    // Sans ce cas, une faute de frappe dans `tiers` rendrait le rattachement
    // décoratif : la variable serait « classée » et le sous-traitant absent de
    // la page publique. C'est le défaut d'origine, en plus discret.
    const noms = SUBPROCESSORS.map((s) => s.name);
    const introuvables: string[] = [];
    for (const [variable, r] of Object.entries(CLASSEMENT)) {
      if (!("tiers" in r)) continue;
      if (!noms.some((n) => n.startsWith(r.tiers))) introuvables.push(`${variable} → ${r.tiers}`);
    }
    expect(introuvables, "rattachement vers un sous-traitant absent de la SSOT").toEqual([]);
  });

  it("aucune exemption muette", () => {
    const muettes = Object.entries(CLASSEMENT)
      .filter(([, r]) => "exempt" in r && r.exempt.trim().length < 25)
      .map(([v]) => v);
    expect(muettes, "une exemption sans motif lisible est une omission déguisée").toEqual([]);
  });

  it("🔴 le relais SMTP figure bien dans la liste publique dite « exhaustive »", () => {
    // Le constat `D9-5-10` lui-même, en un cas. Il ne suffit pas que la variable
    // soit classée : c'est la PAGE qui se déclare exhaustive.
    const relais = SUBPROCESSORS.find((s) => s.name.startsWith("Zoho"));
    expect(relais, "le relais qui achemine TOUS les e-mails est absent de la SSOT").toBeDefined();
    expect(relais?.activationStatus).toBe("active");
    // Le corps du message transite : c'est ce que la catégorie de données doit
    // dire, sans quoi le lecteur croit à une adresse seule.
    expect(relais?.dataCategoriesFr.toLowerCase()).toContain("corps complet");
  });
});
