// Relevé des interrupteurs SEO du worker : ce qu'il écrit, ce que la console en lit.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { INTERRUPTEURS_SEO } from "../registre";
import {
  chargerInterrupteurs,
  CLE_RELEVE_INTERRUPTEURS,
  publierReleveInterrupteurs,
  vueInterrupteurs,
} from "../releve";

const SHA = "a".repeat(40);
const AUTRE = "b".repeat(40);
const QUAND = new Date("2026-12-25T05:00:00.000Z");
const ALLUME = { CONTENT_PILOTAGE_SEO: "true", SOURCE_COMMIT: SHA };

function faux(enPlace: string | null = null) {
  const get = vi.fn(async (_c: string) => enPlace);
  const set = vi.fn(async (_c: string, _v: string) => "OK");
  const del = vi.fn(async (_c: string) => 1);
  return { get, set, del, redis: async () => ({ get, set, del }) };
}
const rien = async () => null;

async function releve(env: Record<string, string | undefined> = ALLUME): Promise<string> {
  const f = faux();
  await publierReleveInterrupteurs({ env, redis: f.redis, maintenant: QUAND });
  return f.set.mock.calls[0]![1];
}

const ligne = (vue: ReturnType<typeof vueInterrupteurs>, nom: string) =>
  vue.lignes.find((l) => l.nom === nom)!;

