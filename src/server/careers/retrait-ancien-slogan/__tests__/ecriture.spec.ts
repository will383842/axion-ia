import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTION_APPLY,
  ACTION_RETOUR,
  type Depot,
  type LigneJournal,
  type Offre,
  appliquer,
  essaiABlanc,
  restaurer,
} from "../ecriture";
import { PHRASES, SLUGS } from "../plan";

const DATE = new Date("2026-08-13T08:00:00.123Z");

function monde() {
  let offres: Offre[] = PHRASES.map((p, i) => ({
    id: `id-${i}`,
    slug: p.slug,
    bodyFr: `<p>${p.avant}</p>`,
    updatedAt: DATE,
    publishedAt: DATE,
    status: "published",
    titleFr: "Titre",
    bodyTextFr: p.avant,
  }));
  let journal: LigneJournal[] = [];
  const ecritures: { id: string; apres: string; updatedAt: Date }[] = [];
  const sabotage: { id?: string } = {};
  const copie = <T>(v: T): T => structuredClone(v);
  const depot: Depot = {
    lireOffres: async (slugs) => copie(offres.filter((o) => slugs.includes(o.slug))),
    lireJournal: async (action, description) =>
      copie(journal.filter((l) => l.action === action && l.description === description)).reverse(),
    transaction: async (f) => {
      const avant = { offres: copie(offres), journal: copie(journal) };
      try {
        return await f({
          lireOffres: depot.lireOffres,
          lireJournal: depot.lireJournal,
          ecrire: async ({ id, avant: ancien, apres, updatedAt }) => {
            const o = offres.find(
              (x) =>
                x.id === id &&
                x.bodyFr === ancien &&
                x.updatedAt.getTime() === updatedAt.getTime() &&
                sabotage.id !== id,
            );
            if (!o) return 0;
            o.bodyFr = apres;
            o.updatedAt = updatedAt;
            ecritures.push({ id, apres, updatedAt });
            return 1;
          },
          journaliser: async (e) => {
            journal.push(copie(e));
          },
        });
      } catch (e) {
        ({ offres, journal } = avant);
        throw e;
      }
    },
  };
  return {
    depot,
    ecritures,
    sabotage,
    offres: () => offres,
    journal: () => journal,
  };
}

const sha = async (d: Depot) => (await essaiABlanc(d)).sha;

describe("écriture tout ou rien", () => {
  it("apply écrit les 10, gèle updatedAt, ne touche que bodyFr, journalise", async () => {
    const m = monde();
    const initial = structuredClone(m.offres());
    const s = await sha(m.depot);
    await expect(appliquer(m.depot, s)).resolves.toEqual({ ecrits: 10 });
    expect(m.offres()).toEqual(
      initial.map((o) => ({ ...o, bodyFr: o.bodyFr.replace(" IA opérationnel", "") })),
    );
    expect(m.journal()).toHaveLength(10);
    expect(m.journal()[0]).toMatchObject({
      action: ACTION_APPLY,
      settingKey: expect.stringMatching(/^job_offer:/),
      description: `plan-sha=${s}`,
      oldValue: { updatedAt: DATE.toISOString() },
    });
  });

  it("annulation complète quand le 10e écart survient", async () => {
    const m = monde();
    const initial = structuredClone(m.offres());
    const s = await sha(m.depot);
    m.sabotage.id = (await essaiABlanc(m.depot)).lignes[9]!.id;
    await expect(appliquer(m.depot, s)).rejects.toThrow(/tout est annulé/);
    expect(m.offres()).toEqual(initial);
    expect(m.journal()).toHaveLength(0);
  });

  it("refuse une empreinte différente sans rien écrire", async () => {
    const m = monde();
    await expect(appliquer(m.depot, "0".repeat(64))).rejects.toThrow(/Empreinte/);
    expect(m.ecritures).toHaveLength(0);
  });

  it("relancé après succès : zéro écriture", async () => {
    const m = monde();
    const s = await sha(m.depot);
    await appliquer(m.depot, s);
    await expect(appliquer(m.depot, s)).resolves.toEqual({ ecrits: 0 });
    expect(m.ecritures).toHaveLength(10);
  });

  it("mélange de déjà fait et à écrire : refus", async () => {
    const m = monde();
    const o = m.offres()[0]!;
    o.bodyFr = o.bodyFr.replace(" IA opérationnel", "");
    const s = await sha(m.depot);
    await expect(appliquer(m.depot, s)).rejects.toThrow(/mélange/);
    expect(m.ecritures).toHaveLength(0);
  });

  it("offre absente ou en double : refus global", async () => {
    const m = monde();
    m.offres().pop();
    await expect(essaiABlanc(m.depot)).rejects.toThrow(new RegExp(SLUGS[9]!));
    const n = monde();
    n.offres().push({ ...n.offres()[0]!, id: "double" });
    await expect(essaiABlanc(n.depot)).rejects.toThrow(/double/);
  });

  it("signale le slogan dans les autres champs, sans les écrire", async () => {
    const m = monde();
    const r = await essaiABlanc(m.depot);
    expect(r.lignes[0]!.autresChamps).toEqual(["bodyTextFr"]);
    expect(m.ecritures).toHaveLength(0);
  });

  it("restore remet le texte d'origine, journalise le retour, garde les sauvegardes", async () => {
    const m = monde();
    const initial = structuredClone(m.offres());
    const s = await sha(m.depot);
    await appliquer(m.depot, s);
    const sauvegardes = structuredClone(m.journal());
    await expect(restaurer(m.depot, s)).resolves.toEqual({ restaures: 10 });
    expect(m.offres()).toEqual(initial);
    expect(m.journal().slice(0, 10)).toEqual(sauvegardes);
    expect(m.journal().filter((l) => l.action === ACTION_RETOUR)).toHaveLength(10);
    expect(await sha(m.depot)).toBe(s);
    await expect(restaurer(m.depot, s)).resolves.toEqual({ restaures: 0 });
  });

  it.each([
    ["texte modifié depuis", (o: Offre) => (o.bodyFr += " ")],
    ["date modifiée depuis", (o: Offre) => (o.updatedAt = new Date(DATE.getTime() + 1))],
  ])("restore refusé en entier : %s", async (_nom, modifier) => {
    const m = monde();
    const s = await sha(m.depot);
    await appliquer(m.depot, s);
    modifier(m.offres()[9]!);
    const etat = structuredClone(m.offres());
    await expect(restaurer(m.depot, s)).rejects.toThrow(/refus/i);
    expect(m.offres()).toEqual(etat);
  });

  it("restore sans les 10 sauvegardes : refus", async () => {
    const m = monde();
    await expect(restaurer(m.depot, "0".repeat(64))).rejects.toThrow(/sauvegarde/);
  });

  it("aucune suppression, création d'offre ni SQL brut ; updatedAt gelé par le script", () => {
    const lire = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
    const code =
      lire("scripts/carrieres/retrait-ancien-slogan-offres.ts") +
      lire("src/server/careers/retrait-ancien-slogan/ecriture.ts");
    expect(code).not.toMatch(
      /\.delete(Many)?\(|\.upsert\(|jobOffer\.create|\$executeRaw|\$queryRaw/,
    );
    expect(code.match(/jobOffer\.\w+/g)).toEqual(
      expect.arrayContaining(["jobOffer.findMany", "jobOffer.updateMany"]),
    );
    expect(code).not.toMatch(/jobOffer\.update\(|jobOffer\.createMany/);
    expect(code).toContain("data: { bodyFr: apres, updatedAt }");
    expect(code).toContain("where: { id, bodyFr: avant, updatedAt }");
  });
});
