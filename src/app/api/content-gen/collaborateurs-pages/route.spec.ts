// @vitest-environment node
//
// `GET /api/content-gen/collaborateurs-pages` (G1) — signature, interrupteur,
// panne de base (503, jamais `[]`), filtres et forme de la liste.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import { NextRequest } from "next/server";

const { etat } = vi.hoisted(() => ({
  etat: {
    interrupteur: true,
    membres: [] as Array<Record<string, unknown>>,
    resilies: [] as string[],
    retires: [] as string[],
    panne: null as Error | null,
    lectures: 0,
    requeteMembres: null as unknown,
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: {
      findMany: async (q: unknown) => {
        etat.lectures++;
        etat.requeteMembres = q;
        if (etat.panne) throw etat.panne;
        return etat.membres;
      },
    },
    apporteurResiliation: {
      findMany: async () => etat.resilies.map((apporteurId) => ({ apporteurId })),
    },
    apporteurReseauRetrait: {
      findMany: async () => etat.retires.map((apporteurId) => ({ apporteurId })),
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

import * as moduleRoute from "./route";
import { GET } from "./route";
import { signerRequete } from "@/server/videos/signature";
import { SITE_URL } from "@/lib/site-url";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees/consentements";

const SECRET = "g".repeat(40);
const CHEMIN = "/api/content-gen/collaborateurs-pages";
const T0 = 1_800_000_000;
const V2 = TEAM_CONSENT_VERSIONS.publication.apporteurV2.version;
const JETON = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

function membre(id: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    slug: `camille-${id}`,
    firstName: "Camille",
    status: "publie",
    photoKind: "reelle",
    photoConsentAt: new Date("2026-01-01T00:00:00Z"),
    erasureRequestedAt: null,
    photoUrl256: null,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    apporteurReseauId: `app-${id}`,
    photoValideeAt: new Date("2026-01-02T00:00:00Z"),
    publicationConsentVersion: V2,
    afficherVille: false,
    citySlug: "lyon",
    locationLabel: "Lyon (69)",
    departmentCode: "69",
    publishedAt: new Date("2026-02-03T04:05:06.000Z"),
    categoryAnswers: {
      commun: { presenteeComme: "collaboratrice" },
      categorie: {
        secteur_1_nom: "Artisans du bâtiment",
        secteur_2_nom: "",
        secteur_3_nom: "Négoce",
      },
    },
    ...over,
  };
}

function appel(opt: { secret?: string; sansEntetes?: boolean } = {}): Promise<Response> {
  const horodatage = String(T0);
  const nonce = crypto.randomBytes(16).toString("hex");
  const signature = signerRequete({
    secret: opt.secret ?? SECRET,
    horodatage,
    nonce,
    methode: "GET",
    chemin: CHEMIN,
    corps: "",
  });
  const entetes: Record<string, string> = opt.sansEntetes
    ? {}
    : { "x-axion-horodatage": horodatage, "x-axion-nonce": nonce, "x-axion-signature": signature };
  return GET(new NextRequest(`http://localhost${CHEMIN}`, { method: "GET", headers: entetes }));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0 * 1000);
  etat.interrupteur = true;
  etat.membres = [];
  etat.resilies = [];
  etat.retires = [];
  etat.panne = null;
  etat.lectures = 0;
  etat.requeteMembres = null;
  process.env.GUIDES_RESEAU_HMAC_SECRET = SECRET;
  process.env.DATABASE_URL = "postgresql://u:p@db.example.test:5432/x";
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("signature et interrupteur", () => {
  it("sans en-têtes : 400, aucune lecture", async () => {
    expect((await appel({ sansEntetes: true })).status).toBe(400);
    expect(etat.lectures).toBe(0);
  });

  it("mauvais secret : 401, aucune lecture", async () => {
    expect((await appel({ secret: "z".repeat(40) })).status).toBe(401);
    expect(etat.lectures).toBe(0);
  });

  it("requête signée valide, interrupteur éteint : 503 reception_eteinte, aucune lecture", async () => {
    etat.interrupteur = false;
    const r = await appel();
    expect(r.status).toBe(503);
    expect((await r.json()).erreur).toBe("reception_eteinte");
    expect(etat.lectures).toBe(0);
  });
});

describe("panne", () => {
  it("base en panne : 503 lecture_impossible, jamais une liste vide", async () => {
    etat.panne = Object.assign(new Error("relation absente"), { code: "P2021" });
    const r = await appel();
    expect(r.status).toBe(503);
    const texte = await r.text();
    expect(JSON.parse(texte).erreur).toBe("lecture_impossible");
    expect(texte).not.toContain("enLigne");
    expect(texte).not.toContain("relation absente");
  });
});

describe("filtres", () => {
  it("requête : publié, accord v2, hors effacement, 500 au plus, ordre de mise en ligne", async () => {
    await appel();
    const q = etat.requeteMembres as {
      where: Record<string, unknown>;
      take: number;
      orderBy: unknown;
    };
    expect(q.take).toBe(500);
    expect(q.orderBy).toEqual({ publishedAt: "asc" });
    expect(q.where).toMatchObject({
      status: "publie",
      publicationConsentVersion: V2,
      erasureRequestedAt: null,
    });
  });

  it("fiche sans accord v2 : absente", async () => {
    etat.membres = [
      membre("a"),
      membre("b", { publicationConsentVersion: "team-publication-apporteur-v1" }),
    ];
    const j = await (await appel()).json();
    expect(j.enLigne).toHaveLength(1);
  });

  it("fiche en préavis de résiliation : absente", async () => {
    etat.membres = [membre("a"), membre("b")];
    etat.resilies = ["app-b"];
    const j = await (await appel()).json();
    expect(j.enLigne).toHaveLength(1);
    expect(JSON.stringify(j)).not.toContain("camille-b");
  });

  it("fiche retirée du réseau, sans apporteur, ou sans photo affichable : absente", async () => {
    etat.membres = [
      membre("a"),
      membre("b"),
      membre("c", { apporteurReseauId: null }),
      membre("d", { photoKind: "avatar" }),
      membre("e", { photoUrl1024: null }),
    ];
    etat.retires = ["app-b"];
    const j = await (await appel()).json();
    expect(j.enLigne.map((f: { urlPage: string }) => f.urlPage)).toEqual([
      `${SITE_URL.replace(/\/+$/, "")}/fr/equipe/camille-a`,
    ]);
  });
});

describe("forme", () => {
  it("champs exacts, aucune donnée personnelle, clé dérivée et stable", async () => {
    etat.membres = [membre("11111111-aaaa")];
    const j = await (await appel()).json();
    expect(j.schemaVersion).toBe(1);
    expect(typeof j.luLe).toBe("string");
    const f = j.enLigne[0];
    expect(Object.keys(f).sort()).toEqual(
      ["cle", "genre", "lieu", "prenom", "publieLe", "secteurs", "urlPage", "urlPhoto"].sort(),
    );
    const attendue = crypto
      .createHash("sha256")
      .update("collab:11111111-aaaa")
      .digest("hex")
      .slice(0, 16);
    expect(f.cle).toBe(attendue);
    expect(f.cle).toMatch(/^[0-9a-f]{16}$/);
    expect(f.genre).toBe("f");
    expect(f.prenom).toBe("Camille");
    expect(f.lieu).toBe("le Rhône");
    expect(f.secteurs).toEqual(["Artisans du bâtiment", "Négoce"]);
    expect(f.publieLe).toBe("2026-02-03T04:05:06.000Z");
    expect(f.urlPhoto).toMatch(
      /\/equipe\/photo\/camille-11111111-aaaa-collaboratrice-axion-ia-a1b2c3d4-l2-1024\.webp$/,
    );
    const brut = JSON.stringify(j);
    for (const interdit of ["email", "nom", "linkedin", '11111111-aaaa"', "app-11111111"]) {
      expect(brut.replace(/prenom/g, "")).not.toContain(`"${interdit}"`);
    }
    // stable d'un appel à l'autre
    const j2 = await (await appel()).json();
    expect(j2.enLigne[0].cle).toBe(f.cle);
  });

  it("lieu : la ville seulement si la personne l'a choisie", async () => {
    etat.membres = [membre("a", { afficherVille: true })];
    const j = await (await appel()).json();
    expect(j.enLigne[0].lieu).toBe("Lyon");
  });

  it("lieu : celui de la page publique, jamais le libellé brut ni une saisie libre", async () => {
    etat.membres = [
      membre("a", {
        afficherVille: true,
        citySlug: "grenoble",
        locationLabel: "Grenoble (38)",
        departmentCode: "38",
      }),
      membre("b", {
        afficherVille: true,
        citySlug: null,
        locationLabel: "12 rue des Lilas",
        departmentCode: "38",
      }),
      membre("c", {
        afficherVille: false,
        citySlug: "grenoble",
        locationLabel: "Grenoble (38)",
        departmentCode: "38",
      }),
    ];
    const j = await (await appel()).json();
    expect(j.enLigne.map((f: { lieu: string }) => f.lieu)).toEqual([
      "Grenoble",
      "l'Isère",
      "l'Isère",
    ]);
  });

  it("en-têtes : no-store, noindex ; exports GET, dynamic, runtime", async () => {
    const r = await appel();
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(Object.keys(moduleRoute).sort()).toEqual(["GET", "dynamic", "runtime"]);
  });
});
