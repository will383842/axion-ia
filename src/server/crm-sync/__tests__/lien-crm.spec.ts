/** Fiche V2-31B — le lien « Voir dans le CRM Pro » : l'adresse construite, puis sa lecture. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { crmReseauSynchro: { findUnique: d.findUnique } },
}));

import { construireLienCrm, lireLienCrm } from "../lien-crm";

const ID = "8a1c2f3e-1111-4222-8333-444455556666";
const BASE = "https://crm.exemple.test";
const LIEN = `${BASE}/reseau/lien/${ID}`;

beforeEach(() => {
  d.findUnique.mockReset().mockResolvedValue({ acquitteLe: new Date("2026-12-23T10:00:00Z") });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubEnv("CRM_RESEAU_LIEN_BASE_URL", BASE);
});
afterEach(() => vi.unstubAllEnvs());

describe("construireLienCrm", () => {
  it.each([BASE, `${BASE}/`, `  ${BASE}  `])("origine admise : « %s »", (base) => {
    expect(construireLienCrm(base, ID)).toBe(LIEN);
  });

  it("garde le port", () => {
    expect(construireLienCrm(`${BASE}:8443`, ID)).toBe(`${BASE}:8443/reseau/lien/${ID}`);
  });

  it.each([
    undefined,
    "",
    "   ",
    "http://crm.exemple.test",
    "crm.exemple.test",
    "https://",
    "https:///crm.exemple.test",
    `${BASE}/api`,
    `${BASE}//`,
    `${BASE}/a/..`,
    `${BASE}\\`,
    `${BASE}?`,
    `${BASE}/?x=1`,
    `${BASE}#`,
    `${BASE}/#a`,
    "https://u:p@crm.exemple.test",
    "https://@crm.exemple.test",
    "https://crm.exe\nmple.test",
    "https://crm.exemple.test:99999",
    "javascript:alert(1)",
  ])("adresse refusée : %j", (base) => {
    expect(construireLienCrm(base, ID)).toBeNull();
  });

  it.each(["", "abc", `${ID}/..`, `${ID}?a=1`, "8a1c2f3e111142228333444455556666"])(
    "identifiant refusé : %j",
    (id) => {
      expect(construireLienCrm(BASE, id)).toBeNull();
    },
  );
});

describe("lireLienCrm", () => {
  it("arrivé au CRM : l'adresse, et une seule colonne lue", async () => {
    expect(await lireLienCrm(ID)).toBe(LIEN);
    expect(d.findUnique).toHaveBeenCalledWith({
      where: { apporteurId: ID },
      select: { acquitteLe: true },
    });
  });

  it.each([null, { acquitteLe: null }])("jamais arrivé (%j) : rien", async (ligne) => {
    d.findUnique.mockResolvedValue(ligne);
    expect(await lireLienCrm(ID)).toBeNull();
  });

  it.each(["", "http://crm.exemple.test"])("variable %j : rien, aucune requête", async (base) => {
    vi.stubEnv("CRM_RESEAU_LIEN_BASE_URL", base);
    expect(await lireLienCrm(ID)).toBeNull();
    expect(d.findUnique).not.toHaveBeenCalled();
  });

  it.each(["P2021", "P1001"])("panne %s : rien, et un journal sans donnée", async (code) => {
    d.findUnique.mockRejectedValue(Object.assign(new Error(`hote ${ID}`), { code }));
    expect(await lireLienCrm(ID)).toBeNull();
    expect(console.error).toHaveBeenCalledWith("[crm-reseau] lien_non_disponible", code);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(ID);
  });
});
