/** Plan T2, PR1 — le constat du registre pour une présentation : 4 états, tolérance P2021, jamais d'exception. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  upsert: vi.fn(),
  findUnique: vi.fn(),
  findMany: vi.fn(),
  signaler: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationRegistre: { upsert: h.upsert, findUnique: h.findUnique, findMany: h.findMany },
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));

import type { ResultatRegistre } from "@/server/registre-entreprises/annuaire";

import { constaterRegistre, enregistrerConstat, lireRegistres } from "../registre-presentation";

const SIRET = "73282932000074";
const ID = "11111111-1111-4111-8111-111111111111";
const MAINTENANT = new Date("2026-12-02T09:00:00Z");

const entreprise = (active: boolean, ville: string | null = "LYON 6EME"): ResultatRegistre => ({
  ok: true,
  entreprise: {
    siren: "732829320",
    siret: SIRET,
    denomination: "X",
    adresse: "1 rue A",
    ville,
    codePostal: ville ? "69006" : null,
    naf: null,
    active,
    francaise: true,
    statutSuggere: null,
    diffusionPartielle: false,
  },
});

const erreurPrisma = (code: string) => Object.assign(new Error("boom ville=LYON"), { code });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("constaterRegistre", () => {
  it("active, avec ville et code postal", async () => {
    const c = await constaterRegistre(SIRET, async () => entreprise(true));
    expect(c).toEqual({ etat: "active", ville: "LYON 6EME", codePostal: "69006", siret: SIRET });
  });
  it("fermee quand le registre dit inactive", async () => {
    const c = await constaterRegistre(SIRET, async () => entreprise(false));
    expect(c.etat).toBe("fermee");
  });
  it("introuvable", async () => {
    const c = await constaterRegistre(SIRET, async () => ({ ok: false, raison: "introuvable" }));
    expect(c).toEqual({ etat: "introuvable", ville: null, codePostal: null, siret: SIRET });
  });
  it("indisponible : ville nulle", async () => {
    const c = await constaterRegistre(SIRET, async () => ({ ok: false, raison: "indisponible" }));
    expect(c.etat).toBe("indisponible");
    expect(c.ville).toBeNull();
  });
  it("siren_invalide : introuvable (définitif)", async () => {
    const c = await constaterRegistre(SIRET, async () => ({ ok: false, raison: "siren_invalide" }));
    expect(c).toEqual({ etat: "introuvable", ville: null, codePostal: null, siret: SIRET });
  });
  it("lecture qui lève : siret null et indisponible", async () => {
    const c = await constaterRegistre(SIRET, async () => {
      throw new Error("réseau");
    });
    expect(c).toEqual({ etat: "indisponible", ville: null, codePostal: null, siret: null });
  });
  it("ville absente au registre : null", async () => {
    const c = await constaterRegistre(SIRET, async () => entreprise(true, null));
    expect(c.ville).toBeNull();
  });
});

describe("enregistrerConstat", () => {
  const constat = { etat: "active", ville: "LYON", codePostal: "69006", siret: SIRET } as const;

  it("fait un upsert par présentation", async () => {
    h.upsert.mockResolvedValue({});
    expect(await enregistrerConstat(ID, constat, MAINTENANT)).toBe(true);
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.upsert.mock.calls[0]?.[0].where).toEqual({ presentationId: ID });
    expect(h.upsert.mock.calls[0]?.[0].update.controleAt).toBe(MAINTENANT);
  });
  it("indisponible n'écrase pas un « fermee » existant : seule la date change", async () => {
    h.findUnique.mockResolvedValue({ etat: "fermee" });
    h.upsert.mockResolvedValue({});
    await enregistrerConstat(
      ID,
      { etat: "indisponible", ville: null, codePostal: null, siret: null },
      MAINTENANT,
    );
    expect(h.upsert.mock.calls[0]?.[0].update).toEqual({ controleAt: MAINTENANT });
  });
  it("table absente (P2021) : ne fait rien, ne signale rien, ne lève pas", async () => {
    h.upsert.mockRejectedValue(erreurPrisma("P2021"));
    await expect(enregistrerConstat(ID, constat, MAINTENANT)).resolves.toBe(false);
    expect(h.signaler).not.toHaveBeenCalled();
  });
  it("autre erreur : signalée avec l'identifiant seulement, ne lève pas", async () => {
    h.upsert.mockRejectedValue(erreurPrisma("P1001"));
    await expect(enregistrerConstat(ID, constat, MAINTENANT)).resolves.toBe(false);
    expect(h.signaler).toHaveBeenCalledTimes(1);
    const texte = JSON.stringify(
      h.signaler.mock.calls[0]?.map((a: unknown) => (a instanceof Error ? a.message : a)),
    );
    expect(texte).toContain(ID);
    expect(texte).not.toContain("LYON");
    expect(texte).not.toContain(SIRET);
  });
});

describe("lireRegistres", () => {
  it("rend les constats par identifiant", async () => {
    h.findMany.mockResolvedValue([
      { presentationId: ID, etat: "fermee", ville: "LYON", codePostal: "69006", siret: SIRET },
    ]);
    const m = await lireRegistres([ID]);
    expect(m.get(ID)).toEqual({ etat: "fermee", ville: "LYON", codePostal: "69006", siret: SIRET });
  });
  it("ignore une ligne à l'état inconnu", async () => {
    h.findMany.mockResolvedValue([
      { presentationId: ID, etat: "n_importe_quoi", ville: null, codePostal: null, siret: null },
    ]);
    expect((await lireRegistres([ID])).size).toBe(0);
  });
  it("liste vide : Map vide, sans requête", async () => {
    expect((await lireRegistres([])).size).toBe(0);
    expect(h.findMany).not.toHaveBeenCalled();
  });
  it("table absente (P2021) : Map vide", async () => {
    h.findMany.mockRejectedValue(erreurPrisma("P2021"));
    expect((await lireRegistres([ID])).size).toBe(0);
    expect(h.signaler).not.toHaveBeenCalled();
  });
  it("autre erreur : Map vide, signalée, ne lève pas", async () => {
    h.findMany.mockRejectedValue(erreurPrisma("P1001"));
    expect((await lireRegistres([ID])).size).toBe(0);
    expect(h.signaler).toHaveBeenCalledTimes(1);
  });
});
