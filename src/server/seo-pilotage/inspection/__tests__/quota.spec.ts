import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  CLE_QUOTA_PREFIXE,
  DEBIT_MAX_PAR_MINUTE,
  PLAFOND_JOUR,
  QUOTA_PAR_USAGE,
  PLAFOND_AUTOMATIQUE,
  cleQuota,
  cleQuotaAncienne,
  consommationParUsage,
  jourPacifique,
  reserverInspections,
  reserverSuivi,
  partRotation,
  magasinQuotaRedis,
  type MagasinQuota,
} from "../quota";

/** Magasin en mémoire, même contrat que l'atomique Redis : table d'usages → compte. */
function magasin(): MagasinQuota & { etat: Map<string, Record<string, number>> } {
  const etat = new Map<string, Record<string, number>>();
  return {
    etat,
    reserver: async (cle, usage, n, plafondUsage, plafondTotal, cleAncienne) => {
      const h = etat.get(cle) ?? {};
      const a = cleAncienne ? (etat.get(cleAncienne) ?? {}) : {};
      const total = [...Object.values(h), ...Object.values(a)].reduce((x, y) => x + y, 0);
      const deja = (h[usage] ?? 0) + (a[usage] ?? 0);
      const accorde = Math.max(0, Math.min(n, plafondUsage - deja, plafondTotal - total));
      h[usage] = (h[usage] ?? 0) + accorde;
      etat.set(cle, h);
      return accorde;
    },
    lire: async (cles) => {
      const somme: Record<string, number> = {};
      for (const c of cles)
        for (const [k, v] of Object.entries(etat.get(c) ?? {})) somme[k] = (somme[k] ?? 0) + v;
      return somme;
    },
  };
}

