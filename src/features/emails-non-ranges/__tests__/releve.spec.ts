// Le relevé sans base ni réseau : arrêts, et requêtes Zoho en GET seulement. Le reste est vérifié sur un vrai
// Postgres (`tests/integration/emails-manuels/emails-non-ranges-releve.spec.ts`).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ appels: [] as string[], erreur: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_t, modele: string) =>
        modele === "$executeRaw"
          ? async () => 0 // le verrou du passage
          : modele === "$transaction"
            ? async (f: (tx: unknown) => Promise<unknown>) =>
                f((await import("@/lib/prisma")).prisma)
            : new Proxy(
                {},
                {
                  get: (_u, methode: string) => async () => {
                    h.appels.push(`${modele}.${methode}`);
                    if (h.erreur) throw h.erreur;
                    if (methode === "findMany") return [];
                    return methode.startsWith("find") ? null : {};
                  },
                },
              ),
    },
  ),
}));

import { creerClientZohoMail } from "@/server/zoho-mail/client";
import { modeReleve, passerEmailsNonRanges } from "../releve";

const MAINTENANT = new Date("2026-12-28T10:00:00Z");
const ECRITURES = /\.(create|update|upsert|delete)/;
const fauxClient = () => ({
  listerMessagesRecus: vi.fn(async () => ({ messages: [], complet: true })),
  listerMessagesIndesirables: vi.fn(async () => ({ messages: [], complet: true })),
  lireEntetes: vi.fn(async () => ({})),
  lireContenu: vi.fn(async () => ""),
});

beforeEach(() => {
  h.appels = [];
  h.erreur = null;
  vi.stubEnv("PII_ENCRYPTION_KEY", "ab".repeat(32));
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost/x");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("interrupteur", () => {
  it.each([undefined, "", "false", "TRUE", "1", " true", "Essai"])(
    "%o : éteint, zéro appel réseau et base",
    async (v) => {
      const client = fauxClient();
      const env = { EMAILS_NON_RANGES_ENABLED: v };
      expect(modeReleve(env)).toBe("eteint");
      expect(await passerEmailsNonRanges({ client, env, maintenant: MAINTENANT })).toMatchObject({
        suspendu: "eteint",
      });
      expect(h.appels).toEqual([]);
      for (const f of Object.values(client)) expect(f).not.toHaveBeenCalled();
    },
  );

  it("`true` et `essai` sont les deux seules valeurs actives", () => {
    expect(modeReleve({ EMAILS_NON_RANGES_ENABLED: "true" })).toBe("actif");
    expect(modeReleve({ EMAILS_NON_RANGES_ENABLED: "essai" })).toBe("essai");
  });
});

describe("arrêts : rien n'est écrit, le curseur ne bouge pas", () => {
  const env = { EMAILS_NON_RANGES_ENABLED: "true" };

  it("sans clé de chiffrement", async () => {
    vi.stubEnv("PII_ENCRYPTION_KEY", "");
    const client = fauxClient();
    expect(await passerEmailsNonRanges({ client, env })).toMatchObject({ suspendu: "cle-absente" });
    expect(client.listerMessagesRecus).not.toHaveBeenCalled();
    expect(h.appels).toEqual([]);
  });

  it.each(["P2021", "P2022"])("table ou colonne absente (%s)", async (code) => {
    h.erreur = { code };
    const client = fauxClient();
    expect(await passerEmailsNonRanges({ client, env })).toMatchObject({
      suspendu: "table-absente",
    });
    expect(client.listerMessagesRecus).not.toHaveBeenCalled();
    expect(h.appels.filter((a) => ECRITURES.test(a))).toEqual([]);
  });

  it("base du build", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await passerEmailsNonRanges({ client: fauxClient(), env })).toMatchObject({
      suspendu: "build",
    });
    expect(h.appels).toEqual([]);
  });

  it("variables Zoho absentes", async () => {
    for (const k of ["CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"])
      vi.stubEnv(`ZOHO_MAIL_${k}`, "");
    expect(await passerEmailsNonRanges({ env })).toMatchObject({ suspendu: "config-absente" });
  });
});

describe("Zoho : GET seulement, hors jeton ; jamais le corps ni une pièce jointe", () => {
  it.each(["true", "essai"])("mode %s", async (mode) => {
    const appels: Array<{ methode: string; url: string }> = [];
    const fetchDouble = async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      appels.push({ methode: init?.method ?? "GET", url: u });
      const rep = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
      if (u.includes("/oauth/")) return rep({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders"))
        return rep({
          data: [
            { folderId: "9", folderType: "Inbox" },
            { folderId: "8", folderType: "Spam" },
          ],
        });
      if (u.includes("/messages/view")) {
        const spam = u.includes("folderId=8");
        return rep({
          data: [
            {
              messageId: spam ? "s1" : "r1",
              fromAddress: "alice@exemple-fictif.fr",
              toAddress: "contact@axion-ia.com",
              subject: "Ma candidature",
              summary: "",
              receivedTime: String(Date.parse("2026-12-20T10:00:00Z")),
            },
          ],
        });
      }
      return rep({ data: { headerContent: {} } });
    };
    const client = creerClientZohoMail(
      { clientId: "a", clientSecret: "b", refreshToken: "c", accountId: "42", dc: "eu" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await passerEmailsNonRanges({
      client,
      env: { EMAILS_NON_RANGES_ENABLED: mode },
      maintenant: MAINTENANT,
    });
    expect(r.reception?.enregistres).toBe(1);
    expect(r.spam?.enregistres).toBe(1);
    const horsJeton = appels.filter((a) => !a.url.includes("/oauth/v2/token"));
    expect(horsJeton.length).toBeGreaterThanOrEqual(5);
    for (const a of horsJeton) {
      expect(a.methode).toBe("GET");
      expect(a.url).toMatch(/\/(folders|messages\/view\?.*|header\?raw=false)$/);
    }
    const ecritures = h.appels.filter((a) => ECRITURES.test(a));
    if (mode === "essai") expect(ecritures).toEqual([]);
    else expect(ecritures).toContain("emailNonRange.create");
  });
});
