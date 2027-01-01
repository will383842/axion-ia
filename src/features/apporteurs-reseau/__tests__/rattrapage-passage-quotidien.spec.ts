// Lot A2 : le passage quotidien du réseau manqué pendant un arrêt du worker est rejoué UNE fois à son
// retour. Passage prévu à 07:00 UTC (`PATTERN_RESEAU_QUOTIDIEN`). Dates inventées.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Tache = {
  name: string;
  data: Record<string, unknown>;
  timestamp: number;
  delay: number;
  id?: string | undefined;
};
const h = vi.hoisted(() => ({
  cles: new Map<string, string>(),
  panne: false,
  taches: [] as Tache[],
  ajouts: [] as Tache[],
  fileEnPanne: false,
  ajoutEnPanne: false,
  apresLectureDeLaFile: null as null | (() => void),
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    get: async (k: string) => {
      if (h.panne) throw new Error("redis injoignable");
      return h.cles.get(k) ?? null;
    },
    set: async (k: string, v: string, ...options: unknown[]) => {
      if (h.panne) throw new Error("redis injoignable");
      if (options.includes("NX") && h.cles.has(k)) return null;
      h.cles.set(k, v);
      return "OK";
    },
    del: async (k: string) => void h.cles.delete(k),
  },
}));
vi.mock("@/server/queue/queues", () => ({
  PATTERN_RESEAU_QUOTIDIEN: "0 7 * * *",
  apporteurCronsQueue: {
    getJobs: async () => {
      if (h.fileEnPanne) throw new Error("file injoignable");
      const vues = [...h.taches];
      h.apresLectureDeLaFile?.();
      return vues;
    },
    // Comme BullMQ : un identifiant déjà pris n'ajoute rien.
    add: async (name: string, data: Record<string, unknown>, opts: { jobId: string }) => {
      if (h.ajoutEnPanne) throw new Error("ajout refusé");
      if (h.taches.some((t) => t.id === opts.jobId)) return;
      const t = { name, data, id: opts.jobId, timestamp: Date.now(), delay: 0 };
      h.taches.push(t);
      h.ajouts.push(t);
    },
  },
}));

import { rattraperPassageQuotidien } from "../rattrapage-passage-quotidien";
import { PREFIXE_PASSAGE } from "../surveillance-horloge";

const a = (iso: string) => new Date(iso);
const reussi = (iso: string) => h.cles.set(`${PREFIXE_PASSAGE}reseau-quotidien`, iso);
const tache = (iso: string, plus: Partial<Tache> = {}): Tache => ({
  name: "reseau-quotidien",
  data: { type: "reseau-quotidien" },
  timestamp: Date.parse(iso),
  delay: 0,
  ...plus,
});
const passer = (iso: string) => {
  vi.setSystemTime(a(iso));
  return rattraperPassageQuotidien(a(iso));
};

