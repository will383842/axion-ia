/**
 * Q13 — accès base du coupe-circuit : une lecture en échec est « indisponible »,
 * le réarmement repart à zéro, et le relèvement refuse un plafond périmé.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLE_ACTIONS_MANUELLES,
  CLE_COUPE_CIRCUIT,
  CLE_FAUTE_DOCTRINE_PUBLIEE,
  CLE_PLAFOND_SECURITE,
} from "../porte-qualite";

const { configs, readMock, persistMock, notifyMock, cohortesMock } = vi.hoisted(() => {
  const configs = new Map<string, unknown>();
  const readMock = vi.fn(async (cle: string, defaut: unknown) =>
    configs.has(cle) ? configs.get(cle) : defaut,
  );
  const persistMock = vi.fn(async (cle: string, valeur: unknown) => {
    configs.set(cle, valeur);
  });
  const notifyMock = vi.fn(async (_options: unknown) => ({ ok: true }));
  const cohortesMock = vi.fn(async () => []);
  return { configs, readMock, persistMock, notifyMock, cohortesMock };
});

vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: readMock,
  persistContentGenConfig: persistMock,
}));
vi.mock("@/server/notifications", () => ({ notify: notifyMock }));
vi.mock("@/lib/prisma", () => ({
  prisma: { porteCohorte: { findMany: cohortesMock } },
}));

import {
  choisirPlafondDepart,
  lireVueCoupeCircuitIo,
  rearmerCoupeCircuit,
  releverPlafondSecurite,
  verifierCoupeCircuitPorte,
} from "../porte-qualite-coupe-circuit-io";

const ACTEUR = { userId: "u-42", email: "will@axion-ia.com" };

beforeEach(() => {
  configs.clear();
  readMock.mockReset();
  readMock.mockImplementation(async (cle: string, defaut: unknown) =>
    configs.has(cle) ? configs.get(cle) : defaut,
  );
  persistMock.mockReset();
  persistMock.mockImplementation(async (cle: string, valeur: unknown) => {
    configs.set(cle, valeur);
  });
  notifyMock.mockReset();
  notifyMock.mockResolvedValue({ ok: true });
  cohortesMock.mockReset();
  cohortesMock.mockResolvedValue([]);
  process.env.CONTENT_PORTE_QUALITE = "true";
});

describe("lecture en échec du coupe-circuit", () => {
  it("rend l'état « indisponible », jamais « inactif », et interdit le relèvement", async () => {
    configs.set(CLE_PLAFOND_SECURITE, { plafondJour: 3 });
    readMock.mockImplementation(async (cle: string, defaut: unknown) => {
      if (cle === CLE_COUPE_CIRCUIT) throw new Error("db down");
      return configs.has(cle) ? configs.get(cle) : defaut;
    });

    const vue = await lireVueCoupeCircuitIo();
    expect(vue.etat.etat).toBe("indisponible");
    expect(vue.relevement).toBeNull();

    const r = await releverPlafondSecurite(ACTEUR, 3);
    expect(r.ok).toBe(false);
    expect(persistMock).not.toHaveBeenCalled();
  });
});

describe("réarmement", () => {
  it("refuse tant que l'action manuelle reste signalée, sauf case cochée", async () => {
    configs.set(CLE_COUPE_CIRCUIT, {
      actif: true,
      motifs: ["action_manuelle"],
      depuis: "2026-11-20T10:00:00.000Z",
      alertes: { action_manuelle: "2026-11-20T10:00:00.000Z" },
      rearmeLe: null,
      rearmePar: null,
    });
    configs.set(CLE_ACTIONS_MANUELLES, {
      actionSignalee: true,
      verifieLe: "2026-11-27T10:00:00.000Z",
    });

    const refuse = await rearmerCoupeCircuit({
      acteur: ACTEUR,
      aucuneActionManuelle: false,
    });
    expect(refuse.ok).toBe(false);
    expect(persistMock).not.toHaveBeenCalled();

    const accepte = await rearmerCoupeCircuit({
      acteur: ACTEUR,
      aucuneActionManuelle: true,
    });
    expect(accepte.ok).toBe(true);
    expect(configs.get(CLE_ACTIONS_MANUELLES)).toMatchObject({ actionSignalee: false });
    expect(configs.get(CLE_COUPE_CIRCUIT)).toMatchObject({
      actif: false,
      motifs: [],
      depuis: null,
      alertes: {},
      rearmePar: "will@axion-ia.com",
    });
    expect(
      (configs.get(CLE_COUPE_CIRCUIT) as { rearmeLe?: unknown } | undefined)?.rearmeLe,
    ).toEqual(expect.any(String));
    expect(persistMock).toHaveBeenCalledWith(
      CLE_COUPE_CIRCUIT,
      expect.anything(),
      "u-42",
      expect.any(String),
      ACTEUR,
    );
  });

  it("une lecture du coupe-circuit en échec refuse le réarmement sans écrire", async () => {
    readMock.mockImplementation(async (cle: string, defaut: unknown) => {
      if (cle === CLE_COUPE_CIRCUIT) throw new Error("db down");
      return configs.has(cle) ? configs.get(cle) : defaut;
    });

    const r = await rearmerCoupeCircuit({
      acteur: ACTEUR,
      aucuneActionManuelle: true,
    });
    expect(r.ok).toBe(false);
    expect(persistMock).not.toHaveBeenCalled();
  });

  it("transmet l'acteur et non seulement son identifiant à l'audit", async () => {
    configs.set(CLE_COUPE_CIRCUIT, { actif: true, motifs: [], alertes: {} });
    configs.set(CLE_ACTIONS_MANUELLES, { actionSignalee: false });

    await rearmerCoupeCircuit({ acteur: ACTEUR, aucuneActionManuelle: false });

    expect(persistMock).toHaveBeenCalledWith(
      CLE_COUPE_CIRCUIT,
      expect.anything(),
      "u-42",
      expect.any(String),
      ACTEUR,
    );
  });
});

describe("relèvement idempotent", () => {
  it("refuse un plafond affiché qui ne correspond plus à la base", async () => {
    configs.set(CLE_COUPE_CIRCUIT, null);
    configs.set(CLE_PLAFOND_SECURITE, { plafondJour: 4 });

    const r = await releverPlafondSecurite(ACTEUR, 3);

    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toContain("changé depuis l’affichage");
    expect(persistMock).not.toHaveBeenCalled();
  });
});

describe("anti-doublon des alertes", () => {
  it("inclut la date de réarmement dans la clé Redis", async () => {
    configs.set(CLE_COUPE_CIRCUIT, {
      actif: true,
      motifs: [],
      depuis: null,
      alertes: {},
      rearmeLe: "2026-11-27T10:00:00.000Z",
      rearmePar: "will@axion-ia.com",
    });
    configs.set(CLE_ACTIONS_MANUELLES, { actionSignalee: false });
    configs.set(CLE_FAUTE_DOCTRINE_PUBLIEE, { publiee: true });

    const r = await verifierCoupeCircuitPorte();

    expect(r.issue).toBe("declenche");
    expect(notifyMock).toHaveBeenCalledTimes(1);
    const appel = notifyMock.mock.calls[0]?.[0] as { dedupKey?: string } | undefined;
    expect(appel?.dedupKey).toContain("2026-11-27T10:00:00.000Z");
    expect(appel?.dedupKey).toContain("doctrine_publiee");
  });
});

describe("plafond de départ choisi par le propriétaire (défaut 9)", () => {
  it("rien d'enregistré : 3 par jour, et l'écran n'écrit rien", async () => {
    expect((await lireVueCoupeCircuitIo()).plafondActuel).toBe(3);
    expect(persistMock).not.toHaveBeenCalled();
  });

  it("1 à 20 : enregistré, les autres réglages de la clé sont gardés", async () => {
    configs.set(CLE_PLAFOND_SECURITE, { plafondJour: 3, pasRelevement: 2, budgetJourUsd: 9 });
    expect(await choisirPlafondDepart(ACTEUR, 10)).toEqual({ ok: true, plafond: 10 });
    expect(configs.get(CLE_PLAFOND_SECURITE)).toEqual({
      plafondJour: 10,
      plafondPrecedent: 3,
      pasRelevement: 2,
      budgetJourUsd: 9,
    });
    expect((await lireVueCoupeCircuitIo()).plafondActuel).toBe(10);
    for (const n of [1, 20]) expect((await choisirPlafondDepart(ACTEUR, n)).ok).toBe(true);
  });

  it("baisser : le coupe-circuit ne peut pas remonter à l'ancienne valeur", async () => {
    configs.set(CLE_PLAFOND_SECURITE, { plafondJour: 10, plafondPrecedent: 3 });
    await choisirPlafondDepart(ACTEUR, 2);
    expect(configs.get(CLE_PLAFOND_SECURITE)).toEqual({ plafondJour: 2, plafondPrecedent: 2 });
  });

  it("hors bornes, décimal ou absent : refusé, rien d'écrit", async () => {
    for (const n of [0, 21, 2.5, -1, Number.NaN, null]) {
      const r = await choisirPlafondDepart(ACTEUR, n);
      expect(!r.ok && r.raison).toContain("1 à 20");
    }
    expect(persistMock).not.toHaveBeenCalled();
  });

  it("même valeur : rien d'écrit", async () => {
    expect(await choisirPlafondDepart(ACTEUR, 3)).toEqual({ ok: true, plafond: 3 });
    expect(persistMock).not.toHaveBeenCalled();
  });

  it("coupe-circuit déclenché ou illisible : baisser oui, augmenter non", async () => {
    for (const etat of [{ actif: true, motifs: ["indexation_sous_50"] }, "abîmé"]) {
      configs.set(CLE_PLAFOND_SECURITE, { plafondJour: 5 });
      configs.set(CLE_COUPE_CIRCUIT, etat);
      expect((await choisirPlafondDepart(ACTEUR, 8)).ok).toBe(false);
      expect((await choisirPlafondDepart(ACTEUR, 4)).ok).toBe(true);
    }
  });

  it("plafond illisible en base : refusé, la configuration n'est pas écrasée", async () => {
    readMock.mockRejectedValue(new Error("db down"));
    expect((await choisirPlafondDepart(ACTEUR, 5)).ok).toBe(false);
    expect(persistMock).not.toHaveBeenCalled();
  });
});
