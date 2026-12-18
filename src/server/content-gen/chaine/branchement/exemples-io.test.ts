import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lireExemplesRecentsSecteur, tachesDuSecteur } from "./exemples-io";

describe("lireExemplesRecentsSecteur", () => {
  it("interrupteur éteint : aucune lecture, null", async () => {
    const lire = vi.fn();
    const r = await lireExemplesRecentsSecteur("btp_immobilier", "j1", {
      actif: () => false,
      lire,
    });
    expect(r).toBeNull();
    expect(lire).not.toHaveBeenCalled();
  });

  it("assemble titres, tâches du secteur et tâches déjà utilisées (sans doublon)", async () => {
    const r = await lireExemplesRecentsSecteur("btp_immobilier", "j1", {
      actif: () => true,
      lire: async () => [
        { titre: "A", tache: "Devis" },
        { titre: "B", tache: "Devis" },
        { titre: "C" },
      ],
    });
    expect(r?.titresRecents).toEqual(["A", "B", "C"]);
    expect(r?.tachesDejaUtilisees).toEqual(["Devis"]);
    expect(r?.tachesSecteur.length).toBeGreaterThanOrEqual(8);
    expect(r?.tachesSecteur).toEqual(tachesDuSecteur("btp_immobilier"));
  });

  it("lecture en échec : null, jamais d'exception", async () => {
    const r = await lireExemplesRecentsSecteur("btp_immobilier", "j1", {
      actif: () => true,
      lire: async () => {
        throw new Error("boom");
      },
    });
    expect(r).toBeNull();
  });

  it("secteur inconnu : aucune tâche", () => {
    expect(tachesDuSecteur("inconnu")).toEqual([]);
    expect(tachesDuSecteur("__proto__")).toEqual([]);
  });
});
