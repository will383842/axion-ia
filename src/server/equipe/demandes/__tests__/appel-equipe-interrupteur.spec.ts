// L'interrupteur de la saisie d'appel par l'équipe est celui de la console des appels : éteint par défaut,
// et éteint aussi quand la lecture échoue.
import { beforeEach, describe, expect, it, vi } from "vitest";

const lire = vi.hoisted(() => vi.fn());

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { consoleAppels: "equipe.console_appels" },
  interrupteurEquipeActif: lire,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));

import { depsParDefaut } from "../appel-equipe";

const extra = { session: async () => null, revalider: () => undefined };

describe("interrupteur de la saisie d'appel par l'équipe", () => {
  beforeEach(() => {
    lire.mockReset();
  });

  it("lit la clé « console des appels » ; allumé = vrai", async () => {
    lire.mockResolvedValue(true);
    expect(await depsParDefaut(extra).interrupteur()).toBe(true);
    expect(lire).toHaveBeenCalledWith("equipe.console_appels");
  });

  it("éteint = faux", async () => {
    lire.mockResolvedValue(false);
    expect(await depsParDefaut(extra).interrupteur()).toBe(false);
  });

  it("erreur de lecture = éteint", async () => {
    lire.mockImplementation(async () => {
      throw new Error("base");
    });
    expect(await depsParDefaut(extra).interrupteur()).toBe(false);
  });

  it("un interrupteur fourni par l'appelant garde la priorité", async () => {
    const d = depsParDefaut({ ...extra, interrupteur: async () => true });
    expect(await d.interrupteur()).toBe(true);
    expect(lire).not.toHaveBeenCalled();
  });
});
