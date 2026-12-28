// Le client Zoho Mail (2026-09-27) : configuration facultative, jeton
// rafraîchi, compte et boîte de réception découverts, pagination bornée par la
// date, identifiants géants préservés, en-têtes normalisés. `fetch` DOUBLÉ :
// aucun appel réseau.

import { describe, expect, it, vi } from "vitest";

import {
  creerClientZohoMail,
  lireConfigZohoMail,
  MESSAGES_MAX_ENVOYES,
  type ConfigZohoMail,
} from "../client";

const CONFIG: ConfigZohoMail = {
  clientId: "id",
  clientSecret: "secret",
  refreshToken: "rafraichir",
  accountId: null,
  dc: "eu",
};

function reponse(corps: unknown, statut = 200): Response {
  const texte = typeof corps === "string" ? corps : JSON.stringify(corps);
  return new Response(texte, { status: statut, headers: { "Content-Type": "application/json" } });
}

function ligneMessage(id: string, recu: number, from = "camille@exemple.fr") {
  return `{"messageId":"${id}","folderId":"900","fromAddress":"${from}","subject":"Re: x","summary":"ok","receivedTime":"${recu}"}`;
}

describe("la configuration", () => {
  it("🔴 une variable obligatoire absente : `null`, le relevé reste inerte", () => {
    expect(lireConfigZohoMail({})).toBeNull();
    expect(
      lireConfigZohoMail({ ZOHO_MAIL_CLIENT_ID: "a", ZOHO_MAIL_CLIENT_SECRET: "b" }),
    ).toBeNull();
    expect(
      lireConfigZohoMail({
        ZOHO_MAIL_CLIENT_ID: "a",
        ZOHO_MAIL_CLIENT_SECRET: "b",
        ZOHO_MAIL_REFRESH_TOKEN: "   ",
      }),
    ).toBeNull();
  });

  it("le centre de données vaut `eu` par défaut ; un centre inconnu rend le module inerte", () => {
    const base = {
      ZOHO_MAIL_CLIENT_ID: "a",
      ZOHO_MAIL_CLIENT_SECRET: "b",
      ZOHO_MAIL_REFRESH_TOKEN: "c",
    };
    expect(lireConfigZohoMail(base)).toEqual({
      clientId: "a",
      clientSecret: "b",
      refreshToken: "c",
      accountId: null,
      dc: "eu",
    });
    expect(
      lireConfigZohoMail({ ...base, ZOHO_MAIL_DC: "COM", ZOHO_MAIL_ACCOUNT_ID: "42" }),
    ).toMatchObject({
      dc: "com",
      accountId: "42",
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(lireConfigZohoMail({ ...base, ZOHO_MAIL_DC: "evil.example" })).toBeNull();
  });
});

describe("la lecture", () => {
  it("🔴 rafraîchit le jeton, découvre compte et boîte, s'arrête à la date demandée", async () => {
    const depuis = new Date(1_000_000);
    const appels: string[] = [];
    const fetchDouble = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      appels.push(`${init?.method ?? "GET"} ${u}`);
      if (u.startsWith("https://accounts.zoho.eu/oauth/v2/token")) {
        expect(String(init?.body)).toContain("grant_type=refresh_token");
        return reponse({ access_token: "jeton", expires_in: 3600 });
      }
      expect((init?.headers as Record<string, string>)["Authorization"]).toBe(
        "Zoho-oauthtoken jeton",
      );
      if (u === "https://mail.zoho.eu/api/accounts") {
        return reponse({ data: [{ accountId: "2560636000000008002" }] });
      }
      if (u.endsWith("/folders")) {
        return reponse({
          data: [
            { folderId: "800", folderType: "Sent" },
            { folderId: "900", folderType: "Inbox" },
          ],
        });
      }
      if (u.includes("/messages/view")) {
        expect(new URL(u).searchParams.get("folderId")).toBe("900");
        // Du plus récent au plus ancien ; le dernier est AVANT `depuis`.
        return reponse(
          `{"data":[${ligneMessage("1709887058769100001", 3_000_000)},${ligneMessage("2", 2_000_000)},${ligneMessage("3", 500_000)}]}`,
        );
      }
      throw new Error(`appel inattendu : ${u}`);
    });

    const client = creerClientZohoMail(CONFIG, fetchDouble as unknown as typeof fetch);
    const r = await client.listerMessagesRecus(depuis);

    expect(r.complet).toBe(true);
    expect(r.messages.map((m) => m.messageId)).toEqual(["1709887058769100001", "2"]);
    expect(r.messages[0]!.receivedAt.getTime()).toBe(3_000_000);
    // Aucune route vers le CORPS ni vers une pièce jointe.
    expect(appels.some((a) => /\/content|\/attachments/.test(a))).toBe(false);
    // Le jeton est gardé : un seul rafraîchissement pour quatre appels.
    expect(appels.filter((a) => a.includes("/oauth/v2/token"))).toHaveLength(1);
  });

  it("un identifiant rendu en NOMBRE géant garde tous ses chiffres", async () => {
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders"))
        return reponse({ data: [{ folderId: "9", folderType: "Inbox" }] });
      return reponse(
        '{"data":[{"messageId":1709887058769100001,"folderId":9,"fromAddress":"a@b.fr","subject":"s","summary":"","receivedTime":5000}]}',
      );
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesRecus(new Date(0));
    expect(r.messages[0]!.messageId).toBe("1709887058769100001");
  });

  it("🔴 un jeton refusé en 200 `{ error }` lève : le relevé l'attrape et n'avance pas", async () => {
    const fetchDouble = vi.fn(async () => reponse({ error: "invalid_code" }));
    const client = creerClientZohoMail(CONFIG, fetchDouble as unknown as typeof fetch);
    await expect(client.listerMessagesRecus(new Date(0))).rejects.toThrow(/invalid_code/);
  });

  it("lit les en-têtes en JSON et les rend en minuscules", async () => {
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      expect(u).toContain("/api/accounts/42/folders/900/messages/77/header?raw=false");
      return reponse({
        data: { headerContent: { "Auto-Submitted": ["auto-replied"], "Message-Id": ["<m@x>"] } },
      });
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    expect(await client.lireEntetes("900", "77")).toEqual({
      "auto-submitted": ["auto-replied"],
      "message-id": ["<m@x>"],
    });
  });
});

