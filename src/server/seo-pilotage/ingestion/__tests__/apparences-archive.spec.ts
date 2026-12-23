import { describe, expect, it, vi } from "vitest";

import type { GscLotResultat, GscSearchAnalyticsParams } from "@/server/content-gen/seo/gsc-client";
import { tacheApparences, type DepsApparences } from "../apparences";
import { alertesApparences, type ApparenceJourLue } from "../../alertes/apparences";
import {
  construireApparences,
  lireApparencesBrutes,
  lireApparencesJour,
} from "../../lecture-unique/apparences";

const ok = (rows: GscLotResultat["rows"] = []): GscLotResultat => ({
  etat: "ok",
  rows,
  complet: true,
});
const ligne = (cle: string, impressions: number) => ({
  keys: [cle],
  clicks: 1,
  impressions,
  ctr: 0.1,
  position: 3,
});

const maintenant = () => new Date("2026-11-27T10:00:00Z"); // fin définitive : 24/11
const env = { GSC_APPARENCES_ENABLED: "true", GSC_APPARENCES_ARCHIVE_ENABLED: "true" };

function fausseTable() {
  const lignes = new Map<string, Record<string, unknown>>();
  return {
    lignes,
    findMany: vi.fn(async (a?: { where?: { provisoire?: boolean; type?: { in: string[] } } }) =>
      [...lignes.values()].filter(
        (l) =>
          (a?.where?.provisoire === undefined || l["provisoire"] === a.where.provisoire) &&
          (!a?.where?.type || a.where.type.in.includes(String(l["type"]))),
      ),
    ),
    upsert: vi.fn(async (a: { create: Record<string, unknown>; update: object }) => {
      const k = `${(a.create["jour"] as Date).toISOString().slice(0, 10)}|${a.create["type"]}`;
      const avant = lignes.get(k);
      lignes.set(k, avant ? { ...avant, ...a.update } : { ...a.create });
    }),
  };
}

const recherche = vi.fn(async (p: GscSearchAnalyticsParams) => {
  if (p.type !== "web") return ok();
  if (p.dimensions[0] === "searchAppearance") return ok([ligne("JOB_LISTING", 9)]);
  if (p.dataState === "all") return ok([ligne("2026-11-25", 4)]);
  // Totaux du site : des données les 22, 23 et 24 ; l'apparence n'en a que le 22.
  if (!p.apparenceEquals) {
    return ok([ligne("2026-11-22", 100), ligne("2026-11-23", 100), ligne("2026-11-24", 100)]);
  }
  return ok([ligne("2026-11-22", 12)]);
});

function deps() {
  const store = new Map<string, unknown>();
  const table = fausseTable();
  const prisma = {
    contentGenConfig: {
      upsert: vi.fn(async (x: { where: { key: string }; create: { value: unknown } }) => {
        store.set(x.where.key, x.create.value);
      }),
    },
    gscApparenceJour: table,
  } as unknown as DepsApparences["prisma"];
  return { table, store, prisma };
}

