import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  CLE_QUOTA_PREFIXE,
  DEBIT_MAX_PAR_MINUTE,
  PLAFOND_JOUR,
  QUOTA_PAR_USAGE,
  cleQuota,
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
    reserver: async (cle, usage, n, plafondUsage, plafondTotal) => {
      const h = etat.get(cle) ?? {};
      const total = Object.values(h).reduce((a, b) => a + b, 0);
      const deja = h[usage] ?? 0;
      const accorde = Math.max(0, Math.min(n, plafondUsage - deja, plafondTotal - total));
      h[usage] = deja + accorde;
      etat.set(cle, h);
      return accorde;
    },
  };
}

describe("quota d'inspection partagé", () => {
  it("découpe 200 / 1 400 / 400 sous un plafond de 2 000", () => {
    expect(QUOTA_PAR_USAGE).toEqual({ suivi: 200, rotation: 1400, hors_liste: 400, manuel: 400 });
    expect(PLAFOND_JOUR).toBe(2000);
    // Hors liste éteint : suivi + rotation + manuel = 2 000. Allumé : la rotation cède 400.
    const { hors_liste, ...autres } = QUOTA_PAR_USAGE;
    expect(Object.values(autres).reduce((a, b) => a + b, 0)).toBe(PLAFOND_JOUR);
    expect(partRotation(true) + hors_liste + QUOTA_PAR_USAGE.suivi + QUOTA_PAR_USAGE.manuel).toBe(
      PLAFOND_JOUR,
    );
    expect(DEBIT_MAX_PAR_MINUTE).toBeLessThanOrEqual(300);
  });

  it("le jour est celui du Pacifique, clé unique par jour", () => {
    // 2026-11-27 07:30 UTC = 26 novembre 23:30 à Los Angeles
    expect(jourPacifique(new Date("2026-11-27T07:30:00Z"))).toBe("2026-11-26");
    expect(jourPacifique(new Date("2026-11-27T08:30:00Z"))).toBe("2026-11-27");
    expect(cleQuota("2026-11-27")).toBe(`${CLE_QUOTA_PREFIXE}2026-11-27`);
    expect(CLE_QUOTA_PREFIXE).toBe("gsc:inspection:quota:");
  });

  it("refuse au plafond de l'usage, et accorde le reste d'une demande partielle", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    expect(await reserverInspections(m, "rotation", 1000, maintenant)).toBe(1000);
    expect(await reserverInspections(m, "rotation", 1000, maintenant)).toBe(400);
    expect(await reserverInspections(m, "rotation", 1, maintenant)).toBe(0);
  });

  it("un usage ne mange pas le quota d'un autre", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    await reserverInspections(m, "rotation", 1400, maintenant);
    expect(await reserverInspections(m, "suivi", 500, maintenant)).toBe(200);
    expect(await reserverInspections(m, "manuel", 500, maintenant)).toBe(400);
  });

  it("le plafond total de 2 000 tient même si un usage est relevé", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    await reserverInspections(m, "manuel", 400, maintenant);
    await reserverInspections(m, "suivi", 200, maintenant);
    expect(await reserverInspections(m, "rotation", 5000, maintenant)).toBe(1400);
  });

  it("un nouveau jour Pacifique repart de zéro", async () => {
    const m = magasin();
    await reserverInspections(m, "rotation", 1400, new Date("2026-11-27T12:00:00Z"));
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
  it("passe par la même clé que la rotation, plafonné à 200", async () => {
    const m = magasin();
    const maintenant = new Date("2026-11-27T12:00:00Z");
    expect(await reserverSuivi(m, 150, 200, maintenant)).toBe(150);
    expect(await reserverSuivi(m, 100, 200, maintenant)).toBe(50);
    expect(await reserverSuivi(m, 1, 9999, maintenant)).toBe(0);
    expect([...m.etat.keys()]).toEqual(["gsc:inspection:quota:2026-11-27"]);
  });

  it("respecte un plafond d'appelant plus bas", async () => {
    expect(await reserverSuivi(magasin(), 10, 3, new Date())).toBe(3);
  });

  it("le magasin Redis appelle un script atomique sur la clé du jour", async () => {
    const evalMock = vi.fn().mockResolvedValue(7);
    const r = await magasinQuotaRedis({ eval: evalMock }).reserver("k", "rotation", 10, 1400, 2000);
    expect(r).toBe(7);
    const args = evalMock.mock.calls[0]!;
    expect(String(args[0])).toContain("HINCRBY");
    expect(args.slice(1)).toEqual([1, "k", "rotation", 10, 1400, 2000]);
  });
});

describe("part « hors liste » du quota partagé (K4)", () => {
  const maintenant = new Date("2026-11-27T12:00:00Z");

  it("hors liste éteint : la rotation garde ses 1 400", async () => {
    expect(partRotation(false)).toBe(1400);
    const m = magasin();
    expect(await reserverInspections(m, "rotation", 5000, maintenant)).toBe(1400);
  });

  it("hors liste allumé : 1 000 pour la rotation + 400 hors liste", async () => {
    expect(partRotation(true)).toBe(1000);
    const m = magasin();
    const options = { horsListeActif: true };
    expect(await reserverInspections(m, "rotation", 5000, maintenant, options)).toBe(1000);
    expect(await reserverInspections(m, "hors_liste", 5000, maintenant, options)).toBe(400);
    expect(await reserverInspections(m, "hors_liste", 1, maintenant, options)).toBe(0);
  });

  it("l'option ne change rien aux autres usages", async () => {
    const m = magasin();
    expect(await reserverInspections(m, "suivi", 500, maintenant, { horsListeActif: true })).toBe(
      200,
    );
    expect(await reserverInspections(m, "manuel", 500, maintenant, { horsListeActif: true })).toBe(
      400,
    );
  });

  it("un ancien worker (sans hors_liste, rotation à 1 400) et un nouveau ne dépassent pas 2 000 ensemble", async () => {
    const m = magasin();
    // Ancien code : rotation plafonnée à 1 400, ignore hors_liste.
    const ancien = await m.reserver(
      cleQuota(jourPacifique(maintenant)),
      "rotation",
      5000,
      1400,
      2000,
    );
    expect(ancien).toBe(1400);
    const nouveau = await reserverInspections(m, "hors_liste", 5000, maintenant, {
      horsListeActif: true,
    });
    const suivi = await reserverInspections(m, "suivi", 5000, maintenant);
    const manuel = await reserverInspections(m, "manuel", 5000, maintenant);
    const total = [...m.etat.values()].flatMap((h) => Object.values(h)).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(PLAFOND_JOUR);
    expect(nouveau + suivi + manuel).toBe(600);
  });

  it("le script Lua somme TOUS les champs du hash (un champ inconnu compte)", () => {
    // Le plafond total ne dépend pas de la liste des usages connus du worker.
    const src = readFileSync("src/server/seo-pilotage/inspection/quota.ts", "utf8");
    expect(src).toContain("for i = 1, #h, 2 do");
    expect(src).toContain("total = total + v");
  });
});
