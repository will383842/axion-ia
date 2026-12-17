import { describe, expect, it, vi } from "vitest";
import {
  ACTIONS_MASSE_INTERDITES,
  ActionMasseRefusee,
  MASSE_MAX_LIGNES,
  executerEnMasse,
  phraseRapportMasse,
} from "../actions-masse";

describe("actions en masse (IMP-23)", () => {
  it("garde par ligne : faits et refusés, avec motif", async () => {
    const executer = vi.fn(async () => undefined);
    const r = await executerEnMasse({
      action: "exporter",
      ids: ["a", "b", "c"],
      garde: (id) => (id === "b" ? "Demande en cours" : null),
      executer,
    });
    expect(r.faits).toEqual(["a", "c"]);
    expect(r.refuses).toEqual([{ id: "b", motif: "Demande en cours" }]);
    expect(executer).toHaveBeenCalledTimes(2);
    expect(phraseRapportMasse(r)).toBe("2 faites, 1 refusée sur 3.");
  });
  it("une ligne refusée par la garde n'est jamais exécutée (aucune dérogation)", async () => {
    const executer = vi.fn(async () => undefined);
    await executerEnMasse({ action: "x", ids: ["a"], garde: () => "Garde des demandes", executer });
    expect(executer).not.toHaveBeenCalled();
  });
  it.each(ACTIONS_MASSE_INTERDITES)("« %s » est interdite en masse", async (action) => {
    const executer = vi.fn(async () => undefined);
    await expect(
      executerEnMasse({ action, ids: ["a"], garde: () => null, executer }),
    ).rejects.toBeInstanceOf(ActionMasseRefusee);
    expect(executer).not.toHaveBeenCalled();
  });
  it("écarte les doublons, refuse le vide et l'excès", async () => {
    const r = await executerEnMasse({
      action: "x",
      ids: ["a", "a", " a "],
      garde: () => null,
      executer: async () => undefined,
    });
    expect(r.demandees).toBe(1);
    const base = { action: "x", garde: () => null, executer: async () => undefined };
    await expect(executerEnMasse({ ...base, ids: [] })).rejects.toThrow();
    const trop = Array.from({ length: MASSE_MAX_LIGNES + 1 }, (_, i) => `i${i}`);
    await expect(executerEnMasse({ ...base, ids: trop })).rejects.toThrow();
  });
  it("une exception de garde ou d'exécution devient un refus sans arrêter le lot", async () => {
    const r = await executerEnMasse({
      action: "x",
      ids: ["a", "b", "c"],
      garde: (id) => {
        if (id === "a") throw new Error("boum");
        return null;
      },
      executer: async (id) => {
        if (id === "b") throw new Error("boum");
      },
    });
    expect(r.faits).toEqual(["c"]);
    expect(r.refuses.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it.each(["Marquer_Verse", " marquer_verse ", "marquer-verse", "marquerVerse", "MARQUER VERSÉ"])(
    "variante « %s » du nom interdit refusée",
    async (action) => {
      await expect(
        executerEnMasse({ action, ids: ["a"], garde: () => null, executer: async () => undefined }),
      ).rejects.toBeInstanceOf(ActionMasseRefusee);
    },
  );
  it("une garde qui rend un texte vide ou undefined refuse (jamais d'ouverture par défaut)", async () => {
    const executer = vi.fn(async () => undefined);
    const r = await executerEnMasse({
      action: "x",
      ids: ["a", "b"],
      garde: ((id: string) => (id === "a" ? "" : undefined)) as never,
      executer,
    });
    expect(executer).not.toHaveBeenCalled();
    expect(r.refuses).toHaveLength(2);
  });
  it("200 lignes passent, 201 non ; garde asynchrone acceptée ; phrase au singulier", async () => {
    const base = { action: "x", executer: async () => undefined, garde: async () => null };
    const ok = Array.from({ length: MASSE_MAX_LIGNES }, (_, i) => `i${i}`);
    expect((await executerEnMasse({ ...base, ids: ok })).faits).toHaveLength(MASSE_MAX_LIGNES);
    await expect(executerEnMasse({ ...base, ids: [...ok, "z"] })).rejects.toThrow();
    expect(
      phraseRapportMasse({ demandees: 1, faits: [], refuses: [{ id: "a", motif: "m" }] }),
    ).toBe("0 faite, 1 refusée sur 1.");
  });
});