describe("worker : écriture au démarrage", () => {
  it("écrit la liste fermée, la date et le SHA, et rien d'autre", async () => {
    const f = faux();
    const env = {
      ...ALLUME,
      HOTE_ENABLED: "true",
      SEO_SONDES_ENABLED: " true",
      BING_WMT_API_KEY: "SENTINELLE-CLE",
      SEO_INVENTAIRE_ENABLED: "SENTINELLE-VALEUR",
      MAJ_ARTICLES_PAR_JOUR: "87",
    };
    await publierReleveInterrupteurs({ env, redis: f.redis, maintenant: QUAND });
    expect(f.set).toHaveBeenCalledOnce();
    const [cle, brut] = f.set.mock.calls[0]!;
    expect(cle).toBe(CLE_RELEVE_INTERRUPTEURS);
    expect(brut).not.toMatch(/SENTINELLE|87/);
    const o = JSON.parse(brut) as { etats: Record<string, unknown> };
    expect(Object.keys(o).sort()).toEqual(["ecritLe", "etats", "sha"]);
    expect(o).toMatchObject({ ecritLe: QUAND.toISOString(), sha: SHA });
    expect(Object.keys(o.etats).sort()).toEqual(INTERRUPTEURS_SEO.map((i) => i.nom).sort());
    expect(Object.values(o.etats).every((v) => typeof v === "boolean")).toBe(true);
    expect(o.etats).toMatchObject({
      HOTE_ENABLED: true,
      SEO_SONDES_ENABLED: false,
      SEO_INVENTAIRE_ENABLED: false,
    });
  });

  it("suivi éteint : n'écrit rien et retire l'ancien relevé, qui mentirait", async () => {
    for (const v of [undefined, "false", "TRUE"]) {
      const f = faux();
      await publierReleveInterrupteurs({ env: { CONTENT_PILOTAGE_SEO: v }, redis: f.redis });
      expect(f.set).not.toHaveBeenCalled();
      expect(f.del.mock.calls).toEqual([[CLE_RELEVE_INTERRUPTEURS]]);
    }
  });

  it("un SHA qui n'en est pas un n'est jamais recopié", async () => {
    const brut = await releve({ ...ALLUME, SOURCE_COMMIT: "HEAD" });
    expect(JSON.parse(brut)).toMatchObject({ sha: null });
  });

  it("AXION_IMAGE_SHA prime sur SOURCE_COMMIT", async () => {
    const brut = await releve({ ...ALLUME, AXION_IMAGE_SHA: AUTRE });
    expect(JSON.parse(brut)).toMatchObject({ sha: AUTRE });
  });

  it("AXION_IMAGE_SHA vide : SOURCE_COMMIT", async () => {
    const brut = await releve({ ...ALLUME, AXION_IMAGE_SHA: "" });
    expect(JSON.parse(brut)).toMatchObject({ sha: SHA });
  });

  it("une panne Redis (client, écriture, effacement) ne remonte jamais", async () => {
    const panne = async () => {
      throw new Error("ECONNREFUSED");
    };
    for (const env of [ALLUME, {}]) {
      const vite = { env, attentesMs: [1, 1] };
      await expect(
        publierReleveInterrupteurs({ ...vite, redis: panne as never }),
      ).resolves.toBeUndefined();
      await expect(
        publierReleveInterrupteurs({
          ...vite,
          redis: async () => ({ get: rien, set: panne, del: panne }),
        }),
      ).resolves.toBeUndefined();
    }
  });

  it("Redis en panne puis revenu : l'ancien relevé ne reste pas, la date est celle du démarrage", async () => {
    let brut = await releve(); // même version, HOTE_ENABLED éteint
    const pannes = vi.fn(async () => {
      if (pannes.mock.calls.length <= 2) throw new Error("ECONNREFUSED");
      return { get: rien, set: async (_c: string, v: string) => (brut = v), del: async () => 1 };
    });
    await publierReleveInterrupteurs({
      env: { ...ALLUME, HOTE_ENABLED: "true" },
      redis: pannes,
      maintenant: QUAND,
      attentesMs: [1, 1, 1],
    });
    expect(pannes).toHaveBeenCalledTimes(3); // et plus rien une fois écrit
    const vue = vueInterrupteurs({ SENTRY_RELEASE: SHA }, brut);
    expect(vue.worker).toMatchObject({ connu: true, ecritLe: QUAND.toISOString() });
    expect(ligne(vue, "HOTE_ENABLED").worker).toBe("allume");
  });

  it("Redis muet : compté comme une panne, puis retenté", async () => {
    const set = vi
      .fn<(c: string, v: string) => Promise<unknown>>()
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockResolvedValue("OK");
    await publierReleveInterrupteurs({
      env: ALLUME,
      redis: async () => ({ get: rien, set, del: vi.fn() }),
      delaiMs: 5,
      attentesMs: [1],
    });
    expect(set).toHaveBeenCalledTimes(2);
  });

  it("panne durable : quelques essais sur moins de deux minutes, puis abandon", async () => {
    vi.useFakeTimers();
    try {
      const panne = vi.fn(async () => Promise.reject(new Error("ECONNREFUSED")));
      const fini = publierReleveInterrupteurs({ env: ALLUME, redis: panne });
      await vi.advanceTimersByTimeAsync(0);
      expect(panne).toHaveBeenCalledOnce(); // le premier essai part tout de suite
      await vi.advanceTimersByTimeAsync(120_000);
      await fini;
      expect(panne).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("un ancien worker ne remplace ni n'efface un relevé plus récent que son démarrage", async () => {
    const neuf = JSON.stringify({ ecritLe: "2026-12-25T05:01:00.000Z", sha: SHA, etats: {} });
    for (const env of [ALLUME, {}]) {
      const f = faux(neuf);
      await publierReleveInterrupteurs({ env, redis: f.redis, maintenant: QUAND });
      expect(f.set).not.toHaveBeenCalled();
      expect(f.del).not.toHaveBeenCalled();
    }
  });

  it.each([
    ["plus ancien", JSON.stringify({ ecritLe: "2026-12-25T04:59:00.000Z" })],
    ["illisible", "{"],
    ["sans date", "{}"],
    ["daté du futur (horloge fausse)", JSON.stringify({ ecritLe: "2999-01-01T00:00:00.000Z" })],
  ])("un relevé %s est remplacé", async (_nom, enPlace) => {
    const f = faux(enPlace);
    await publierReleveInterrupteurs({ env: ALLUME, redis: f.redis, maintenant: QUAND });
    expect(f.set).toHaveBeenCalledOnce();
  });

  it("l'attente entre deux essais ne retient pas l'arrêt du worker", async () => {
    const minuteries: Array<{ ms: number; m: NodeJS.Timeout }> = [];
    const vrai = globalThis.setTimeout;
    const espion = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
      f: () => void,
      ms: number,
    ) => {
      const m = vrai(f, ms);
      minuteries.push({ ms, m });
      return m;
    }) as never);
    try {
      const panne = async () => Promise.reject(new Error("x"));
      const fini = publierReleveInterrupteurs({ env: ALLUME, redis: panne, attentesMs: [37] });
      await new Promise((ok) => setImmediate(ok));
      expect(minuteries.find((x) => x.ms === 37)?.m.hasRef()).toBe(false);
      await new Promise((ok) => vrai(ok, 60));
      await fini;
    } finally {
      espion.mockRestore();
    }
  });

  it("worker.ts le lance sans l'attendre", () => {
    const code = readFileSync("src/server/queue/worker.ts", "utf8");
    expect(code).toMatch(/^ {2}void publierReleveInterrupteurs\(\);$/m);
    expect(code).not.toMatch(/await publierReleveInterrupteurs/);
  });
});

