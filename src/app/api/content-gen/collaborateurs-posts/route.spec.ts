// @vitest-environment node
//
// `POST /api/content-gen/collaborateurs-posts` (G6) — signature, interrupteur, corps, liens,
// clé inconnue, idempotence, un état ne recule jamais.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import { NextRequest } from "next/server";

interface Ligne {
  memberId: string;
  cleStudio: string;
  reseau: string;
  etat: string;
  prevuLe?: Date;
  publieLe?: Date;
  lienPublic?: string;
}

const { etat } = vi.hoisted(() => ({
  etat: {
    interrupteur: true,
    membres: [] as Array<{ id: string }>,
    lignes: new Map<string, Record<string, unknown>>(),
    lectures: 0,
    panne: null as Error | null,
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: {
      findMany: async () => {
        etat.lectures++;
        if (etat.panne) throw etat.panne;
        return etat.membres;
      },
    },
    teamPagePost: {
      findUnique: async ({ where }: { where: { cleStudio: string } }) =>
        etat.lignes.get(where.cleStudio) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        etat.lignes.set(data.cleStudio as string, { ...data });
        return data;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { cleStudio: string; etat: string };
        data: Record<string, unknown>;
      }) => {
        const l = etat.lignes.get(where.cleStudio);
        if (!l || l.etat !== where.etat) return { count: 0 };
        etat.lignes.set(where.cleStudio, { ...l, ...data });
        return { count: 1 };
      },
    },
  },
}));

vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => etat.interrupteur,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
}));

import { POST } from "./route";
import { signerRequete } from "@/server/videos/signature";
import { cleStudio } from "@/server/content-gen/pages-collaborateurs/liste-studio";

const SECRET = "g".repeat(40);
const CHEMIN = "/api/content-gen/collaborateurs-posts";
const T0 = 1_800_000_000;
const ID = "11111111-1111-4111-8111-111111111111";
const CLE = cleStudio(ID);

function post(over: Record<string, unknown> = {}): Record<string, unknown> {
  return { cle: CLE, reseau: "linkedin", cleStudio: "post-1", etat: "programme", ...over };
}

function appel(
  corps: unknown,
  opt: { secret?: string; sansEntetes?: boolean; brut?: string; type?: string } = {},
): Promise<Response> {
  const texte = opt.brut ?? JSON.stringify(corps);
  const horodatage = String(T0);
  const nonce = crypto.randomBytes(16).toString("hex");
  const signature = signerRequete({
    secret: opt.secret ?? SECRET,
    horodatage,
    nonce,
    methode: "POST",
    chemin: CHEMIN,
    corps: texte,
  });
  const entetes: Record<string, string> = {
    "content-type": opt.type ?? "application/json",
    ...(opt.sansEntetes
      ? {}
      : {
          "x-axion-horodatage": horodatage,
          "x-axion-nonce": nonce,
          "x-axion-signature": signature,
        }),
  };
  return POST(
    new NextRequest(`http://localhost${CHEMIN}`, { method: "POST", headers: entetes, body: texte }),
  );
}

const envoi = (...posts: Array<Record<string, unknown>>) => ({ schemaVersion: 1, posts });
const ligne = (cle = "post-1") => etat.lignes.get(cle) as unknown as Ligne;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0 * 1000);
  etat.interrupteur = true;
  etat.membres = [{ id: ID }];
  etat.lignes = new Map();
  etat.lectures = 0;
  etat.panne = null;
  process.env.GUIDES_RESEAU_HMAC_SECRET = SECRET;
  process.env.DATABASE_URL = "postgresql://u:p@db.example.test:5432/x";
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("signature, interrupteur, corps", () => {
  it("sans en-têtes : 400, rien lu", async () => {
    expect((await appel(envoi(post()), { sansEntetes: true })).status).toBe(400);
    expect(etat.lectures).toBe(0);
  });

  it("signature fausse : 401, rien écrit", async () => {
    expect((await appel(envoi(post()), { secret: "z".repeat(40) })).status).toBe(401);
    expect(etat.lignes.size).toBe(0);
  });

  it("contenu non JSON : 415", async () => {
    expect((await appel(envoi(post()), { type: "text/plain" })).status).toBe(415);
  });

  it("corps de plus de 64 000 octets : 413", async () => {
    const r = await appel(null, {
      brut: JSON.stringify({ schemaVersion: 1, posts: [], x: "a".repeat(65_000) }),
    });
    expect(r.status).toBe(413);
  });

  it("signée mais interrupteur éteint : 503 reception_eteinte, rien lu ni écrit", async () => {
    etat.interrupteur = false;
    const r = await appel(envoi(post()));
    expect(r.status).toBe(503);
    expect((await r.json()).erreur).toBe("reception_eteinte");
    expect(etat.lectures).toBe(0);
    expect(etat.lignes.size).toBe(0);
  });

  it.each([
    ["JSON illisible", { brut: "{pas du json" }],
    ["version inconnue", { corps: { schemaVersion: 2, posts: [] } }],
    ["champ en trop (texte de post)", { corps: envoi(post({ texte: "bonjour" })) }],
    ["état inconnu", { corps: envoi(post({ etat: "supprime" })) }],
    ["réseau inconnu", { corps: envoi(post({ reseau: "tiktok" })) }],
    ["clé mal formée", { corps: envoi(post({ cle: "ABC" })) }],
    ["plus de 100 posts", { corps: envoi(...Array.from({ length: 101 }, () => post())) }],
  ])("corps invalide (%s) : 400 corps_invalide, rien écrit", async (_n, o) => {
    const { corps, brut } = o as { corps?: unknown; brut?: string };
    const r = await appel(corps, brut === undefined ? {} : { brut });
    expect(r.status).toBe(400);
    expect((await r.json()).erreur).toBe("corps_invalide");
    expect(etat.lignes.size).toBe(0);
  });
});

