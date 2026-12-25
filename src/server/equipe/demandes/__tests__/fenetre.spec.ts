/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  interrupteur: vi.fn(),
  maj: vi.fn(),
  evenement: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { updateMany: h.maj },
    teamMemberEvent: { create: h.evenement },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: h.interrupteur,
}));

import {
  calculerFenetre,
  fenetreRappelActive,
  libelleFinFenetre,
  reprendreSansFenetre,
} from "../fenetre";

const LIGNE = { id: "demande-1", memberId: "22222222-2222-4222-8222-222222222222" };
const RECUE = new Date("2026-12-07T17:30:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.maj.mockResolvedValue({ count: 1 });
  h.evenement.mockResolvedValue({});
});

describe("libelleFinFenetre [DEM-1f]", () => {
  it.each([
    // reçu lundi 07/12 10 h 05 (Paris) → fin lundi 14 h 05
    ["2026-12-07T09:05:00Z", "2026-12-07T13:05:00Z", "aujourd'hui à 14 h 05"],
    // reçu lundi 17 h 30 → mardi 11 h 30 : jamais « demain », toujours la date
    ["2026-12-07T16:30:00Z", "2026-12-08T10:30:00Z", "mardi 8 décembre à 11 h 30"],
    // reçu vendredi 18 h 30 → lundi 14/12 12 h 30
    ["2026-12-11T17:30:00Z", "2026-12-14T11:30:00Z", "lundi 14 décembre à 12 h 30"],
  ])("reçu %s, fin %s → « %s »", (recue, fin, attendu) => {
    expect(libelleFinFenetre(new Date(fin), new Date(recue))).toBe(attendu);
  });
});

describe("calculerFenetre [DEM-1f]", () => {
  it("fin = transmiseAt + 240 minutes ouvrées, et son libellé", () => {
    const r = calculerFenetre(new Date("2026-12-07T09:05:00Z"));
    expect(r?.fin.toISOString()).toBe("2026-12-07T13:05:00.000Z");
    expect(r?.libelle).toBe("aujourd'hui à 14 h 05");
  });
  it("date invalide → null (aucune fenêtre posée)", () => {
    expect(calculerFenetre(new Date("n'importe quoi"))).toBeNull();
  });
});

describe("fenetreRappelActive [DEM-1f]", () => {
  it("lit la clé equipe.fenetre_rappel", async () => {
    expect(await fenetreRappelActive()).toBe(true);
    expect(h.interrupteur).toHaveBeenCalledWith("equipe.fenetre_rappel");
  });
  it("éteint ou en erreur → faux, sans exception", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await fenetreRappelActive()).toBe(false);
    h.interrupteur.mockRejectedValue(new Error("boom"));
    expect(await fenetreRappelActive()).toBe(false);
  });
});

describe("reprendreSansFenetre [DEM-1f]", () => {
  it("interrupteur éteint → aucune écriture", async () => {
    h.interrupteur.mockResolvedValue(false);
    await reprendreSansFenetre(LIGNE, RECUE);
    expect(h.maj).not.toHaveBeenCalled();
    expect(h.evenement).not.toHaveBeenCalled();
  });

  it("allumé → repriseAt = réception, motif sans_fenetre, par le système ; un événement", async () => {
    await reprendreSansFenetre(LIGNE, RECUE);
    expect(h.maj).toHaveBeenCalledWith({
      where: {
        id: "demande-1",
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        AND: [{ OR: [{ regime: null }, { regime: { not: "appel_v4" } }] }],
      },
      data: { repriseAt: RECUE, repriseMotif: "sans_fenetre", reprisePar: "systeme" },
    });
    expect(h.evenement).toHaveBeenCalledTimes(1);
    expect(h.evenement.mock.calls[0]![0].data).toMatchObject({
      memberId: LIGNE.memberId,
      action: "demande.reprise",
      actor: "systeme",
      details: { demandeId: "demande-1", motif: "sans_fenetre" },
    });
  });

  it("rejoué : aucune ligne changée → aucun second événement", async () => {
    h.maj.mockResolvedValue({ count: 0 });
    await reprendreSansFenetre(LIGNE, RECUE);
    expect(h.evenement).not.toHaveBeenCalled();
  });

  it("P2022 (colonne pas encore migrée) ou toute erreur → sortie silencieuse", async () => {
    h.maj.mockRejectedValue(Object.assign(new Error("x"), { code: "P2022" }));
    await expect(reprendreSansFenetre(LIGNE, RECUE)).resolves.toBeUndefined();
    expect(h.evenement).not.toHaveBeenCalled();
  });

  it("événement qui échoue → la reprise reste écrite, aucune exception", async () => {
    h.evenement.mockRejectedValue(new Error("boom"));
    await expect(reprendreSansFenetre(LIGNE, RECUE)).resolves.toBeUndefined();
    expect(h.maj).toHaveBeenCalledTimes(1);
  });

  it("le source n'envoie ni e-mail, ni Telegram, ni notification", () => {
    const src = readFileSync(join(__dirname, "..", "fenetre.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(src).not.toMatch(/enqueueEmail|telegram|notif/i);
  });
});
