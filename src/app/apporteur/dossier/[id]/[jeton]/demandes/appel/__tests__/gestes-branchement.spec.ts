// Branchement du vrai moteur dans l'espace : champs recopiés un par un, codes couverts par un texte, message masqué.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { enregistre } = vi.hoisted(() => ({
  enregistre: [] as Array<[string, Record<string, unknown>]>,
}));
vi.mock("@/server/equipe/demandes/appel-gestes", () => ({
  creerGestesAppel: () => ({
    prendre: async (e: Record<string, unknown>) => (
      enregistre.push(["prendre", e]),
      { ok: true, fait: "pris", deja: false }
    ),
    noterEssai: async (e: Record<string, unknown>) => (
      enregistre.push(["noterEssai", e]),
      { ok: true, fait: "essai", deja: false }
    ),
    noterContact: async (e: Record<string, unknown>) => (
      enregistre.push(["noterContact", e]),
      { ok: true, fait: "contact", deja: false }
    ),
    demanderMessage: async (e: Record<string, unknown>) => (
      enregistre.push(["demanderMessage", e]),
      { ok: true, fait: "message", deja: false }
    ),
  }),
}));

import { bandeauResultat, vueCarteAppel } from "../appel-vue";
import { CODES_FAIT, CODES_REFUS } from "../contrat-appel";
import { brancherMoteur, capacitesGestes, gestesAppel } from "../gestes";
import { CAS_APPEL, MAINTENANT } from "./demo/cas-appel";

const D = "11111111-1111-4111-8111-111111111111";
// Entrées « piégées » : des champs internes qui ne doivent jamais traverser.
const PIEGE = { auteur: "societe", saisiPar: "admin-1", autre: "x" };

describe("gestes d'appel : branchement sur le moteur", () => {
  it("prise : delègue au moteur, sans champ en trop", async () => {
    enregistre.length = 0;
    const r = await gestesAppel().prendre({ demandeId: D, apporteurId: "a", ...PIEGE } as never);
    expect(r).toEqual({ ok: true, fait: "pris", deja: false });
    expect(enregistre[0]).toEqual(["prendre", { demandeId: D, apporteurId: "a" }]);
  });
  it("essai : champs recopiés un par un, ni auteur ni saisiPar", async () => {
    enregistre.length = 0;
    const faitAt = new Date("2026-12-19T09:00:00Z");
    await gestesAppel().noterEssai({
      demandeId: D,
      apporteurId: "a",
      cleEnvoi: "c",
      prolongationsVues: 1,
      moyen: "sms",
      faitAt,
      ...PIEGE,
    } as never);
    expect(enregistre[0]![1]).toEqual({
      demandeId: D,
      apporteurId: "a",
      cleEnvoi: "c",
      prolongationsVues: 1,
      moyen: "sms",
      faitAt,
    });
  });
  it("contact : champs recopiés un par un, ni auteur ni saisiPar", async () => {
    enregistre.length = 0;
    const faitAt = new Date("2026-12-19T09:00:00Z");
    const e = {
      demandeId: D,
      apporteurId: "a",
      cleEnvoi: "c",
      moyen: "visio",
      faitAt,
      personneJointe: "P",
      suite: "rappel",
      motifSansSuite: null,
      suiteAt: faitAt,
      note: "n",
      certifie: true,
    };
    await gestesAppel().noterContact({ ...e, ...PIEGE } as never);
    expect(enregistre[0]![1]).toEqual(e);
    expect(Object.keys(enregistre[0]![1])).not.toContain("auteur");
    expect(Object.keys(enregistre[0]![1])).not.toContain("saisiPar");
  });
  it("demander le message : délègue au moteur, sans champ en trop", async () => {
    enregistre.length = 0;
    const r = await gestesAppel().demanderMessage({
      demandeId: D,
      apporteurId: "a",
      ...PIEGE,
    } as never);
    expect(r).toEqual({ ok: true, fait: "message", deja: false });
    expect(enregistre[0]).toEqual(["demanderMessage", { demandeId: D, apporteurId: "a" }]);
  });
  it("la capacité « demander le message » est allumée (le serveur propose ce bouton)", () => {
    expect(capacitesGestes()).toEqual({ demanderMessage: true });
  });
  it("brancherMoteur passe le résultat tel quel, refus compris", async () => {
    const g = brancherMoteur({
      prendre: async () => ({ ok: false, code: "non_prenable" }),
      noterEssai: async () => ({ ok: false, code: "trop_tard" }),
      noterContact: async () => ({ ok: true, fait: "deja", deja: true }),
      demanderMessage: async () => ({ ok: false, code: "indisponible" }),
    });
    expect(await g.prendre({ demandeId: D, apporteurId: "a" })).toEqual({
      ok: false,
      code: "non_prenable",
    });
  });
});

describe("codes du moteur : un texte à l'écran pour chacun", () => {
  const ouverts = ["offre", "pris", "essai_1_avant", "essai_2"] as const;
  for (const code of CODES_REFUS) {
    it(`refus « ${code} » : un bandeau d'alerte sur chaque carte ouverte`, () => {
      for (const cas of ouverts) {
        const v = vueCarteAppel(CAS_APPEL[cas], MAINTENANT, true);
        const b = bandeauResultat({ refus: code }, v);
        expect(b, `${code} / ${cas}`).not.toBeNull();
        expect(b!.role).toBe("alert");
        expect(b!.texte.length).toBeGreaterThan(3);
      }
    });
  }
  it("chaque fait a son bandeau sur la carte qui lui correspond", () => {
    const attendu: Record<(typeof CODES_FAIT)[number], keyof typeof CAS_APPEL> = {
      pris: "pris",
      essai: "essai_1_avant",
      contact: "contact_reservee",
      message: "essai_1_avant",
      deja: "pris",
    };
    for (const f of CODES_FAIT) {
      const v = vueCarteAppel(CAS_APPEL[attendu[f]], MAINTENANT, true);
      expect(bandeauResultat({ fait: f }, v), f).not.toBeNull();
    }
  });
});
