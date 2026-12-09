/**
 * Le bac à sable des parcours apporteurs ne peut rien envoyer de réel (lot B1, P1-04).
 *
 * `verifierAucunMessageReel(env)` est appelée à l'armement quand APPORTEUR_BAC_A_SABLE=1 : elle REFUSE
 * (exception) si un relais SMTP non local, un jeton réel (ZeptoMail, Calendly, DocuSeal, CRM), une base
 * non locale ou de non-test, ou un destinataire hors @exemple.invalid est présent. Un seul cas est accepté :
 * tout local, tout fictif.
 * Le fichier de composition Docker utilise Mailpit (version exacte), plus Mailhog.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { verifierAucunMessageReel } from "../../e2e/apporteurs-ui/outillage/bac-a-sable";

type Env = Record<string, string | undefined>;

const BASE_SAINE: Env = {
  APPORTEUR_BAC_A_SABLE: "1",
  SMTP_HOST: "localhost",
  DATABASE_URL: "postgresql://axion:x@localhost:5432/axion_e2e?schema=public",
};
const LOCAL_OK = ["@exemple.invalid"];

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
    ["ZOHO_MAIL_CLIENT_SECRET"],
    ["CALENDLY_API_TOKEN"],
    ["DOCUSEAL_API_KEY"],
    ["DOCUSEAL_WEBHOOK_SECRET"],
    ["SITE_SYNC_HMAC_SECRET"],
    ["SMTP_PASS"],
  ])("refuse la présence de %s", (nom) => {
    expect(() => verifierAucunMessageReel(avec({ [nom]: "valeur-reelle-0123456789" }))).toThrow(
      new RegExp(nom),
    );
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
    expect(LOCAL_OK).toHaveLength(1);
  });
});

describe("armement du bac à sable", () => {
  const source = readFileSync(
    resolve(__dirname, "../../e2e/apporteurs-ui/outillage/bac-a-sable.ts"),
    "utf8",
  );
  it("appelle la vérification quand APPORTEUR_BAC_A_SABLE vaut 1", () => {
    expect(source).toMatch(/verifierAucunMessageReel\(process\.env\)/);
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
