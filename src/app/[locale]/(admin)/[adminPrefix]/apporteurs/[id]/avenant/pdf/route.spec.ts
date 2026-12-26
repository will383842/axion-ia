// @vitest-environment node

/**
 * Le PDF de l'avenant 2.8 servi depuis la console : la garde de rôle passe par la matrice
 * d'habilitations (`peutEngager(role, "contresigner")`), jamais par une liste recopiée ici.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  session: null as unknown,
  pdf: null as Buffer | null,
  horsConsole: null as unknown,
  idLue: "",
  quelLu: "",
  version: null as string | null,
  peutEngager: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("@/server/auth/garde-route-console", () => ({
  refuserSiHorsConsole: async () => d.horsConsole,
}));
// On espionne `peutEngager` mais on garde la vraie matrice : une garde recopiée en dur
// (liste de rôles) ne passerait plus par lui et ferait échouer ces assertions.
vi.mock("@/server/auth/habilitations", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/auth/habilitations")>();
  return {
    ...reel,
    peutEngager: (
      role: string | null | undefined,
      acte: Parameters<typeof reel.peutEngager>[1],
    ) => {
      d.peutEngager(role, acte);
      return reel.peutEngager(role, acte);
    },
  };
});
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  versionCibleDeLaPiece: async () => d.version,
  lirePdfAvenant: async (id: string, quel: string) => {
    d.idLue = id;
    d.quelLu = quel;
    return d.pdf;
  },
}));

import { GET } from "./route";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const ctx = (id = ID) => ({
  params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", id }),
});

beforeEach(() => {
  d.session = { user: { id: "u1", role: "admin" } };
  d.pdf = Buffer.from("%PDF-1.7 test");
  d.horsConsole = null;
  d.idLue = "";
  d.version = null;
  d.peutEngager.mockClear();
});

describe("GET avenant/[id]/pdf", () => {
  it("401 sans session", async () => {
    d.session = null;
    expect((await GET(new Request("https://exemple.test"), ctx())).status).toBe(401);
  });

  it.each(["responsable_qualite", "secretaire", "editor", "reader", ""])(
    "403 sans le droit « contresigner » (%s)",
    async (role) => {
      d.session = { user: { id: "u2", role } };
      const r = await GET(new Request("https://exemple.test"), ctx());
      expect(r.status).toBe(403);
      expect(d.idLue).toBe("");
      expect(d.peutEngager).toHaveBeenCalledWith(role, "contresigner");
    },
  );

  it.each(["super_admin", "admin"])("200 avec le droit « contresigner » (%s)", async (role) => {
    d.session = { user: { id: "u1", role } };
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(d.peutEngager).toHaveBeenCalledWith(role, "contresigner");
  });

  it("404 sur un identifiant mal formé, sans lire le stockage", async () => {
    const r = await GET(new Request("https://exemple.test"), ctx("../etc"));
    expect(r.status).toBe(404);
    expect(d.idLue).toBe("");
  });

  it("404 quand l'avenant n'a pas de PDF", async () => {
    d.pdf = null;
    expect((await GET(new Request("https://exemple.test"), ctx())).status).toBe(404);
  });

  it("lit le PDF sous l'identifiant en minuscules", async () => {
    await GET(new Request("https://exemple.test"), ctx(ID.toUpperCase()));
    expect(d.idLue).toBe(ID);
  });

  it("rend le refus de la garde de console tel quel", async () => {
    const refus = new Response("not found", { status: 404 });
    d.horsConsole = refus;
    expect(await GET(new Request("https://exemple.test"), ctx())).toBe(refus);
  });
});

describe("nom du fichier servi", () => {
  const nom = async (quel: string) =>
    (await GET(new Request(`http://x/pdf?quel=${quel}`), ctx())).headers.get("Content-Disposition");

  it("avenant n° 4 : la version 2.13 est dite ; sinon les noms d'avant", async () => {
    d.version = "2.13";
    expect(await nom("contrat")).toContain("contrat-apporteur-2-13.pdf");
    d.version = "2.8";
    expect(await nom("contrat")).toContain("contrat-apporteur-2-8.pdf");
  });

  it("avenant n° 4 : la fiche jointe se demande par son nom", async () => {
    d.version = "2.13";
    expect(await nom("fiche")).toContain("fiche-des-commissions-avenant-4.pdf");
    expect(d.quelLu).toBe("fiche");
  });
});