describe("console : site et worker côte à côte", () => {
  const site = { SENTRY_RELEASE: SHA, CONTENT_PILOTAGE_SEO: "true" };

  it("même version : chaque côté dit ce qu'il voit, « sans objet » là où rien ne le lit", async () => {
    const brut = await releve({
      ...ALLUME,
      SOURCE_COMMIT: SHA.slice(0, 9),
      HOTE_ENABLED: "true",
      BING_RELEVE_ENABLED: "true",
    });
    const vue = vueInterrupteurs({ ...site, SEO_CONTROLES_CI: "true" }, brut);
    expect(vue.worker).toMatchObject({ connu: true, ecritLe: QUAND.toISOString() });
    expect(vue.lignes).toHaveLength(INTERRUPTEURS_SEO.length);
    expect(ligne(vue, "CONTENT_PILOTAGE_SEO")).toMatchObject({ site: "allume", worker: "allume" });
    expect(ligne(vue, "BING_RELEVE_ENABLED")).toMatchObject({ site: "eteint", worker: "allume" });
    expect(ligne(vue, "HOTE_ENABLED")).toMatchObject({ site: "sans-objet", worker: "allume" });
    expect(ligne(vue, "SEO_CONTROLES_CI")).toMatchObject({ site: "allume", worker: "sans-objet" });
  });

  it("lu d'un côté où on ne le pose pas : son vrai état, pas « sans objet »", async () => {
    const tous = Object.fromEntries(INTERRUPTEURS_SEO.map((i) => [i.nom, "true"]));
    const vue = vueInterrupteurs({ ...site, ...tous }, await releve({ ...ALLUME, ...tous }));
    expect(ligne(vue, "GSC_SITEMAPS_LECTURE_ENABLED").worker).toBe("allume");
    expect(ligne(vue, "DEPARTEMENTS_VIDES_NOINDEX_ENABLED").worker).toBe("allume");
    expect(ligne(vue, "SEO_EMPREINTES_ENABLED").site).toBe("allume");
    expect(ligne(vue, "KB_FACT_FUSION_THEMES").site).toBe("eteint"); // « true » n'est pas un thème
    // Posés des deux côtés, lus d'un seul.
    expect(ligne(vue, "CITABILITE_ENABLED")).toMatchObject({ site: "sans-objet" });
    expect(ligne(vue, "IDENTITE_SANS_DATE_CREATION_ENABLED").worker).toBe("sans-objet");
    // Lu par personne.
    expect(ligne(vue, "SEO_DEPLOIEMENTS_RELEVE_ENABLED")).toMatchObject({
      site: "sans-objet",
      worker: "sans-objet",
    });
  });

  it.each([
    ["absent", null, site],
    ["illisible", "{", site],
    ["illisible", "[]", site],
    ["illisible", JSON.stringify({ ecritLe: "hier", sha: SHA, etats: {} }), site],
    ["illisible", JSON.stringify({ ecritLe: QUAND.toISOString(), sha: SHA, etats: null }), site],
  ] as const)("relevé %s : worker « inconnu », jamais « éteint »", (raison, brut, env) => {
    const vue = vueInterrupteurs(env, brut);
    expect(vue.worker).toMatchObject({ connu: false, raison });
    expect(new Set(vue.lignes.map((l) => l.worker))).toEqual(new Set(["inconnu", "sans-objet"]));
  });

  it("autre version, ou version inconnue d'un côté : « inconnu », avec la raison", async () => {
    const brut = await releve({ ...ALLUME, SOURCE_COMMIT: AUTRE });
    const vue = vueInterrupteurs(site, brut);
    expect(vue.worker).toEqual({
      connu: false,
      raison: "autre-version",
      ecritLe: QUAND.toISOString(),
      shaWorker: AUTRE,
      shaSite: SHA,
    });
    expect(ligne(vue, "CONTENT_PILOTAGE_SEO").worker).toBe("inconnu");
    const memeSha = await releve();
    expect(vueInterrupteurs({ SENTRY_RELEASE: "dev" }, memeSha).worker.connu).toBe(false);
    const sansSha = await releve({ CONTENT_PILOTAGE_SEO: "true" });
    expect(vueInterrupteurs(site, sansSha).worker.connu).toBe(false);
  });

  it("un interrupteur absent du relevé est « inconnu », pas « éteint »", () => {
    const brut = JSON.stringify({
      ecritLe: QUAND.toISOString(),
      sha: SHA,
      etats: { HOTE_ENABLED: true, SEO_SONDES_ENABLED: "true" },
    });
    const vue = vueInterrupteurs(site, brut);
    expect(ligne(vue, "HOTE_ENABLED").worker).toBe("allume");
    expect(ligne(vue, "SEO_SONDES_ENABLED").worker).toBe("inconnu");
    expect(ligne(vue, "SEO_BATTEMENT_ENABLED").worker).toBe("inconnu");
  });

  it("Redis en panne ou muet : la page reçoit « illisible », sans attendre", async () => {
    const enPanne = await chargerInterrupteurs({
      env: site,
      redis: async () => ({ get: async () => Promise.reject(new Error("x")) }),
    });
    expect(enPanne.worker).toMatchObject({ connu: false, raison: "illisible" });
    const muet = await chargerInterrupteurs({
      env: site,
      redis: async () => ({ get: () => new Promise<string | null>(() => undefined) }),
      delaiMs: 5,
    });
    expect(muet.worker).toMatchObject({ connu: false, raison: "illisible" });
  });
});