describe("🔴 le dossier « Envoyés » (2026-12) : lecture seule, mêmes portées", () => {
  it("trouve le dossier `Sent` (casse indifférente), lit `toAddress`/`ccAddress`, s'arrête à la date, ne fait que des GET", async () => {
    const methodes: string[] = [];
    const dossiersLus: string[] = [];
    const fetchDouble = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      methodes.push(init?.method ?? "GET");
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) {
        return reponse({
          data: [
            { folderId: "900", folderType: "INBOX" },
            { folderId: "800", folderType: "SENT" },
          ],
        });
      }
      dossiersLus.push(new URL(u).searchParams.get("folderId") ?? "");
      return reponse(
        '{"data":[' +
          '{"messageId":"1","folderId":"800","fromAddress":"contact@axion-ia.com","toAddress":"&quot;A&quot; &lt;a@b.fr&gt;","ccAddress":"c@d.fr","subject":"s","summary":"x","sentDateInGMT":"3000000","receivedTime":"1"},' +
          '{"messageId":"2","folderId":"800","fromAddress":"contact@axion-ia.com","toAddress":"z@b.fr","subject":"vieux","summary":"","sentDateInGMT":"10"}' +
          "]}",
      );
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesEnvoyes(new Date(1_000_000));
    expect(dossiersLus).toEqual(["800"]);
    expect(r.complet).toBe(true);
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({
      messageId: "1",
      toAddress: "&quot;A&quot; &lt;a@b.fr&gt;",
      ccAddress: "c@d.fr",
      accountId: "42",
    });
    expect(r.messages[0]!.receivedAt.getTime()).toBe(3_000_000);
    // Le POST du jeton est le seul appel qui n'est pas un GET.
    expect(methodes.filter((m) => m !== "GET")).toEqual(["POST"]);
  });

  it("pagine : une page pleine appelle la suivante", async () => {
    let pages = 0;
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) return reponse({ data: [{ folderId: "8", folderType: "Sent" }] });
      pages += 1;
      const n = pages === 1 ? 200 : 1;
      const lignes = Array.from(
        { length: n },
        (_, i) =>
          `{"messageId":"${pages}-${i}","folderId":"8","fromAddress":"x","toAddress":"a@b.fr","subject":"s","summary":"","sentDateInGMT":"9000000"}`,
      );
      return reponse(`{"data":[${lignes.join(",")}]}`);
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesEnvoyes(new Date(0));
    expect(pages).toBe(2);
    expect(r.messages).toHaveLength(201);
  });

  it("🔴 Envoyés : rendus du plus ancien au plus récent, coupés aux 2 000 plus anciens, `complet: false`", async () => {
    const total = 2500;
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) return reponse({ data: [{ folderId: "8", folderType: "Sent" }] });
      const p = new URL(u).searchParams;
      const debut = Number(p.get("start")) - 1;
      const n = Math.max(0, Math.min(Number(p.get("limit")), total - debut));
      // Dossier du plus récent (rang 0) au plus ancien.
      const lignes = Array.from({ length: n }, (_, i) => {
        const age = debut + i;
        return `{"messageId":"m${total - age}","folderId":"8","fromAddress":"x","toAddress":"a@b.fr","subject":"s","summary":"","sentDateInGMT":"${(total - age) * 1000}"}`;
      });
      return reponse(`{"data":[${lignes.join(",")}]}`);
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesEnvoyes(new Date(0));
    expect(r.complet).toBe(false);
    expect(r.messages).toHaveLength(2000);
    expect(r.messages[0]!.messageId).toBe("m1");
    expect(r.messages[1999]!.messageId).toBe("m2000");
  });

  it("🔴 Envoyés : plus de 10 000 messages dans la fenêtre — les plus anciens sont rendus, aucun perdu", async () => {
    const total = 12_000;
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) return reponse({ data: [{ folderId: "8", folderType: "Sent" }] });
      const p = new URL(u).searchParams;
      const debut = Number(p.get("start")) - 1;
      const n = Math.max(0, Math.min(Number(p.get("limit")), total - debut));
      const lignes = Array.from({ length: n }, (_, i) => {
        const age = debut + i;
        return `{"messageId":"m${total - age}","folderId":"8","fromAddress":"x","toAddress":"a@b.fr","subject":"s","summary":"","sentDateInGMT":"${(total - age) * 1000}"}`;
      });
      return reponse(`{"data":[${lignes.join(",")}]}`);
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesEnvoyes(new Date(0));
    expect(r.complet).toBe(false);
    expect(r.messages).toHaveLength(2000);
    // Le plus ancien message de la fenêtre (rang 12 000) est bien rendu en premier.
    expect(r.messages[0]!.messageId).toBe("m1");
    expect(r.messages[1999]!.messageId).toBe("m2000");
    // Pas de 190 (pages de 200 qui se chevauchent de 10) : 63 pages pleines et une page courte qui clôt la lecture.
    expect(
      fetchDouble.mock.calls.filter(([u]) => String(u).includes("/messages/view")),
    ).toHaveLength(64);
  });

  it("🔴 Envoyés : un message supprimé PENDANT la lecture décale les rangs — aucun message n'est perdu", async () => {
    const total = 500;
    let dossier = Array.from({ length: total }, (_, i) => total - i); // du plus récent au plus ancien
    let appels = 0;
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) return reponse({ data: [{ folderId: "8", folderType: "Sent" }] });
      const p = new URL(u).searchParams;
      const debut = Number(p.get("start")) - 1;
      const page = dossier.slice(debut, debut + Number(p.get("limit")));
      appels += 1;
      // Après la 1re page, 5 messages DÉJÀ lus (les plus récents) sont supprimés : tous les rangs reculent.
      if (appels === 1) dossier = dossier.filter((n) => n < total - 4);
      const lignes = page.map(
        (n) =>
          `{"messageId":"m${n}","folderId":"8","fromAddress":"x","toAddress":"a@b.fr","subject":"s","summary":"","sentDateInGMT":"${n * 1000}"}`,
      );
      return reponse(`{"data":[${lignes.join(",")}]}`);
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesEnvoyes(new Date(0));
    const ids = r.messages.map((m) => m.messageId);
    expect(new Set(ids).size).toBe(ids.length); // dédoublonné
    // Tous les messages encore présents sont rendus (rien de sauté entre deux pages).
    for (let n = 1; n <= total - 5; n++) expect(ids).toContain(`m${n}`);
  });

  it("`listerMessagesRecus` lit toujours la boîte de réception (non-régression)", async () => {
    const lus: string[] = [];
    const fetchDouble = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) {
        return reponse({
          data: [
            { folderId: "800", folderType: "Sent" },
            { folderId: "900", folderType: "Inbox" },
          ],
        });
      }
      lus.push(new URL(u).searchParams.get("folderId") ?? "");
      return reponse({ data: [] });
    });
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    await client.listerMessagesRecus(new Date(0));
    expect(lus).toEqual(["900"]);
  });
});