describe("quota d'inspection partagé", () => {
  it("répartit 2 000 : 150 / 200 / 100 / 150 / 1 000 / 200 / 200 (hors liste dans la rotation)", () => {
    const { hors_liste, familles, ...usages } = QUOTA_PAR_USAGE;
    expect(usages).toEqual({
      suivi: 150,
      verificateur: 200,
      enrichis: 100,
      diagnostic: 150,
      rotation: 1000,
      manuel: 200,
      reserve: 200,
    });
    expect(hors_liste).toBe(300);
    expect(familles).toBe(50);
    expect(PLAFOND_JOUR).toBe(2000);
    expect(Object.values(usages).reduce((a, b) => a + b, 0)).toBe(PLAFOND_JOUR);
    // Hors liste allumé : la rotation cède exactement sa part, la somme ne bouge pas.
    const { reserve, ...auto } = usages;
    expect(PLAFOND_AUTOMATIQUE).toBe(PLAFOND_JOUR - reserve);
    expect(
      partRotation(true, true) +
        hors_liste +
        familles +
        (Object.values(auto).reduce((a, b) => a + b, 0) - auto.rotation),
    ).toBe(PLAFOND_AUTOMATIQUE);
    expect(DEBIT_MAX_PAR_MINUTE).toBe(300);
    expect(DEBIT_MAX_PAR_MINUTE).toBeLessThanOrEqual(300);
  });

  it("le jour est celui du Pacifique, clé par propriété et par jour", () => {
    // 2026-11-27 07:30 UTC = 26 novembre 23:30 à Los Angeles
    expect(jourPacifique(new Date("2026-11-27T07:30:00Z"))).toBe("2026-11-26");
    expect(jourPacifique(new Date("2026-11-27T08:30:00Z"))).toBe("2026-11-27");
    expect(cleQuota("2026-11-27", "p1")).toBe(`${CLE_QUOTA_PREFIXE}p1:2026-11-27`);
    expect(cleQuotaAncienne("2026-11-27")).toBe(`${CLE_QUOTA_PREFIXE}2026-11-27`);
    expect(CLE_QUOTA_PREFIXE).toBe("gsc:inspection:quota:");
  });

  it("refuse au plafond de l'usage, et accorde le reste d'une demande partielle", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    expect(await reserverInspections(m, "rotation", 600, maintenant)).toBe(600);
    expect(await reserverInspections(m, "rotation", 600, maintenant)).toBe(400);
    expect(await reserverInspections(m, "rotation", 1, maintenant)).toBe(0);
  });

  it("un usage plein ne prend pas sur un autre", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    await reserverInspections(m, "rotation", 1000, maintenant);
    expect(await reserverInspections(m, "suivi", 500, maintenant)).toBe(150);
    expect(await reserverInspections(m, "manuel", 500, maintenant)).toBe(200);
    expect(await reserverInspections(m, "verificateur", 500, maintenant)).toBe(200);
    expect(await reserverInspections(m, "enrichis", 500, maintenant)).toBe(100);
    expect(await reserverInspections(m, "diagnostic", 500, maintenant)).toBe(150);
    expect(await reserverInspections(m, "rotation", 1, maintenant)).toBe(0);
  });

  it("la réserve n'est jamais prise automatiquement, même quand tout le reste est consommé", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    // @ts-expect-error la réserve n'est pas un usage automatique
    expect(await reserverInspections(m, "reserve", 50, maintenant)).toBe(0);
    expect(m.etat.size).toBe(0);
    for (const u of [
      "suivi",
      "verificateur",
      "enrichis",
      "diagnostic",
      "rotation",
      "manuel",
    ] as const) {
      await reserverInspections(m, u, 5000, maintenant);
    }
    const h = [...m.etat.values()][0]!;
    expect(Object.values(h).reduce((a, b) => a + b, 0)).toBe(PLAFOND_AUTOMATIQUE);
    expect(h["reserve"]).toBeUndefined();
  });

  it("un ancien worker (rotation 1 400, ancienne clé) est additionné : le total ne dépasse pas", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    m.etat.set(cleQuotaAncienne("2026-11-27"), { rotation: 700, manuel: 100 });
    // 700 déjà pris sur l'ancienne clé : il ne reste que 300 à la rotation, 100 au manuel.
    expect(await reserverInspections(m, "rotation", 5000, maintenant)).toBe(300);
    expect(await reserverInspections(m, "manuel", 5000, maintenant)).toBe(100);
    // Les écritures vont à la nouvelle clé seulement.
    expect(m.etat.get(cleQuotaAncienne("2026-11-27"))).toEqual({ rotation: 700, manuel: 100 });
    // La somme des deux clés reste ≤ plafond automatique.
    expect(await reserverInspections(m, "suivi", 5000, maintenant)).toBe(150);
    const m2 = magasin();
    m2.etat.set(cleQuotaAncienne("2026-11-27"), { rotation: 1700 });
    expect(await reserverInspections(m2, "suivi", 5000, maintenant)).toBe(100);
  });

  it("lecture « consommation par usage » : anciennes et nouvelles clés additionnées", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    m.etat.set(cleQuotaAncienne("2026-11-27"), { suivi: 40 });
    await reserverInspections(m, "suivi", 10, maintenant);
    await reserverInspections(m, "rotation", 25, maintenant);
    const lignes = await consommationParUsage(m, maintenant, { horsListeActif: true });
    if (!lignes) throw new Error("lecture attendue");
    const par = Object.fromEntries(lignes.map((l) => [l.usage, l]));
    expect(par["suivi"]).toEqual({ usage: "suivi", plafond: 150, consomme: 50, reste: 100 });
    expect(par["rotation"]).toMatchObject({ plafond: 700, consomme: 25, reste: 675 });
    expect(par["reserve"]).toMatchObject({ plafond: 200, consomme: 0 });
    expect(lignes).toHaveLength(Object.keys(QUOTA_PAR_USAGE).length);
  });

  it("propriétés distinctes : compteurs distincts", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    await reserverInspections(m, "manuel", 200, maintenant, { propriete: "a" });
    expect(await reserverInspections(m, "manuel", 200, maintenant, { propriete: "b" })).toBe(200);
  });

  it("un nouveau jour Pacifique repart de zéro", async () => {
    const m = magasin();
    await reserverInspections(m, "rotation", 1000, new Date("2026-11-27T12:00:00Z"));
    expect(await reserverInspections(m, "rotation", 10, new Date("2026-11-28T12:00:00Z"))).toBe(10);
  });

  it("une demande nulle ou négative ne réserve rien", async () => {
    const m = magasin();
    expect(await reserverInspections(m, "rotation", 0, new Date())).toBe(0);
    expect(await reserverInspections(m, "rotation", -5, new Date())).toBe(0);
    expect(m.etat.size).toBe(0);
  });
});

