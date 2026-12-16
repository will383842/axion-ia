/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  communes: vi.fn(),
  upsert: vi.fn(),
  event: vi.fn(),
  app: vi.fn(),
  updMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    communeGeo: { findMany: h.communes },
    apporteurPageProvisoireAccord: { upsert: h.upsert, updateMany: h.updMany },
    consentEvent: { create: h.event },
    apporteurReseau: { findUnique: h.app },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `hash:${e}` }));

import {
  MESSAGE_COMMUNE_INTROUVABLE,
  MESSAGE_LIEU_INVALIDE,
  departementValide,
  empreinteAccordProvisoire,
  enregistrerAccordProvisoire,
  pliageCommune,
  retirerAccordProvisoire,
  validerLieuProvisoire,
} from "../page-provisoire-accord";

beforeEach(() => {
  vi.clearAllMocks();
  h.app.mockResolvedValue({ email: "marie@example.invalid" });
  h.upsert.mockResolvedValue({});
  h.event.mockResolvedValue({});
});

describe("lieu choisi à la signature", () => {
  it("département reconnu (Corse et outre-mer compris), sinon refus", () => {
    expect(departementValide("38")).toBe("38");
    expect(departementValide("2a")).toBe("2A");
    expect(departementValide("974")).toBe("974");
    expect(departementValide("99")).toBeNull();
    expect(departementValide("")).toBeNull();
  });
  it("département seul : aucune lecture de commune", async () => {
    const r = await validerLieuProvisoire({
      accepte: true,
      departementCode: "38",
      commune: "Grenoble",
      afficherVille: false,
    });
    expect(r).toEqual({
      ok: true,
      departementCode: "38",
      communeInsee: null,
      afficherVille: false,
    });
    expect(h.communes).not.toHaveBeenCalled();
  });
  it("département manquant : refus avec un message clair", async () => {
    expect(
      await validerLieuProvisoire({
        accepte: true,
        departementCode: "",
        commune: "",
        afficherVille: false,
      }),
    ).toEqual({
      ok: false,
      message: MESSAGE_LIEU_INVALIDE,
    });
  });
  it("ville choisie : commune retrouvée dans CE département, code INSEE rendu", async () => {
    h.communes.mockResolvedValue([
      { codeInsee: "38185", nom: "Grenoble" },
      { codeInsee: "38421", nom: "Saint-Égrève" },
    ]);
    const r = await validerLieuProvisoire({
      accepte: true,
      departementCode: "38",
      commune: "  grenoble ",
      afficherVille: true,
    });
    expect(r).toEqual({
      ok: true,
      departementCode: "38",
      communeInsee: "38185",
      afficherVille: true,
    });
    expect(h.communes.mock.calls[0]![0].where).toEqual({ departement: "38" });
    const r2 = await validerLieuProvisoire({
      accepte: true,
      departementCode: "38",
      commune: "St Egreve",
      afficherVille: true,
    });
    expect(r2).toMatchObject({ ok: true, communeInsee: "38421" });
  });
  it("commune inconnue ou ambiguë : refus, jamais une ville devinée", async () => {
    h.communes.mockResolvedValue([
      { codeInsee: "1", nom: "Sainte-Foy" },
      { codeInsee: "2", nom: "Sainte Foy" },
    ]);
    expect(
      await validerLieuProvisoire({
        accepte: true,
        departementCode: "38",
        commune: "Sainte-Foy",
        afficherVille: true,
      }),
    ).toEqual({ ok: false, message: MESSAGE_COMMUNE_INTROUVABLE });
    expect(
      await validerLieuProvisoire({
        accepte: true,
        departementCode: "38",
        commune: "Nulle part",
        afficherVille: true,
      }),
    ).toEqual({ ok: false, message: MESSAGE_COMMUNE_INTROUVABLE });
    expect(
      await validerLieuProvisoire({
        accepte: true,
        departementCode: "38",
        commune: "",
        afficherVille: true,
      }),
    ).toEqual({ ok: false, message: MESSAGE_COMMUNE_INTROUVABLE });
  });
  it("pliage : accents, casse, tirets, saint/st", () => {
    expect(pliageCommune("Saint-Étienne")).toBe(pliageCommune("st etienne"));
  });
});

describe("preuve de l'accord", () => {
  it("écrit l'accord (lieu, version, preuve avec empreinte du texte) et une ligne ConsentEvent « optin »", async () => {
    const t = new Date("2026-12-16T09:00:00Z");
    await enregistrerAccordProvisoire({
      apporteurId: "a1",
      lieu: { ok: true, departementCode: "38", communeInsee: null, afficherVille: false },
      ipHash: "iphash",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
      maintenant: t,
    });
    const arg = h.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ apporteurId: "a1" });
    expect(arg.create).toMatchObject({
      apporteurId: "a1",
      accordAt: t,
      version: "team-publication-provisoire-v1",
      departementCode: "38",
      communeInsee: null,
      afficherVille: false,
      retireAt: null,
    });
    expect(arg.create.preuve).toMatchObject({
      case: true,
      empreinteTexte: empreinteAccordProvisoire(),
      ipHash: "iphash",
    });
    expect(arg.create.preuve).not.toHaveProperty("userAgent");
    expect(h.event.mock.calls[0]![0].data).toMatchObject({
      personKey: "hash:marie@example.invalid",
      formRef: "team-profile-publication-provisoire",
      consentVersion: "team-publication-provisoire-v1",
      action: "optin",
    });
  });
  it("le retrait date l'accord et écrit « optout » ; un second retrait n'écrit rien de plus", async () => {
    h.updMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await retirerAccordProvisoire("a1");
    await retirerAccordProvisoire("a1");
    expect(h.event).toHaveBeenCalledTimes(1);
    expect(h.event.mock.calls[0]![0].data.action).toBe("optout");
  });
});
