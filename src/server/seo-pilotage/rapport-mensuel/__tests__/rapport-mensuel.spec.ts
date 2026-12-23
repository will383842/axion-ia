import { describe, expect, it, vi } from "vitest";

import { construireRapportMensuel, NON_MESURE, type DonneesMensuelles } from "../rendu";
import {
  CLE_ENVOI_PREFIXE,
  envoiDu,
  moisPrecedent,
  rapportMensuelActif,
  tacheRapportMensuel,
} from "../tache";

const vides: DonneesMensuelles = {
  mois: "2026-12",
  compare: "2026-11",
  jours: { mesures: 31, attendus: 31 },
  joursCompare: { mesures: 30, attendus: 30 },
  totaux: null,
  objectifs: null,
  hausses: null,
  baisses: null,
  shas: null,
  corrections: null,
  alertes: null,
  depensesUsd: null,
  attendu: null,
};

const page = (chemin: string, avant: number, apres: number) => ({ chemin, avant, apres });

describe("rendu du rapport mensuel", () => {
  it("donnée absente : « pas encore mesuré », jamais 0", () => {
    const r = construireRapportMensuel(vides);
    expect(r.text).toContain(NON_MESURE);
    expect(r.text).not.toMatch(/(^|[^0-9])0 (clics|\$|alerte|correction)/);
    for (const s of [
      "Vos objectifs",
      "3 hausses",
      "3 baisses",
      "Ce qui a été corrigé",
      "Ce qui est attendu de vous",
    ]) {
      expect(r.text).toContain(s);
    }
  });

  it("trois hausses et trois baisses au plus, avec l'intervalle de SHA", () => {
    const r = construireRapportMensuel({
      ...vides,
      hausses: [1, 2, 3, 4, 5].map((n) => page(`/h${n}`, 10, 20 + n)),
      baisses: [1, 2, 3, 4].map((n) => page(`/b${n}`, 40, 10 + n)),
      shas: ["aaaaaaa1111", "bbbbbbb2222"],
    });
    expect(r.text).toContain("/h3");
    expect(r.text).not.toContain("/h4");
    expect(r.text).not.toContain("/b4");
    expect(r.text).toContain("aaaaaaa..bbbbbbb");
  });

  it("mois incomplet : aucune comparaison", () => {
    const r = construireRapportMensuel({
      ...vides,
      jours: { mesures: 12, attendus: 31 },
      totaux: { clics: 50, impressions: 900, clicsAvant: null, impressionsAvant: null },
      hausses: null,
    });
    expect(r.text).toContain("12 jours mesurés sur 31");
    expect(r.text).not.toContain("%");
  });

  it("mois de longueurs différentes : évolution comparée à la moyenne par jour", () => {
    const r = construireRapportMensuel({
      ...vides,
      mois: "2027-02",
      compare: "2027-01",
      jours: { mesures: 28, attendus: 28 },
      joursCompare: { mesures: 31, attendus: 31 },
      totaux: { clics: 280, impressions: 2800, clicsAvant: 310, impressionsAvant: 3100 },
      hausses: [],
      baisses: [],
    });
    expect(r.text).toContain("Clics depuis Google : 280 (0 % par jour en moyenne");
    expect(r.text).not.toContain("-10 %");
  });

  it("reste court (une page) même avec beaucoup d'éléments, et sans émoji", () => {
    const beaucoup = Array.from({ length: 200 }, (_, i) => `élément ${i}`);
    const r = construireRapportMensuel({
      ...vides,
      corrections: { total: 200, lignes: beaucoup },
      alertes: { ouvertes: beaucoup, fausses: 4, reglees: 2 },
      attendu: beaucoup,
    });
    expect(r.text.split("\n").length).toBeLessThanOrEqual(60);
    expect(r.text).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(r.subject).toContain("Axion-IA.com");
  });
});

describe("calendrier et interrupteur", () => {
  it("seul « true » exact allume", () => {
    expect(rapportMensuelActif({ SEO_RAPPORT_MENSUEL_ENABLED: "true" })).toBe(true);
    for (const v of ["TRUE", "1", " true ", ""]) {
      expect(rapportMensuelActif({ SEO_RAPPORT_MENSUEL_ENABLED: v })).toBe(false);
    }
  });

  it("dû à partir du premier lundi du mois", () => {
    expect(envoiDu(new Date("2027-01-03T08:00:00Z"))).toBe(false); // dimanche 3
    expect(envoiDu(new Date("2027-01-04T08:00:00Z"))).toBe(true); // 1er lundi
    expect(envoiDu(new Date("2027-01-05T08:00:00Z"))).toBe(true); // rattrapage
  });

  it("le mois rapporté est le précédent, à l'heure de Paris", () => {
    expect(moisPrecedent("2027-01")).toBe("2026-12");
    expect(moisPrecedent("2027-03")).toBe("2027-02");
  });
});