describe("apparences : archive jour × type", () => {
  it("écrit les lignes datées, les zéros et les jours provisoires ; idempotent", async () => {
    const d = deps();
    await tacheApparences({ prisma: d.prisma, recherche, env, maintenant });
    const lire = (j: string) => d.table.lignes.get(`${j}|JOB_LISTING`);
    expect(lire("2026-11-22")).toMatchObject({ impressions: 12, clics: 1, provisoire: false });
    expect(lire("2026-11-23")).toMatchObject({ impressions: 0, provisoire: false });
    expect(lire("2026-11-24")).toMatchObject({ impressions: 0, provisoire: false });
    expect(lire("2026-11-25")).toMatchObject({ impressions: 4, provisoire: true });
    const n = d.table.lignes.size;
    await tacheApparences({ prisma: d.prisma, recherche, env, maintenant });
    expect(d.table.lignes.size).toBe(n);
    expect(d.store.has("gsc:apparences")).toBe(true);
  });

  it("type disparu de la réponse de Google : l'historique reste, les nouveaux jours valent 0, l'alerte part", async () => {
    const d = deps();
    const jour = (i: number) =>
      new Date(Date.parse("2026-11-24T00:00:00Z") - i * 86_400_000).toISOString().slice(0, 10);
    // Archive existante : 40 affichages par jour jusqu'au 22/11, puis le 23/11 encore provisoire.
    for (let i = 1; i <= 32; i++) {
      d.table.lignes.set(`${jour(i)}|FAQ`, {
        jour: new Date(`${jour(i)}T00:00:00Z`),
        type: "FAQ",
        clics: 1,
        impressions: 40,
        ctr: 0.1,
        position: 3,
        provisoire: i === 1,
      });
    }
    await tacheApparences({ prisma: d.prisma, recherche, env, maintenant });
    const lire = (j: string) => d.table.lignes.get(`${j}|FAQ`);
    expect(lire("2026-11-22")).toMatchObject({ impressions: 40, clics: 1, provisoire: false });
    expect(lire(jour(32))).toMatchObject({ impressions: 40 });
    expect(lire("2026-11-23")).toMatchObject({ impressions: 0, provisoire: false });
    expect(lire("2026-11-24")).toMatchObject({ impressions: 0, provisoire: false });
    const lues = await lireApparencesBrutes(d.prisma, maintenant());
    expect(alertesApparences(lues, maintenant()).map((a) => a.cle)).toContain("apparence-zero:FAQ");
  });

  it("drapeau éteint : aucune écriture en table", async () => {
    const d = deps();
    await tacheApparences({
      prisma: d.prisma,
      recherche,
      env: { GSC_APPARENCES_ENABLED: "true" },
      maintenant,
    });
    expect(d.table.upsert).not.toHaveBeenCalled();
  });

  it("table absente (P2021) : la tâche réussit et la clé reste écrite", async () => {
    const d = deps();
    d.table.findMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await tacheApparences({ prisma: d.prisma, recherche, env, maintenant });
    expect(r).toMatchObject({ issue: "fait" });
    expect(d.store.has("gsc:apparences")).toBe(true);
  });
});

/** `recents` = impressions des derniers jours (du plus ancien au plus récent), précédés de 28 j à `ref`. */
function serie(ref: number, recents: number[], type = "JOB_LISTING"): ApparenceJourLue[] {
  const fin = Date.parse("2026-11-24T00:00:00Z");
  const valeurs = [...Array<number>(28).fill(ref), ...recents];
  return valeurs.map((impressions, i) => ({
    jour: new Date(fin - (valeurs.length - 1 - i) * 86_400_000).toISOString().slice(0, 10),
    type,
    clics: 0,
    impressions,
    provisoire: false,
  }));
}

describe("apparences : détecteur", () => {
  const m = maintenant();
  it("baisse de plus de 20 % sur 3 jours : alerte", () => {
    const a = alertesApparences(serie(40, [30, 20, 10]), m);
    expect(a.map((x) => x.cle)).toEqual(["apparence-baisse:JOB_LISTING"]);
  });
  it("série stable ou petit volume : rien", () => {
    expect(alertesApparences(serie(40, [38, 41, 39]), m)).toEqual([]);
    expect(alertesApparences(serie(8, [2, 2, 2]), m)).toEqual([]);
  });
  it("2 jours à 0 avec une référence d'au moins 5 : alerte grave", () => {
    const a = alertesApparences(serie(8, [8, 0, 0]), m);
    expect(a.map((x) => [x.cle, x.grave])).toEqual([["apparence-zero:JOB_LISTING", true]]);
    expect(alertesApparences(serie(2, [2, 0, 0]), m)).toEqual([]);
  });
  it("les jours provisoires n'alertent pas ; données vieilles ou illisibles : silence", () => {
    const provisoires = serie(40, [0, 0, 0]).map((l, i) => ({ ...l, provisoire: i >= 28 }));
    expect(alertesApparences(provisoires, m)).toEqual([]);
    expect(alertesApparences(serie(40, [0, 0, 0]), new Date("2026-12-20T00:00:00Z"))).toEqual([]);
    expect(alertesApparences(null, m)).toEqual([]);
  });
});