describe("🔴 la réception en `plusAnciensDabord` (L5b3, boîtes denses)", () => {
  // Boîte simulée de `total` messages, du plus récent (rang 0) au plus ancien ; le message de rang r
  // a l'heure `heureDe(r)`. Zoho rend `limit` lignes à partir de `start` (rang start - 1).
  function boite(total: number, heureDe: (rang: number) => number) {
    return vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders"))
        return reponse({ data: [{ folderId: "900", folderType: "Inbox" }] });
      const q = new URL(u).searchParams;
      const debut = Number(q.get("start")) - 1;
      const limite = Number(q.get("limit"));
      const lignes: string[] = [];
      for (let r = debut; r < Math.min(total, debut + limite); r++) {
        lignes.push(ligneMessage(`m${r}`, heureDe(r)));
      }
      return reponse(`{"data":[${lignes.join(",")}]}`);
    });
  }

  it("rend la fenêtre du plus ancien au plus récent, coupée aux 2 000 plus anciens", async () => {
    const total = 2_100;
    const fetchDouble = boite(total, (r) => 10_000_000 + (total - r) * 1000);
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesRecus(new Date(0), { plusAnciensDabord: true });
    expect(r.complet).toBe(false);
    expect(r.messages).toHaveLength(MESSAGES_MAX_ENVOYES);
    const heures = r.messages.map((m) => m.receivedAt.getTime());
    expect(heures).toEqual([...heures].sort((a, b) => a - b));
    // Les 100 plus récents (rangs 0 à 99) sont écartés : le plus ancien lu est le rang 2 099.
    expect(r.messages[0]!.messageId).toBe("m2099");
    expect(r.messages.some((m) => m.messageId === "m0")).toBe(false);
  });

  it("une fenêtre de moins de 2 000 messages est rendue entière, `complet: true`, du plus ancien au plus récent", async () => {
    const total = 450;
    const fetchDouble = boite(total, (r) => 10_000_000 + (total - r) * 1000);
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesRecus(new Date(0), { plusAnciensDabord: true });
    expect(r.complet).toBe(true);
    expect(r.messages).toHaveLength(total);
    expect(r.messages[0]!.messageId).toBe("m449");
    expect(r.messages.at(-1)!.messageId).toBe("m0");
  });

  it("🔴 au-delà du garde-fou de pages, l'appel LÈVE « trop dense » (jamais de fenêtre tronquée en silence)", async () => {
    const fetchDouble = boite(10_000_000, (r) => 10_000_000_000 - r * 1000);
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    await expect(
      client.listerMessagesRecus(new Date(0), { plusAnciensDabord: true }),
    ).rejects.toThrow(/trop dense/);
  });

  it("sans l'option, la réception garde la lecture d'avant (du plus récent, pages bornées)", async () => {
    const fetchDouble = boite(10_000_000, (r) => 10_000_000_000 - r * 1000);
    const client = creerClientZohoMail(
      { ...CONFIG, accountId: "42" },
      fetchDouble as unknown as typeof fetch,
    );
    const r = await client.listerMessagesRecus(new Date(0));
    expect(r.complet).toBe(false);
    expect(r.messages[0]!.messageId).toBe("m0");
  });
});