/** Base en mémoire : la clé unique de `ContentGenConfig` sert de marque durable d'envoi. */
function fausseBase() {
  const config = new Map<string, unknown>();
  return {
    config,
    prisma: {
      contentGenConfig: {
        create: vi.fn(async ({ data }: { data: { key: string; value: unknown } }) => {
          if (config.has(data.key)) throw Object.assign(new Error("unique"), { code: "P2002" });
          config.set(data.key, data.value);
          return data;
        }),
        update: vi.fn(
          async ({ where, data }: { where: { key: string }; data: { value: unknown } }) => {
            config.set(where.key, data.value);
            return {};
          },
        ),
        updateMany: vi.fn(
          async (a: {
            where: { key: string; value: { equals: unknown } };
            data: { value: unknown };
          }) => {
            const actuel = JSON.stringify(config.get(a.where.key));
            if (actuel !== JSON.stringify(a.where.value.equals)) return { count: 0 };
            config.set(a.where.key, a.data.value);
            return { count: 1 };
          },
        ),
        findUnique: vi.fn(async () => null),
      },
    },
  };
}

const envAllume = { SEO_RAPPORT_MENSUEL_ENABLED: "true" };
const lundi = () => new Date("2027-01-04T08:00:00Z");

describe("tâche d'envoi", () => {
  const base = (envoyer: () => Promise<{ messageId: string }>, prisma: unknown) => ({
    prisma: prisma as never,
    envoyer: vi.fn(envoyer),
    journaliser: vi.fn(async () => undefined),
    lire: vi.fn(async () => vides),
    env: envAllume,
    maintenant: lundi,
  });

  it("éteinte : ni lecture, ni envoi", async () => {
    const d = base(async () => ({ messageId: "m" }), fausseBase().prisma);
    const r = await tacheRapportMensuel({ ...d, env: {} });
    expect(r).toEqual({ issue: "saute", motif: "rapport_mensuel_eteint" });
    expect(d.lire).not.toHaveBeenCalled();
    expect(d.envoyer).not.toHaveBeenCalled();
  });

  it("un seul envoi par mois, même après redémarrage (marque en base)", async () => {
    const b = fausseBase();
    const d1 = base(async () => ({ messageId: "m" }), b.prisma);
    const d2 = base(async () => ({ messageId: "m" }), b.prisma);
    expect((await tacheRapportMensuel(d1)).issue).toBe("fait");
    expect(await tacheRapportMensuel(d2)).toEqual({ issue: "saute", motif: "deja_envoye" });
    expect(d2.envoyer).not.toHaveBeenCalled();
    expect([...b.config.keys()]).toEqual([`${CLE_ENVOI_PREFIXE}2026-12`]);
  });

  it("issue inconnue (le relais a pu prendre le message) : la marque reste, pas de second envoi", async () => {
    const b = fausseBase();
    const d = base(async () => {
      throw Object.assign(new Error("Timeout"), { code: "ETIMEDOUT" });
    }, b.prisma);
    await expect(tacheRapportMensuel(d)).rejects.toThrow("Timeout");
    expect(b.config.get(`${CLE_ENVOI_PREFIXE}2026-12`)).toHaveProperty("prisLe");
    expect(d.journaliser).toHaveBeenCalledWith(
      expect.objectContaining({ erreur: expect.stringContaining("[issue-inconnue]") }),
    );
  }, 60_000);

  it("mois pas encore collecté en entier : on attend, puis on envoie quand même le 10", async () => {
    const b = fausseBase();
    const d = base(async () => ({ messageId: "m" }), b.prisma);
    d.lire = vi.fn(async () => ({ ...vides, jours: { mesures: 29, attendus: 31 } }));
    // 1er février 2027 : premier lundi, mais Google n'a pas encore publié la fin de janvier.
    const le = (j: string) => () => new Date(`2027-02-${j}T08:00:00Z`);
    expect(await tacheRapportMensuel({ ...d, maintenant: le("01") })).toEqual({
      issue: "saute",
      motif: "mois_pas_encore_collecte",
    });
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(b.config.get(`${CLE_ENVOI_PREFIXE}2027-01`)).toEqual({ libre: true });
    expect((await tacheRapportMensuel({ ...d, maintenant: le("10") })).issue).toBe("fait");
  });

  it("envoi refusé par le relais : la marque est retirée, le passage suivant réessaie", async () => {
    const b = fausseBase();
    const d = base(async () => {
      throw Object.assign(new Error("relais"), { responseCode: 451 });
    }, b.prisma);
    await expect(tacheRapportMensuel(d)).rejects.toThrow("relais");
    expect(b.config.get(`${CLE_ENVOI_PREFIXE}2026-12`)).toEqual({ libre: true });
    // La marque neutralisée se reprend au passage suivant.
    const d2 = base(async () => ({ messageId: "m" }), b.prisma);
    expect((await tacheRapportMensuel(d2)).issue).toBe("fait");
    expect(d.journaliser).toHaveBeenCalledWith(expect.objectContaining({ statut: "failed" }));
  });
});
