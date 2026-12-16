/**
 * @vitest-environment node
 *
 * B3 (audit ZA 09/12/2026) : un retrait est annoncé aux moteurs dès que la mise en ligne l'a été, quel que soit
 * l'interrupteur `equipe.signalement_moteurs` (jamais lu ici). Module sans `server-only` : atteint par le worker.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findFirst: vi.fn(), ping: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMemberEvent: { findFirst: m.findFirst } } }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: m.ping }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));
// Si le module lisait l'interrupteur, ce mock le ferait échouer : « éteint » ne doit rien changer.
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { signalementMoteurs: "equipe.signalement_moteurs" },
  interrupteurEquipeActif: vi.fn(async () => false),
}));

import { ficheAEteSignalee, signalerRetraitAuxMoteurs } from "../signaler-retrait";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("signalerRetraitAuxMoteurs", () => {
  it("fiche déjà signalée : prévient les moteurs même si l'interrupteur est éteint", async () => {
    m.findFirst.mockResolvedValue({ id: "e1" });
    expect(await signalerRetraitAuxMoteurs("manon-lyon", ["/fr/equipe/region/aura"])).toBe(true);
    expect(m.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { action: "mise_en_ligne_signalee", member: { slug: "manon-lyon" } },
      }),
    );
    const [urls, contexte] = m.ping.mock.calls[0]!;
    expect(urls).toContain("https://axion-ia.com/fr/equipe/manon-lyon");
    expect(urls).toContain("https://axion-ia.com/fr/equipe");
    expect(urls).toContain("https://axion-ia.com/fr/equipe/region/aura");
    expect(contexte).toBe("equipe");
  });

  it("fiche jamais signalée : aucun ping", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await signalerRetraitAuxMoteurs("manon-lyon")).toBe(false);
    expect(m.ping).not.toHaveBeenCalled();
  });

  it("dejaSignalee fourni (fiche effacée, journal supprimé) : pas de lecture, ping direct", async () => {
    expect(await signalerRetraitAuxMoteurs("manon-lyon", [], { dejaSignalee: true })).toBe(true);
    expect(m.findFirst).not.toHaveBeenCalled();
    expect(m.ping).toHaveBeenCalledTimes(1);
    m.ping.mockClear();
    expect(await signalerRetraitAuxMoteurs("manon-lyon", [], { dejaSignalee: false })).toBe(false);
    expect(m.ping).not.toHaveBeenCalled();
  });

  it("une panne de lecture ou de ping ne remonte jamais", async () => {
    m.findFirst.mockRejectedValue(new Error("base"));
    await expect(signalerRetraitAuxMoteurs("manon-lyon")).resolves.toBe(false);
    m.ping.mockImplementation(() => {
      throw new Error("réseau");
    });
    await expect(signalerRetraitAuxMoteurs("manon-lyon", [], { dejaSignalee: true })).resolves.toBe(
      false,
    );
  });
});

describe("ficheAEteSignalee", () => {
  it("vrai si un événement mise_en_ligne_signalee existe, faux sinon ou en cas de panne", async () => {
    m.findFirst.mockResolvedValueOnce({ id: "e1" });
    expect(await ficheAEteSignalee("manon-lyon")).toBe(true);
    m.findFirst.mockResolvedValueOnce(null);
    expect(await ficheAEteSignalee("manon-lyon")).toBe(false);
    m.findFirst.mockRejectedValueOnce(new Error("base"));
    expect(await ficheAEteSignalee("manon-lyon")).toBe(false);
  });
});
