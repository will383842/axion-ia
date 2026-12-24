/**
 * AUD-L6-SUITES-DOUBLON — rejeu du contrôle de doublon à la publication et alerte quotidienne.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobFindUnique: vi.fn(),
  chercher: vi.fn(),
  notify: vi.fn(),
  redisSet: vi.fn(),
  redisDel: vi.fn(),
}));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));
vi.mock("@/lib/redis", () => ({ redis: { set: h.redisSet, del: h.redisDel } }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findUnique: h.jobFindUnique } } }));
vi.mock("@/server/content-gen/plan-365/controle-doublon-io", () => ({
  chercherDoublonSujet: h.chercher,
}));

import {
  alerterComparaisonSensEnPanne,
  alerterDoublonEnPanne,
  rejeuDoublonActif,
  rejouerDoublonSujet,
  texteAlerteDoublonEnPanne,
} from "../rattrapage-doublon-io";

const creeLe = new Date("2026-12-20T08:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.jobFindUnique.mockResolvedValue({ createdAt: creeLe });
  h.chercher.mockResolvedValue(null);
});

describe("rejeuDoublonActif", () => {
  it("éteint par défaut, n'accepte que « true » exact", () => {
    expect(rejeuDoublonActif({})).toBe(false);
    for (const v of ["TRUE", "1", "yes", "false", " true", ""]) {
      expect(rejeuDoublonActif({ CONTENU_REJEU_DOUBLON_V1: v })).toBe(false);
    }
    expect(rejeuDoublonActif({ CONTENU_REJEU_DOUBLON_V1: "true" })).toBe(true);
  });
});

describe("rejouerDoublonSujet", () => {
  const entree = { jobId: "j1", titre: "Budget IA", sortie: { primaryKeyword: "budget ia" } };

  it("mêmes règles qu'à la publication, en levant sur panne", async () => {
    expect(await rejouerDoublonSujet(entree)).toBeNull();
    expect(h.chercher).toHaveBeenCalledWith({
      titre: "Budget IA",
      jobId: "j1",
      jobCreeLe: creeLe,
      horsBlog: "signaler",
      surPanne: "lever",
    });
    expect(h.chercher.mock.calls[0]![0]).not.toHaveProperty("motCle");
  });
  it("doublon : rend son détail", async () => {
    h.chercher.mockResolvedValue({ detail: "titre proche" });
    expect(await rejouerDoublonSujet(entree)).toEqual({ detail: "titre proche" });
  });
  it("job introuvable ou lecture en panne : lève", async () => {
    h.jobFindUnique.mockResolvedValue(null);
    await expect(rejouerDoublonSujet(entree)).rejects.toThrow();
    h.jobFindUnique.mockResolvedValue({ createdAt: creeLe });
    h.chercher.mockRejectedValue(new Error("base"));
    await expect(rejouerDoublonSujet(entree)).rejects.toThrow("base");
  });
});

function monde(envoi: boolean) {
  const marqueurs = new Set<string>();
  const envoyer = vi.fn(async (_t: string) => envoi);
  return {
    envoyer,
    marqueurs,
    deps: {
      maintenant: () => new Date("2026-12-23T23:30:00Z"),
      poserMarqueur: async (cle: string) =>
        marqueurs.has(cle) ? false : (marqueurs.add(cle), true),
      libererMarqueur: async (cle: string) => void marqueurs.delete(cle),
      envoyer,
    },
  };
}

describe("alerterDoublonEnPanne", () => {
  it("au plus une alerte par jour de Paris", async () => {
    const m = monde(true);
    await alerterDoublonEnPanne(m.deps);
    await alerterDoublonEnPanne(m.deps);
    expect(m.envoyer).toHaveBeenCalledTimes(1);
    expect([...m.marqueurs]).toEqual(["alerte-doublon-en-panne:2026-12-24"]);
  });
  it("envoi raté : marqueur libéré ; panne Redis : ne lève pas", async () => {
    const m = monde(false);
    await alerterDoublonEnPanne(m.deps);
    expect(m.marqueurs.size).toBe(0);
    await expect(
      alerterDoublonEnPanne({
        ...m.deps,
        poserMarqueur: async () => {
          throw new Error("redis");
        },
      }),
    ).resolves.toBeUndefined();
  });
});

describe("alerterComparaisonSensEnPanne", () => {
  it("au plus une alerte par jour de Paris, clé distincte, texte en clair", async () => {
    const m = monde(true);
    await alerterComparaisonSensEnPanne(m.deps);
    await alerterComparaisonSensEnPanne(m.deps);
    await alerterDoublonEnPanne(m.deps);
    expect(m.envoyer).toHaveBeenCalledTimes(2);
    expect([...m.marqueurs]).toEqual([
      "alerte-comparaison-sens-en-panne:2026-12-24",
      "alerte-doublon-en-panne:2026-12-24",
    ]);
    const texte = m.envoyer.mock.calls[0]![0];
    expect(texte).toContain("Comparaison par le sens en panne");
    expect(texte).toContain("par leurs titres seulement");
    expect(texte).toContain("réparer la comparaison par le sens");
  });
  it("envoi raté ou qui lève : marqueur libéré ; panne Redis : ne lève pas", async () => {
    const m = monde(false);
    await alerterComparaisonSensEnPanne(m.deps);
    expect(m.marqueurs.size).toBe(0);
    m.envoyer.mockRejectedValueOnce(new Error("telegram"));
    await alerterComparaisonSensEnPanne(m.deps);
    expect(m.marqueurs.size).toBe(0);
    await expect(
      alerterComparaisonSensEnPanne({
        ...m.deps,
        poserMarqueur: async () => {
          throw new Error("redis");
        },
      }),
    ).resolves.toBeUndefined();
  });
});

describe("alerte par défaut (sans deps) : plafond horaire des notifications", () => {
  beforeEach(() => {
    h.redisSet.mockResolvedValue("OK");
    h.redisDel.mockResolvedValue(1);
    h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  });

  it("envoi forcé, avec le texte ; parti : marqueur gardé", async () => {
    await alerterDoublonEnPanne();
    expect(h.notify).toHaveBeenCalledWith({
      category: "MONITORING_ALERT",
      severity: "warn",
      payload: { kind: "MONITORING", details: { legacyBody: texteAlerteDoublonEnPanne() } },
      sync: true,
      force: true,
    });
    expect(h.redisDel).not.toHaveBeenCalled();
  });

  it("ok mais bloqué par le plafond : avertissement journalisé, marqueur supprimé", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    h.notify.mockResolvedValue({ ok: true, rateLimited: true, channels: {} });
    await alerterDoublonEnPanne();
    expect(JSON.parse(warn.mock.calls[0]![0] as string)).toEqual({
      event: "porte_qualite.alerte_non_envoyee",
      sujet: "doublon-en-panne",
      texte: texteAlerteDoublonEnPanne(),
    });
    expect(h.redisDel).toHaveBeenCalledWith(h.redisSet.mock.calls[0]![0]);
    warn.mockRestore();
  });
});