describe("suivi après publication sur le compteur partagé", () => {
  it("passe par la même clé que la rotation, plafonné à 150", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    expect(await reserverSuivi(m, 100, 200, maintenant)).toBe(100);
    expect(await reserverSuivi(m, 100, 200, maintenant)).toBe(50);
    expect(await reserverSuivi(m, 1, 9999, maintenant)).toBe(0);
    expect([...m.etat.keys()]).toEqual(["gsc:inspection:quota:axion-ia.com:2026-11-27"]);
  });

  it("respecte un plafond d'appelant plus bas", async () => {
    expect(await reserverSuivi(magasin(), 10, 3, new Date())).toBe(3);
  });

  it("le magasin Redis appelle un script atomique sur la clé du jour", async () => {
    const evalMock = vi.fn().mockResolvedValue(7);
    const r = await magasinQuotaRedis({ eval: evalMock }).reserver(
      "k",
      "rotation",
      10,
      1000,
      1800,
      "ancienne",
    );
    expect(r).toBe(7);
    const args = evalMock.mock.calls[0]!;
    expect(String(args[0])).toContain("HINCRBY");
    expect(String(args[0])).toContain("KEYS[k]");
    expect(args.slice(1)).toEqual([2, "k", "ancienne", "rotation", 10, 1000, 1800]);
  });
});

describe("part « hors liste » du quota partagé (K4)", () => {
  const maintenant = new Date("2026-11-27T12:00:00Z");

  it("hors liste éteint : la rotation garde ses 1 000", async () => {
    expect(partRotation(false)).toBe(1000);
    const m = magasin();
    expect(await reserverInspections(m, "rotation", 5000, maintenant)).toBe(1000);
  });

  it("hors liste allumé : 700 pour la rotation + 300 hors liste", async () => {
    expect(partRotation(true)).toBe(700);
    const m = magasin();
    const options = { horsListeActif: true };
    expect(await reserverInspections(m, "rotation", 5000, maintenant, options)).toBe(700);
    expect(await reserverInspections(m, "hors_liste", 5000, maintenant, options)).toBe(300);
    expect(await reserverInspections(m, "hors_liste", 1, maintenant, options)).toBe(0);
  });

  it("l'option ne change rien aux autres usages", async () => {
    const m = magasin();
    expect(await reserverInspections(m, "suivi", 500, maintenant, { horsListeActif: true })).toBe(
      150,
    );
    expect(await reserverInspections(m, "manuel", 500, maintenant, { horsListeActif: true })).toBe(
      200,
    );
  });

  it("le script Lua somme TOUS les champs du hash (un champ inconnu compte), des deux clés", () => {
    const src = readFileSync("src/server/seo-pilotage/inspection/quota.ts", "utf8");
    expect(src).toContain("for i = 1, #h, 2 do");
    expect(src).toContain("total = total + v");
  });
});

describe("consommation par usage sans lecture du magasin", () => {
  it("rend null, jamais un faux zéro", async () => {
    const magasin = { reserver: async () => 0 };
    expect(await consommationParUsage(magasin, new Date("2026-12-10T12:00:00Z"))).toBeNull();
  });
});