/** Série datée finissant le `fin`, `n` jours ; `valeur(date, i depuis la fin)`. */
function calendrier(
  fin: string,
  n: number,
  valeur: (d: Date, depuisFin: number) => number,
): ApparenceJourLue[] {
  return Array.from({ length: n }, (_, i) => {
    const depuisFin = n - 1 - i;
    const d = new Date(Date.parse(`${fin}T00:00:00Z`) - depuisFin * 86_400_000);
    return {
      jour: d.toISOString().slice(0, 10),
      type: "JOB_LISTING",
      clics: 0,
      impressions: valeur(d, depuisFin),
      provisoire: false,
    };
  });
}
const finDeSemaine = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

describe("apparences : mêmes jours de semaine", () => {
  // Du mardi 17 au lundi 23/11 : chaque jour de la semaine sert une fois de dernier jour.
  const fins = [17, 18, 19, 20, 21, 22, 23].map((j) => `2026-11-${j}`);
  it("série à creux de week-end : aucune alerte", () => {
    for (const fin of fins) {
      const s = calendrier(fin, 40, (d) => (finDeSemaine(d) ? 30 : 100));
      expect(alertesApparences(s, maintenant()), fin).toEqual([]);
    }
  });
  it("aucun affichage le week-end d'habitude : pas de « disparu »", () => {
    for (const fin of fins) {
      const s = calendrier(fin, 40, (d) => (finDeSemaine(d) ? 0 : 40));
      expect(alertesApparences(s, maintenant()), fin).toEqual([]);
    }
  });
  it("vraie chute après un creux de week-end : alerte", () => {
    const s = calendrier("2026-11-23", 40, (d, i) => (i < 3 ? 10 : finDeSemaine(d) ? 30 : 100));
    expect(alertesApparences(s, maintenant()).map((a) => a.cle)).toEqual([
      "apparence-baisse:JOB_LISTING",
    ]);
  });
  it("série 14 puis 2 (fiche P-mesure-2) : alerte", () => {
    const s = calendrier("2026-11-23", 40, (_, i) => (i < 3 ? 2 : 14));
    expect(alertesApparences(s, maintenant()).map((a) => a.cle)).toEqual([
      "apparence-baisse:JOB_LISTING",
    ]);
  });
  it("petit volume, baisse modérée : bruit, rien", () => {
    const s = calendrier("2026-11-23", 40, (_, i) => (i < 3 ? 9 : 14));
    expect(alertesApparences(s, maintenant())).toEqual([]);
  });
});