describe("liens publics", () => {
  it.each([
    "https://www.linkedin.com/feed/update/urn:li:share:1",
    "https://instagram.com/p/abc",
    "https://fr.facebook.com/x/posts/1",
  ])("admis : %s", async (lien) => {
    const r = await appel(envoi(post({ etat: "publie", lienPublic: lien })));
    expect(r.status).toBe(200);
    expect(ligne().lienPublic).toBe(lien);
  });

  it.each([
    "https://exemple.test/p/1",
    "http://www.linkedin.com/p/1",
    "https://linkedin.com.exemple.test/p/1",
    "https://evil-linkedin.com/p/1",
    "https://user:mdp@linkedin.com/p/1",
    "javascript:alert(1)",
    "pas un lien",
    `https://linkedin.com/${"a".repeat(500)}`,
  ])("refusé : %s", async (lien) => {
    const r = await appel(envoi(post({ lienPublic: lien })));
    expect(r.status).toBe(400);
    expect(etat.lignes.size).toBe(0);
  });
});

describe("écriture", () => {
  it("clé inconnue : ignorée et comptée, rien écrit", async () => {
    const r = await appel(envoi(post({ cle: "0123456789abcdef" })));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ recu: 0, ignores: 1 });
    expect(etat.lignes.size).toBe(0);
  });

  it("clé connue : une ligne rattachée à la fiche, réponse { recu, ignores }", async () => {
    const r = await appel(
      envoi(
        post({ prevuLe: "2026-12-10T08:00:00.000Z" }),
        post({ cle: "0123456789abcdef", cleStudio: "post-2" }),
      ),
    );
    expect(await r.json()).toEqual({ recu: 1, ignores: 1 });
    expect(ligne()).toMatchObject({ memberId: ID, reseau: "linkedin", etat: "programme" });
    expect(ligne().prevuLe).toEqual(new Date("2026-12-10T08:00:00.000Z"));
  });

  it("deux envois identiques : une seule ligne", async () => {
    await appel(envoi(post()));
    const r = await appel(envoi(post()));
    expect(r.status).toBe(200);
    expect(etat.lignes.size).toBe(1);
  });

  it("jamais de recul : publie puis rejeu programme => reste publie, compté ignoré", async () => {
    await appel(envoi(post({ etat: "publie", lienPublic: "https://linkedin.com/p/1" })));
    const r = await appel(envoi(post({ etat: "programme" })));
    expect(await r.json()).toEqual({ recu: 0, ignores: 1 });
    expect(ligne().etat).toBe("publie");
    expect(ligne().lienPublic).toBe("https://linkedin.com/p/1");
  });

  it("avance : a_valider, programme, publie, retire_studio", async () => {
    for (const e of ["a_valider", "programme", "publie", "retire_studio"]) {
      expect(await (await appel(envoi(post({ etat: e })))).json()).toEqual({ recu: 1, ignores: 0 });
    }
    expect(ligne().etat).toBe("retire_studio");
    expect(await (await appel(envoi(post({ etat: "publie" })))).json()).toEqual({
      recu: 0,
      ignores: 1,
    });
  });

  it("archive et echec : admis depuis a_valider ou programme seulement", async () => {
    await appel(
      envoi(post({ etat: "a_valider" }), post({ cleStudio: "post-2", etat: "programme" })),
    );
    await appel(envoi(post({ etat: "archive" }), post({ cleStudio: "post-2", etat: "echec" })));
    expect(ligne("post-1").etat).toBe("archive");
    expect(ligne("post-2").etat).toBe("echec");

    await appel(envoi(post({ cleStudio: "post-3", etat: "publie" })));
    const r = await appel(envoi(post({ cleStudio: "post-3", etat: "echec" })));
    expect(await r.json()).toEqual({ recu: 0, ignores: 1 });
    expect(ligne("post-3").etat).toBe("publie");
  });

  it("un cleStudio déjà rattaché à une autre fiche : ignoré", async () => {
    etat.lignes.set("post-1", { memberId: "autre", cleStudio: "post-1", etat: "programme" });
    const r = await appel(envoi(post({ etat: "publie" })));
    expect(await r.json()).toEqual({ recu: 0, ignores: 1 });
    expect(ligne().etat).toBe("programme");
  });

  it("base en panne : 503 à renvoyer plus tard, sans nom ni message", async () => {
    etat.panne = Object.assign(new Error("relation absente"), { code: "P2021" });
    const r = await appel(envoi(post()));
    expect(r.status).toBe(503);
    const texte = await r.text();
    expect(JSON.parse(texte).erreur).toBe("ecriture_impossible");
    expect(texte).not.toContain("relation absente");
  });
});