beforeEach(() => {
  vi.useFakeTimers();
  h.cles.clear();
  h.panne = false;
  h.taches = [];
  h.ajouts = [];
  h.fileEnPanne = false;
  h.ajoutEnPanne = false;
  h.apresLectureDeLaFile = null;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("rattrapage du passage quotidien du réseau", () => {
  it("arrêté de 06:50 à 06:58 : avant l'heure prévue, rien", async () => {
    await expect(passer("2027-01-12T06:58:00Z")).resolves.toBe("trop-tot");
    expect(h.ajouts).toEqual([]);
  });

  it("arrêté de 06:55 à 07:20 : un rattrapage, de la même forme que la tâche normale", async () => {
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("ajoute");
    expect(h.ajouts).toHaveLength(1);
    expect(h.ajouts[0]).toMatchObject({
      name: "reseau-quotidien",
      id: "rattrapage-reseau-quotidien-2027-01-12",
      data: { type: "reseau-quotidien", tick: "2027-01-12T07:20:00.000Z" },
    });
    expect(Object.keys(h.ajouts[0]!.data).sort()).toEqual(["tick", "type"]);
    expect(h.ajouts[0]!.id).not.toContain(":");
  });

  it("arrêté de 07:05 à 07:30, passage réussi à 07:00 : rien", async () => {
    reussi("2027-01-12T07:00:41Z");
    await expect(passer("2027-01-12T07:30:00Z")).resolves.toBe("deja-passe");
    expect(h.ajouts).toEqual([]);
  });

  it("la réussite de la veille ne vaut pas pour aujourd'hui", async () => {
    reussi("2027-01-11T07:00:41Z");
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("ajoute");
  });

  it("redémarrages à 07:20 puis 07:25 : un seul passage", async () => {
    await passer("2027-01-12T07:20:00Z");
    await expect(passer("2027-01-12T07:25:00Z")).resolves.toBe("deja-en-file");
    expect(h.ajouts).toHaveLength(1);
  });

  it("rattrapage terminé avec une étape en erreur puis effacé de la file : pas de second", async () => {
    await passer("2027-01-12T07:20:00Z");
    h.taches = [];
    await expect(passer("2027-01-12T09:00:00Z")).resolves.toBe("deja-tente");
    expect(h.ajouts).toHaveLength(1);
  });

  it("arrêté toute la journée, retour le lendemain à 06:00 : rien pour la veille", async () => {
    await expect(passer("2027-01-13T06:00:00Z")).resolves.toBe("trop-tot");
    expect(h.ajouts).toEqual([]);
  });

  it.each([
    ["encore en cours au redémarrage", tache("2027-01-11T07:00:00Z", { delay: 86_400_000 })],
    ["remis en file par BullMQ", tache("2027-01-12T07:00:00Z")],
    ["échu, encore en attente différée", tache("2027-01-11T07:00:00Z", { delay: 86_400_000 })],
  ])("passage normal %s : non doublé", async (_cas, t) => {
    h.taches = [t];
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("deja-en-file");
    expect(h.ajouts).toEqual([]);
  });

  it("le passage de demain, en attente, et les autres tâches ne retiennent rien", async () => {
    h.taches = [
      tache("2027-01-12T07:00:00Z", { delay: 86_400_000 }),
      tache("2027-01-12T07:15:00Z", { name: "invitation-auto", data: {} }),
    ];
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("ajoute");
  });

  it("passage normal qui réussit pendant la lecture de la file : rien", async () => {
    h.apresLectureDeLaFile = () => reussi("2027-01-12T07:20:00Z");
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("deja-passe");
    expect(h.ajouts).toEqual([]);
  });

  it.each([
    ["hiver, Paris = UTC+1", "2027-01-12", "06:59", "07:00"],
    ["passage à l'heure d'été", "2027-03-28", "06:59", "07:00"],
    ["été, Paris = UTC+2", "2027-07-14", "06:59", "07:00"],
    ["passage à l'heure d'hiver", "2027-10-31", "06:59", "07:00"],
  ])("%s : prévu à 07:00 UTC, identifiant du jour de Paris", async (_cas, jour, avant, apres) => {
    await expect(passer(`${jour}T${avant}:00Z`)).resolves.toBe("trop-tot");
    await expect(passer(`${jour}T${apres}:00Z`)).resolves.toBe("ajoute");
    expect(h.ajouts[0]!.id).toBe(`rattrapage-reseau-quotidien-${jour}`);
  });

  it("retour à 22:30 UTC l'été (déjà le lendemain à Paris) : le jour du passage manqué, sans bloquer le suivant", async () => {
    await passer("2027-07-14T22:30:00Z");
    expect(h.ajouts[0]!.id).toBe("rattrapage-reseau-quotidien-2027-07-14");
    h.taches = [];
    await expect(passer("2027-07-15T07:20:00Z")).resolves.toBe("ajoute");
  });

  it.each([
    ["Redis illisible", () => (h.panne = true)],
    ["file illisible", () => (h.fileEnPanne = true)],
  ])("%s : rien d'ajouté, avertissement, aucune exception", async (_cas, casser) => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
    casser();
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("illisible");
    expect(h.ajouts).toEqual([]);
    expect(journal).toHaveBeenCalledOnce();
  });

  it("ajout refusé : le redémarrage suivant peut réessayer", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.ajoutEnPanne = true;
    await expect(passer("2027-01-12T07:20:00Z")).resolves.toBe("illisible");
    h.ajoutEnPanne = false;
    await expect(passer("2027-01-12T07:25:00Z")).resolves.toBe("ajoute");
  });
});