describe("apparences : échecs tracés et liste coupée", () => {
  const avecWarn = async (f: () => Promise<unknown>) => {
    const w = vi.spyOn(console, "warn").mockImplementation(() => {});
    await f();
    const textes = w.mock.calls.map((c) => String(c[0])).join("\n");
    w.mockRestore();
    return textes;
  };
  const refuse = (quoi: (p: GscSearchAnalyticsParams) => boolean) =>
    vi.fn(async (p: GscSearchAnalyticsParams) =>
      quoi(p) ? ({ etat: "quota", rows: [], complet: false } as GscLotResultat) : recherche(p),
    );

  it("totaux refusés : rien d'archivé, la tâche échoue (pas verte), le relevé reste écrit", async () => {
    const d = deps();
    const r = refuse((p) => p.type === "web" && p.dimensions[0] === "date" && !p.apparenceEquals);
    const t = await avecWarn(() =>
      expect(tacheApparences({ prisma: d.prisma, recherche: r, env, maintenant })).rejects.toThrow(
        /archive/,
      ),
    );
    expect(d.table.upsert).not.toHaveBeenCalled();
    expect(d.store.has("gsc:apparences")).toBe(true);
    expect(t).toContain("quota");
  });
  it("relevé récent refusé : jours définitifs gardés, aucun provisoire, journalisé", async () => {
    for (const filtre of [false, true]) {
      const d = deps();
      const r = refuse((p) => p.dataState === "all" && Boolean(p.apparenceEquals) === filtre);
      const t = await avecWarn(() =>
        tacheApparences({ prisma: d.prisma, recherche: r, env, maintenant }),
      );
      const ecrites = [...d.table.lignes.values()];
      expect(ecrites.length).toBeGreaterThan(0);
      expect(ecrites.every((l) => l["provisoire"] === false)).toBe(true);
      expect(t).toContain("récents");
    }
  });
  it("lecture en échec : null et journalisé", async () => {
    const prisma = { gscApparenceJour: { findMany: vi.fn().mockRejectedValue(new Error("x")) } };
    const t = await avecWarn(async () => {
      expect(await lireApparencesBrutes(prisma as never, maintenant())).toBeNull();
    });
    expect(t).toContain("illisible");
  });
  it("liste d'apparences coupée : aucun zéro pour un type non interrogé", async () => {
    const d = deps();
    d.table.lignes.set("2026-11-21|ABSENT", {
      jour: new Date("2026-11-21T00:00:00Z"),
      type: "ABSENT",
      impressions: 40,
      provisoire: false,
    });
    const noms = Array.from({ length: 21 }, (_, i) => ligne(`T${i}`, 1));
    const coupee = vi.fn(async (p: GscSearchAnalyticsParams) =>
      p.type === "web" && p.dimensions[0] === "searchAppearance" ? ok(noms) : recherche(p),
    );
    await tacheApparences({ prisma: d.prisma, recherche: coupee, env, maintenant });
    expect([...d.table.lignes.keys()].filter((k) => k.endsWith("|ABSENT"))).toEqual([
      "2026-11-21|ABSENT",
    ]);
  });
});

describe("apparences : lecture pour l'écran", () => {
  it("un bloc par type, moyennes 3 j et 28 j", () => {
    const v = construireApparences(serie(40, [30, 20, 10]));
    expect(v.dernierJour).toBe("2026-11-24");
    expect(v.types[0]).toMatchObject({ type: "JOB_LISTING", moyenne3: 20, reference28: 40 });
  });
  it("table absente : null", async () => {
    const prisma = {
      gscApparenceJour: { findMany: vi.fn().mockRejectedValue({ code: "P2021" }) },
    };
    expect(await lireApparencesJour(prisma as never, maintenant())).toBeNull();
  });
});

describe("apparences : jours fériés français écartés", () => {
  const m = () => new Date("2026-11-14T10:00:00Z");
  it("un 11 novembre sans affichage ne fait ni baisse ni « disparu »", () => {
    const baisse = calendrier("2026-11-12", 40, (d) => (d.getUTCDate() === 11 ? 0 : 40));
    expect(alertesApparences(baisse, m())).toEqual([]);
    const zero = calendrier("2026-11-11", 40, (d) =>
      d.getUTCDate() === 11 || d.getUTCDate() === 10 ? 0 : 40,
    );
    expect(alertesApparences(zero, m()).map((a) => a.cle)).not.toContain(
      "apparence-zero:JOB_LISTING",
    );
  });
  it("une vraie chute autour d'un férié alerte toujours", () => {
    const s = calendrier("2026-11-13", 40, (_, i) => (i < 4 ? 5 : 40));
    expect(alertesApparences(s, m()).map((a) => a.cle)).toEqual(["apparence-baisse:JOB_LISTING"]);
  });
});
