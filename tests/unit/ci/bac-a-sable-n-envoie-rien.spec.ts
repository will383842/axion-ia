/**
 * Le bac à sable des parcours apporteurs ne peut rien envoyer de réel (lot B1, P1-04).
 *
 * `verifierAucunMessageReel(env)` est appelée à l'armement quand APPORTEUR_BAC_A_SABLE=1 : elle REFUSE
 * (exception) si un relais SMTP non local, un jeton réel (ZeptoMail, Calendly, DocuSeal, CRM), une base
 * non locale ou de non-test, ou un destinataire hors @exemple.invalid est présent. Un seul cas est accepté :
 * tout local, tout fictif.
 * Le fichier de composition Docker utilise Mailpit (version exacte), plus Mailhog.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SECRETS_REELS,
  analyserDotenv,
  armerBacASable,
  verifierAucunMessageReel,
  verifierConfigurationServeur,
} from "../../e2e/apporteurs-ui/outillage/bac-a-sable";

type Env = Record<string, string | undefined>;

const BASE_SAINE: Env = {
  APPORTEUR_BAC_A_SABLE: "1",
  SMTP_HOST: "localhost",
  DATABASE_URL: "postgresql://axion:x@localhost:5432/axion_e2e?schema=public",
};

function avec(env: Env): Env {
  return { ...BASE_SAINE, ...env };
}

describe("verifierAucunMessageReel", () => {
  it("accepte un environnement entièrement local et fictif", () => {
    expect(() =>
      verifierAucunMessageReel(BASE_SAINE, ["marie.essai@exemple.invalid"]),
    ).not.toThrow();
    expect(() => verifierAucunMessageReel(BASE_SAINE)).not.toThrow();
  });

  it.each(["localhost", "127.0.0.1", "mailpit", "axion-ia-mailpit"])(
    "accepte l'hôte SMTP local %s",
    (hote) => {
      expect(() => verifierAucunMessageReel(avec({ SMTP_HOST: hote }))).not.toThrow();
    },
  );

  it("refuse un hôte SMTP non local", () => {
    expect(() => verifierAucunMessageReel(avec({ SMTP_HOST: "smtp.zeptomail.eu" }))).toThrow(
      /SMTP/,
    );
    expect(() => verifierAucunMessageReel(avec({ SMTP_HOST: "mail.exemple.com" }))).toThrow(/SMTP/);
  });

  it.each([
    ["ZEPTOMAIL_WEBHOOK_KEY"],
    ["ZOHO_MAIL_REFRESH_TOKEN"],
    ["GSC_BOITE_ZOHO_REFRESH_TOKEN"],
    ["GSC_BOITE_ZOHO_CLIENT_SECRET"],
    ["ZOHO_MAIL_CLIENT_SECRET"],
    ["CALENDLY_API_TOKEN"],
    ["DOCUSEAL_API_KEY"],
    ["DOCUSEAL_WEBHOOK_SECRET"],
    ["SITE_SYNC_HMAC_SECRET"],
    ["SMTP_PASS"],
    ["SMTP_USER"],
    ["ZOHO_MAIL_CLIENT_ID"],
    ["TELEGRAM_BOT_TOKEN"],
    ["TELEGRAM_CALENDLY_BOT_TOKEN"],
    ["PMTA_API_URL"],
    ["PMTA_API_KEY"],
    ["MAILWIZZ_API_URL"],
    ["MAILWIZZ_API_KEY"],
    ["META_CAPI_ACCESS_TOKEN"],
    ["GOOGLE_CALENDAR_PRIVATE_KEY"],
    ["STRIPE_SECRET_KEY"],
  ])("refuse la présence de %s", (nom) => {
    expect(() => verifierAucunMessageReel(avec({ [nom]: "valeur-reelle-0123456789" }))).toThrow(
      new RegExp(nom),
    );
  });

  it.each(["25", "465", "587"])("refuse le port SMTP %s même sur un hôte local", (port) => {
    expect(() => verifierAucunMessageReel(avec({ SMTP_PORT: port }))).toThrow(/SMTP_PORT/);
    expect(() => verifierAucunMessageReel(avec({ SMTP_HOST: "mailpit", SMTP_PORT: port }))).toThrow(
      /SMTP_PORT/,
    );
  });

  it.each(["2525", "1025"])("accepte le port SMTP %s de Mailpit", (port) => {
    expect(() => verifierAucunMessageReel(avec({ SMTP_PORT: port }))).not.toThrow();
  });

  it("tolère une clé Stripe de TEST et la clé de test publique de Turnstile, jamais une clé live", () => {
    expect(() =>
      verifierAucunMessageReel(avec({ STRIPE_SECRET_KEY: "sk_test_ci_dummy" })),
    ).not.toThrow();
    expect(() =>
      verifierAucunMessageReel(
        avec({ TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA" }),
      ),
    ).not.toThrow();
    expect(() => verifierAucunMessageReel(avec({ STRIPE_SECRET_KEY: "sk_live_abc" }))).toThrow(
      /STRIPE_SECRET_KEY/,
    );
    expect(() => verifierAucunMessageReel(avec({ TURNSTILE_SECRET_KEY: "0x4AAAAreelle" }))).toThrow(
      /TURNSTILE_SECRET_KEY/,
    );
    expect(() => verifierAucunMessageReel(avec({ STRIPE_LIVE_MODE: "true" }))).toThrow(/STRIPE/);
  });

  it("refuse un stockage R2 qui n'est pas un faux local", () => {
    expect(() =>
      verifierAucunMessageReel(avec({ R2_ENDPOINT: "https://abc.r2.cloudflarestorage.com" })),
    ).toThrow(/R2_ENDPOINT/);
    expect(() => verifierAucunMessageReel(avec({ R2_ACCOUNT_ID: "a1b2c3d4e5" }))).toThrow(
      /R2_ACCOUNT_ID/,
    );
    expect(() =>
      verifierAucunMessageReel(avec({ R2_ACCOUNT_ID: "localtest-axion" })),
    ).not.toThrow();
  });

  it("refuse une URL de CRM non locale et accepte une URL locale", () => {
    expect(() =>
      verifierAucunMessageReel(avec({ CRM_SYNC_URL: "https://crm.exemple.com/api" })),
    ).toThrow(/CRM_SYNC_URL/);
    expect(() =>
      verifierAucunMessageReel(avec({ CRM_SYNC_URL: "http://127.0.0.1:4010/api" })),
    ).not.toThrow();
  });

  it("ignore une variable vide (la valeur vide n'est pas un jeton)", () => {
    expect(() => verifierAucunMessageReel(avec({ CALENDLY_API_TOKEN: "" }))).not.toThrow();
  });

  it("refuse une DATABASE_URL non locale", () => {
    expect(() =>
      verifierAucunMessageReel(
        avec({ DATABASE_URL: "postgresql://u:p@db.axion-ia.com:5432/axion_e2e" }),
      ),
    ).toThrow(/DATABASE_URL/);
  });

  it("refuse une base locale dont le nom ne contient ni e2e, ni test, ni bac", () => {
    expect(() =>
      verifierAucunMessageReel(
        avec({ DATABASE_URL: "postgresql://u:p@localhost:5432/axion_ia_prod" }),
      ),
    ).toThrow(/DATABASE_URL/);
    expect(() => verifierAucunMessageReel(avec({ DATABASE_URL: undefined }))).toThrow(
      /DATABASE_URL/,
    );
  });

  it("refuse un destinataire hors @exemple.invalid", () => {
    expect(() => verifierAucunMessageReel(BASE_SAINE, ["quelquun@gmail.com"])).toThrow(
      /destinataire/,
    );
    expect(() =>
      verifierAucunMessageReel(BASE_SAINE, ["ok@exemple.invalid", "x@exemple.invalid.com"]),
    ).toThrow(/destinataire/);
  });

  it("ne dépend pas de la casse du domaine des destinataires", () => {
    expect(() => verifierAucunMessageReel(BASE_SAINE, ["A@EXEMPLE.INVALID"])).not.toThrow();
  });
});

describe("armement du bac à sable (appel réel de armerBacASable)", () => {
  const propres: Env = {
    APPORTEUR_BAC_A_SABLE: "1",
    SMTP_HOST: "localhost",
    SMTP_PORT: "2525",
    DATABASE_URL: "postgresql://axion:x@localhost:5432/axion_e2e?schema=public",
    CRM_SYNC_URL: "",
    STRIPE_LIVE_MODE: "",
    R2_ENDPOINT: "",
    R2_ACCOUNT_ID: "",
    HETZNER_STORAGE_ENDPOINT: "",
    ...Object.fromEntries(SECRETS_REELS.map((nom) => [nom, ""])),
  };
  const poser = (env: Env): void => {
    for (const [cle, valeur] of Object.entries({ ...propres, ...env })) {
      vi.stubEnv(cle, valeur as string);
    }
  };
  afterEach(() => vi.unstubAllEnvs());

  it("passe sous un environnement propre", () => {
    poser({});
    expect(armerBacASable()).toBe(true);
  });

  it("ne vérifie rien quand le bac à sable n'est pas armé", () => {
    poser({ APPORTEUR_BAC_A_SABLE: "0", SMTP_HOST: "smtp.zeptomail.eu" });
    expect(armerBacASable()).toBe(false);
  });

  it.each([
    ["relais SMTP réel", { SMTP_HOST: "smtp.zeptomail.eu" }],
    ["port SMTP 587", { SMTP_PORT: "587" }],
    ["jeton Telegram", { TELEGRAM_BOT_TOKEN: "123:abc" }],
    ["clé PowerMTA", { PMTA_API_KEY: "reel" }],
    ["base de production", { DATABASE_URL: "postgresql://u:p@db.axion-ia.com:5432/axion_ia" }],
  ])("lève une exception sous un environnement piégé : %s", (_motif, piege) => {
    poser(piege);
    expect(() => armerBacASable()).toThrow(/Bac à sable refusé/);
  });
});

describe("configuration que le serveur et le worker chargeront (fichiers .env*)", () => {
  const dossiers: string[] = [];
  function depot(fichiers: Record<string, string>): string {
    const d = mkdtempSync(join(tmpdir(), "bac-env-"));
    dossiers.push(d);
    for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(join(d, nom), contenu);
    return d;
  }
  afterEach(() => {
    for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it("analyse le format dotenv (export, guillemets, commentaires)", () => {
    expect(
      analyserDotenv('# c\nexport A=1\nB="deux # pas un commentaire"\nC=trois # commentaire\nD=\n'),
    ).toEqual({ A: "1", B: "deux # pas un commentaire", C: "trois", D: "" });
  });

  it("refuse un secret réel posé seulement dans un fichier .env du dépôt", () => {
    const racine = depot({ ".env.local": "TELEGRAM_BOT_TOKEN=123:reel\n" });
    expect(() => verifierConfigurationServeur(racine, BASE_SAINE)).toThrow(/TELEGRAM_BOT_TOKEN/);
  });

  it("refuse un relais SMTP réel posé dans .env, quel que soit le mode", () => {
    const racine = depot({ ".env.production": "SMTP_HOST=smtp.zeptomail.eu\n" });
    const { SMTP_HOST: _hote, ...sansHote } = BASE_SAINE;
    expect(() => verifierConfigurationServeur(racine, sansHote)).toThrow(/mode production/);
  });

  it("laisse le lanceur l'emporter sur le fichier (préséance de Next.js)", () => {
    const racine = depot({ ".env": "SMTP_HOST=smtp.zeptomail.eu\n" });
    expect(() => verifierConfigurationServeur(racine, BASE_SAINE)).not.toThrow();
  });

  it("n'ignore pas .env.local en développement mais l'ignore en test (comme Next.js)", () => {
    const racine = depot({ ".env.local": "PMTA_API_KEY=reel\n" });
    expect(() => verifierConfigurationServeur(racine, BASE_SAINE)).toThrow(/mode development/);
  });

  it("passe quand les fichiers ne portent rien de réel", () => {
    const racine = depot({ ".env": "SMTP_HOST=localhost\nSMTP_PORT=2525\n" });
    expect(() => verifierConfigurationServeur(racine, BASE_SAINE)).not.toThrow();
  });
});

// ── Exhaustivité : toute variable de src/env.ts qui peut envoyer quelque chose est classée ──────────────────
// Un nom contenant TOKEN, KEY, SECRET, API_URL, WEBHOOK ou SMTP doit être SOIT dans SECRETS_REELS (refusé s'il est
// posé), SOIT ici avec sa raison. Une variable ajoutée plus tard à src/env.ts fait échouer ce test tant qu'elle
// n'est pas classée : c'est ce qui empêche la liste de rester celle d'un jour.
const SANS_ENVOI: Readonly<Record<string, string>> = {
  AUTH_SECRET: "signe les sessions en local, aucun appel sortant",
  SMTP_HOST: "contrôlé par une règle dédiée : hôte local obligatoire",
  SMTP_PORT: "contrôlé par une règle dédiée : 2525 ou 1025 seulement",
  SMTP_FROM_ADDRESS: "adresse d'expéditeur affichée, ne désigne aucun relais",
  SMTP_FROM_NAME: "nom d'expéditeur affiché, ne désigne aucun relais",
  SMTP_FROM_MARKETING: "adresse d'expéditeur affichée, ne désigne aucun relais",
  METHODE_STUDIO_SECRET: "authentifie une route ENTRANTE du Studio, aucun appel sortant",
  BACKLINKS_SYNC_SECRET: "authentifie une route ENTRANTE de ce serveur, aucun appel sortant",
  CALENDLY_WEBHOOK_SIGNING_KEY: "vérifie la signature de webhooks ENTRANTS",
  STRIPE_PUBLISHABLE_KEY: "clé publique côté navigateur, ne peut pas déclencher d'opération",
  STRIPE_WEBHOOK_SECRET: "vérifie la signature de webhooks ENTRANTS",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "clé publique côté navigateur, sans envoi de donnée",
  R2_ACCESS_KEY_ID:
    "faux R2 local du bac à sable ; R2_ENDPOINT et R2_ACCOUNT_ID contrôlés (règle dédiée)",
  R2_SECRET_ACCESS_KEY:
    "faux R2 local du bac à sable ; R2_ENDPOINT et R2_ACCOUNT_ID contrôlés (règle dédiée)",
  R2_PARTAGES_ACCESS_KEY_ID:
    "faux R2 local du bac à sable ; R2_ENDPOINT et R2_ACCOUNT_ID contrôlés (règle dédiée)",
  R2_PARTAGES_SECRET_ACCESS_KEY:
    "faux R2 local du bac à sable ; R2_ENDPOINT et R2_ACCOUNT_ID contrôlés (règle dédiée)",
  PARTAGES_SECRET: "signe des liens de partage en local, aucun appel sortant",
  OPPOSITION_JETON_SECRET: "signe des jetons d'opposition en local, aucun appel sortant",
  ANTHROPIC_KEY_ORDER_CONTENT_GEN:
    "ordre de rotation des clés (ANTHROPIC_API_KEY* refusées), pas une clé",
  VOYAGE_EMBEDDINGS_MAX_TOKENS_PER_DAY: "plafond numérique, pas un jeton",
  KB_INGEST_SECRET: "signature HMAC d'une route interne de ce même serveur",
  BACKUP_INGEST_SECRET: "signature HMAC d'une route interne de ce même serveur",
  PII_ENCRYPTION_KEY: "chiffrement local, aucun appel sortant",
  PII_ENCRYPTION_KEYS_LECTURE: "chiffrement local, aucun appel sortant",
  PII_EMPREINTE_SECRET: "empreinte locale, aucun appel sortant",
  CLOUDFLARE_ANALYTICS_TOKEN: "lecture seule de statistiques, éteinte sans son drapeau",
};

describe("exhaustivité : chaque variable d'envoi de src/env.ts est classée", () => {
  const env = readFileSync(resolve(__dirname, "../../../src/env.ts"), "utf8");
  const serveur = env.slice(0, env.indexOf("runtimeEnv"));
  const noms = [...serveur.matchAll(/^\s{4}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1] as string);
  const concernes = [
    ...new Set(noms.filter((n) => /(TOKEN|KEY|SECRET|API_URL|WEBHOOK|SMTP)/.test(n))),
  ];

  it("lit bien le schéma (garde contre une extraction qui ne trouverait plus rien)", () => {
    expect(concernes.length).toBeGreaterThan(40);
    expect(concernes).toContain("SMTP_PASS");
  });

  it("n'a aucune variable ni absente des deux listes, ni dans les deux à la fois", () => {
    const refusees = new Set<string>(SECRETS_REELS);
    const manquantes = concernes.filter((n) => !refusees.has(n) && !(n in SANS_ENVOI));
    expect(
      manquantes,
      `à classer dans SECRETS_REELS ou SANS_ENVOI : ${manquantes.join(", ")}`,
    ).toEqual([]);
    const doubles = Object.keys(SANS_ENVOI).filter((n) => refusees.has(n));
    expect(doubles).toEqual([]);
  });

  it("ne garde pas de variable disparue de src/env.ts dans SANS_ENVOI ni SECRETS_REELS", () => {
    const connues = new Set(noms);
    expect(Object.keys(SANS_ENVOI).filter((n) => !connues.has(n))).toEqual([]);
    expect(SECRETS_REELS.filter((n) => !connues.has(n))).toEqual([]);
  });

  it("donne une raison à chaque variable « sans envoi »", () => {
    for (const [nom, raison] of Object.entries(SANS_ENVOI)) {
      expect(raison.length, nom).toBeGreaterThan(10);
    }
  });
});

describe("docker-compose : Mailpit, version exacte", () => {
  const compose = readFileSync(resolve(__dirname, "../../../docker/docker-compose.yml"), "utf8");
  it("n'a plus de Mailhog", () => {
    expect(compose).not.toMatch(/mailhog/i);
  });
  it("porte axllent/mailpit en version exacte, SMTP 1025 et web 8025", () => {
    expect(compose).toMatch(/image: axllent\/mailpit:v\d+\.\d+\.\d+\s/);
    expect(compose).not.toMatch(/mailpit:(latest|v\d+\s)/);
    expect(compose).toMatch(/:1025"/);
    expect(compose).toMatch(/8025:8025/);
  });
});