describe("e-mails non rangés (2026-12) : destinataires et nom affiché, Spam du plus ancien au plus récent", () => {
  const client = (type: string, lignes: string[]) =>
    creerClientZohoMail({ ...CONFIG, accountId: "42" }, (async (url: string | URL) => {
      const u = String(url);
      if (u.includes("/oauth/")) return reponse({ access_token: "j", expires_in: 3600 });
      if (u.endsWith("/folders")) return reponse({ data: [{ folderId: "900", folderType: type }] });
      return reponse(`{"data":[${lignes.join(",")}]}`);
    }) as unknown as typeof fetch);

  it("la réception rend `toAddress`, `ccAddress` et `sender` s'ils existent, sinon les omet", async () => {
    const avec = `{"messageId":"1","folderId":"900","fromAddress":"a@exemple.fr","sender":"Alice","toAddress":"dpo@axion-ia.com","ccAddress":"b@exemple.fr","subject":"s","summary":"","receivedTime":"3000000"}`;
    const { messages } = await client("Inbox", [
      avec,
      ligneMessage("2", 2_000_000),
    ]).listerMessagesRecus(new Date(1));
    expect(messages[0]).toMatchObject({
      sender: "Alice",
      toAddress: "dpo@axion-ia.com",
      ccAddress: "b@exemple.fr",
    });
    for (const cle of ["sender", "toAddress", "ccAddress"])
      expect(messages[1]).not.toHaveProperty(cle);
  });

  it("le Spam se lit du plus ancien au plus récent à la demande ; sans option, rien ne change", async () => {
    const c = client("Spam", [ligneMessage("2", 2_000_000), ligneMessage("1", 1_000_000)]);
    const ids = (r: { messages: readonly { messageId: string }[] }) =>
      r.messages.map((m) => m.messageId);
    expect(ids(await c.listerMessagesIndesirables(new Date(1)))).toEqual(["2", "1"]);
    expect(
      ids(await c.listerMessagesIndesirables(new Date(1), { plusAnciensDabord: true })),
    ).toEqual(["1", "2"]);
  });
});
