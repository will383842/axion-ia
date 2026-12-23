// @vitest-environment node
// L2 — fabrique : corps v1 (inchangé) ou v2 « livre », derrière GUIDES_FORMAT_LIVRE_ENABLED. Base en mémoire, rendu réel du livre.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";

type Ligne = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const etat = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  depots: 0,
  objets: new Map<string, number>(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    guideReseauVersion: {
      findFirst: async () => null,
      findUnique: async () => null,
      create: async ({ data }: Ligne) => {
        const l = { id: `id-${etat.lignes.length + 1}`, modifieLe: new Date(), ...data };
        etat.lignes.push(l);
        return { id: l.id };
      },
      updateMany: async ({ where, data }: Ligne) => {
        const l = etat.lignes.find((x) => x.id === where.id);
        if (!l) return { count: 0 };
        Object.assign(l, data);
        return { count: 1 };
      },
    },
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("../stockage-guides", () => ({
  ouvrirStockage: () => ({
    mode: "volume",
    deposer: async (cle: string, c: Buffer) => {
      etat.depots++;
      etat.objets.set(cle, c.length);
    },
    taille: async (cle: string) => etat.objets.get(cle) ?? null,
  }),
}));

import { POST } from "@/app/api/interne/guides-reseau/contenu/route";
import { empreinteTexte } from "../fabrique-pdf";
import { empreinteLivre, type ContenuLivre } from "../contenu-livre";
import { signerRequete } from "@/server/videos/signature";

const SECRET = "s".repeat(40);
const CH = "/api/interne/guides-reseau/contenu";
const fixture = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "guide-livre-v2.json"), "utf8"),
) as { contenu: ContenuLivre };

const v1 = () => {
  const c = {
    code: "gde-essai-01",
    version: 1,
    titre: "Mon guide pratique",
    sections: [{ titre: "Partie", paragraphes: ["Un paragraphe simple."], puces: [] as string[] }],
  };
  return { ...c, sha256Texte: empreinteTexte(c) };
};
const v2 = (livre: ContenuLivre = fixture.contenu, version = 1) => ({
  schema: 2,
  code: "gde-livre-essai-01",
  version,
  sha256Texte: empreinteLivre(livre),
  contenu: livre,
});
const clone = (): ContenuLivre => JSON.parse(JSON.stringify(fixture.contenu)) as ContenuLivre;

function envoyer(b: unknown, brut?: string) {
  const texte = brut ?? JSON.stringify(b);
  const nonce = crypto.randomBytes(16).toString("hex");
  const horodatage = String(Math.floor(Date.now() / 1000));
  return POST(
    new NextRequest(`http://localhost${CH}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-axion-horodatage": horodatage,
        "x-axion-nonce": nonce,
        "x-axion-signature": signerRequete({
          secret: SECRET,
          horodatage,
          nonce,
          methode: "POST",
          chemin: CH,
          corps: texte,
        }),
      },
      body: texte,
    }),
  );
}
const json = async (r: Response) => (await r.json()) as Ligne;

beforeEach(() => {
  etat.lignes = [];
  etat.depots = 0;
  etat.objets = new Map();
  vi.stubEnv("GUIDES_RESEAU_FABRIQUE_ENABLED", "true");
  vi.stubEnv("GUIDES_RESEAU_HMAC_SECRET", SECRET);
  vi.stubEnv("GUIDES_RESEAU_STOCKAGE", "volume");
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example.test:5432/x");
  vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("L2 — corps v1 inchangé", () => {
  it("v1 accepté interrupteur éteint, et allumé", async () => {
    expect((await envoyer(v1())).status).toBe(201);
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    etat.lignes = [];
    expect((await envoyer(v1())).status).toBe(201);
    expect(etat.depots).toBe(2);
  });
});

describe("L2 — corps v2 derrière GUIDES_FORMAT_LIVRE_ENABLED", () => {
  it("éteint (absent, false, TRUE) : refus 422 clair, rien écrit", async () => {
    for (const v of ["", "false", "TRUE"]) {
      vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", v);
      const r = await envoyer(v2());
      expect(r.status).toBe(422);
      expect((await json(r)).erreur).toBe("format_livre_desactive");
    }
    expect(etat.lignes).toHaveLength(0);
    expect(etat.depots).toBe(0);
  });

  it("allumé : accepté, PDF produit et rangé", async () => {
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    const r = await envoyer(v2());
    expect(r.status).toBe(201);
    const c = await json(r);
    expect(c.ok).toBe(true);
    expect(c.pages).toBeGreaterThan(1);
    expect(c.tailleOctets).toBeGreaterThan(5000);
    expect(etat.depots).toBe(1);
    expect(etat.lignes[0]?.statut).toBe("pret");
    expect(etat.lignes[0]?.titre).toBe(fixture.contenu.titre);
  }, 60_000);

  it("total > 60 000 caractères : 400", async () => {
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    const l = clone();
    for (const ch of l.chapitres) ch.paragraphes = ch.paragraphes.map(() => "a".repeat(900));
    l.chapitres = l.chapitres.slice(0, 7);
    while (l.chapitres.length < 7) l.chapitres.push(structuredClone(l.chapitres[0]!));
    for (const c of l.chapitres) c.paragraphes = Array.from({ length: 8 }, () => "a".repeat(900));
    const r = await envoyer(v2(l));
    expect(r.status).toBe(400);
    expect((await json(r)).erreur).toBe("total_trop_long");
  });

  it("mot interdit dans un champ v2 : refus", async () => {
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    const l = clone();
    l.faq[0]!.reponse = "Aucun gain garanti ne vous est promis ici.";
    const r = await envoyer(v2(l));
    expect(r.status).toBe(422);
    expect((await json(r)).erreur).toBe("texte_refuse");
  });

  it("pourcentage dans chiffres[].valeur : accepté", async () => {
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    const l = clone();
    l.chiffres = [
      {
        ref: "etude-1",
        valeur: "42 %",
        libelle: "Part des petites entreprises qui testent un assistant",
        source: "Étude publique",
        url: "https://example.org/etude",
        datePublication: "2026-01-15",
      },
    ];
    const r = await envoyer(v2(l));
    expect(r.status).toBe(201);
  }, 60_000);

  it("corps > 160 Ko : 413", async () => {
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    expect((await envoyer(null, "a".repeat(160 * 1024 + 1))).status).toBe(413);
  });

  it("64 Ko + 1, interrupteur allumé : pas 413", async () => {
    vi.stubEnv("GUIDES_FORMAT_LIVRE_ENABLED", "true");
    expect((await envoyer(null, "a".repeat(64 * 1024 + 1))).status).not.toBe(413);
  });
});
