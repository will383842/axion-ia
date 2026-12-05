import { describe, expect, it, vi } from "vitest";

import {
  DECIDE_PAR_AUTO,
  JOURS_ANTI_ANNULATION_AUTO,
  QUOTA_MODIFS_MAX_JOUR_DEFAUT,
  SEUIL_PREUVES_AUTO,
  JOUR_RELEVE_PREUVE,
  CHAMPS_AUTO_AUTORISES,
  autoChampsDepuisValeur,
  compterAnnulationsAutoRecentes,
  compterAnnulationsHumaines,
  compterEcrituresAutoDuJour,
  compterPreuvesMesurees,
  debutJourneeUtc,
  quotaModifsDepuisValeur,
  traiterPropositionsAutoBornees,
  type DependancesAutoBorne,
  type LecteurAutoBorne,
  type PropositionCandidate,
} from "../auto-borne";
import {
  appliquerProposition,
  CLE_VERROU_QUOTA,
  type EntreeApplication,
  type TxApplication,
} from "../appliquer";
import { hashTexte, MS_JOUR } from "../journal";
import type { MesureApresStockee } from "../mesure-tache";
import type { Verdict } from "../mesure";

const NOW = new Date("2026-12-01T10:00:00Z");
const ALLUME = { CONTENT_PILOTAGE_SEO: "true" };
const AVANT = "Description actuelle de 3 étapes.";
const APRES = "Description plus claire en 3 étapes.";

const candidate = (id: string, over: Partial<PropositionCandidate> = {}): PropositionCandidate => ({
  id,
  champ: "metaDescription",
  cibleType: "article",
  ...over,
});

/** Faux tx de P14 : une proposition ouverte, la traduction FR dans l'état « avant ». */
function txApp(
  over: {
    ecrituresJour?: number;
    mode?: "observation" | "proposition" | "auto_borne";
    autoChamps?: ReadonlyArray<string>;
  } = {},
) {
  const ligne = {
    id: "m1",
    cibleType: "article",
    cibleId: "art-1",
    champ: "metaDescription",
    etat: "proposee",
    url: "/fr/blog/x",
    avant: { valeur: AVANT, slug: "mon-article" },
    apres: { valeur: APRES },
    hashAvant: hashTexte(AVANT),
    proposeeLe: new Date(NOW.getTime() - 24 * 3600 * 1000),
  };
  const dateAvant = new Date("2026-06-01T00:00:00Z");
  const tx = {
    contentGenConfig: {
      findUnique: vi.fn().mockResolvedValue({
        value: {
          mode: over.mode ?? "auto_borne",
          auto_champs: over.autoChamps ?? ["metaDescription"],
        },
      }),
    },
    seoModification: {
      findUnique: vi.fn().mockResolvedValue(ligne),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(over.ecrituresJour ?? 0),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    articleTranslation: {
      findFirst: vi.fn().mockResolvedValue({
        slug: "mon-article",
        metaTitle: "T",
        metaDescription: AVANT,
        updatedAt: dateAvant,
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $executeRaw: vi.fn().mockResolvedValue(0),
  } satisfies TxApplication;
  return { tx, dateAvant };
}

/** Entrée de P14 pour une écriture automatique (tous les champs requis par défaut). */
const entreeAuto = (over: Partial<EntreeApplication> = {}): EntreeApplication => ({
  modificationId: "m1",
  decidePar: DECIDE_PAR_AUTO,
  maintenant: NOW,
  killSwitchActif: async () => false,
  champsAuto: ["metaDescription"],
  quotaModifs: 3,
  conforme: async () => true,
  env: ALLUME,
  ...over,
});

interface LigneJournal {
  readonly cibleType: string;
  readonly champ: string;
  readonly etat: string;
  readonly decidePar: string | null;
  readonly appliqueeLe: Date | null;
  readonly annuleeLe: Date | null;
  /** `mesure_apres` tel que l'écrit le lot 4 (forme réelle : relevés, verdict, final). */
  readonly mesure?:
    | (Pick<MesureApresStockee, "verdict" | "final" | "retour"> & {
        readonly releves: ReadonlyArray<{ readonly jour: number }>;
      })
    | null;
}

const ligne = (over: Partial<LigneJournal> = {}): LigneJournal => ({
  cibleType: "article",
  champ: "metaDescription",
  etat: "appliquee",
  decidePar: "admin-1",
  appliqueeLe: new Date("2026-10-01T00:00:00Z"),
  annuleeLe: null,
  ...over,
});

const mesureFinale = (verdict: Verdict, final = true): NonNullable<LigneJournal["mesure"]> => ({
  releves: [{ jour: 21 }, { jour: JOUR_RELEVE_PREUVE }],
  verdict,
  final,
});

/** Une proposition appliquée il y a plus de 28 jours et mesurée à J+28 sans baisse de clics. */
const preuve = (i: number, over: Partial<LigneJournal> = {}): LigneJournal =>
  ligne({
    etat: "mesuree",
    decidePar: i % 2 === 0 ? DECIDE_PAR_AUTO : `admin-${i}`,
    mesure: mesureFinale(i % 3 === 0 ? "amelioration" : "neutre"),
    ...over,
  });
const preuves = (n: number): LigneJournal[] => Array.from({ length: n }, (_, i) => preuve(i));

/** Faux journal qui FILTRE réellement sur `where` (etat, champ, decidePar, dates). */
function correspond(l: LigneJournal, where: Record<string, unknown>): boolean {
  for (const [cle, attendu] of Object.entries(where)) {
    if (cle === "AND") {
      if (!(attendu as Record<string, unknown>[]).every((w) => correspond(l, w))) return false;
      continue;
    }
    if (cle === "OR") {
      if (!(attendu as Record<string, unknown>[]).some((w) => correspond(l, w))) return false;
      continue;
    }
    if (cle === "mesureApres") {
      const a = attendu as { path: string[]; equals: unknown };
      const v = (l.mesure as Record<string, unknown> | null | undefined)?.[a.path[0]!];
      if (v !== a.equals) return false;
      continue;
    }
    const valeur = (l as unknown as Record<string, unknown>)[cle];
    if (cle === "etat") {
      if (typeof attendu === "string") {
        if (valeur !== attendu) return false;
      } else if (!(attendu as { in: string[] }).in.includes(valeur as string)) {
        return false;
      }
      continue;
    }
    if (cle === "decidePar") {
      if (typeof attendu === "string") {
        if (valeur !== attendu) return false;
        continue;
      }
      const a = attendu as { not?: unknown; notIn?: string[] };
      if (a.not === null && valeur === null) return false;
      if (a.notIn && (valeur === null || a.notIn.includes(valeur as string))) return false;
      continue;
    }
    if (cle === "appliqueeLe" || cle === "annuleeLe") {
      const a = attendu as { gte?: Date; lte?: Date };
      if (a.gte && (!(valeur instanceof Date) || valeur.getTime() < a.gte.getTime())) return false;
      if (a.lte && (!(valeur instanceof Date) || valeur.getTime() > a.lte.getTime())) return false;
      continue;
    }
    if (valeur !== attendu) return false;
  }
  return true;
}

/** Clause `where` d'un argument de `count`, pour l'affirmer sans `any`. */
const clause = (a: unknown): Record<string, unknown> =>
  (a as { where: Record<string, unknown> }).where;

function fauxJournal(lignes: ReadonlyArray<LigneJournal>) {
  const count = vi.fn(async (a: unknown) => {
    const where = clause(a);
    return lignes.filter((l) => correspond(l, where)).length;
  });
  const prisma: LecteurAutoBorne = { seoModification: { count } };
  return { prisma, count };
}

interface OptionsDeps {
  /** Réponses par défaut des trois compteurs (quand `prisma` n'est pas fourni). */
  readonly preuves?: number;
  readonly annulationsHumaines?: number;
  readonly annulationsAuto?: number;
  readonly ecrituresJour?: number;
  readonly prisma?: LecteurAutoBorne;
  readonly config?: unknown;
  readonly quota?: unknown;
  readonly killSwitch?: () => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly appliquer?: DependancesAutoBorne["appliquer"];
}

function deps(candidates: ReadonlyArray<PropositionCandidate>, o: OptionsDeps = {}) {
  // `count` sert à trois compteurs : on distingue par la clause `where`.
  const count = vi.fn(async (a: unknown) => {
    const where = (a as { where: Record<string, unknown> }).where;
    if (where["etat"] === "annulee" && where["decidePar"] === DECIDE_PAR_AUTO)
      return o.annulationsAuto ?? 0;
    if (where["etat"] === "annulee") return o.annulationsHumaines ?? 0;
    if (where["decidePar"] === DECIDE_PAR_AUTO) return o.ecrituresJour ?? 0;
    return o.preuves ?? SEUIL_PREUVES_AUTO;
  });
  const appliquer = o.appliquer ?? vi.fn().mockResolvedValue({ ok: true, cheminsARevalider: [] });
  const d: DependancesAutoBorne = {
    prisma: o.prisma ?? { seoModification: { count } },
    listerProposees: vi.fn().mockResolvedValue(candidates),
    lireConfigPilotage: vi
      .fn()
      .mockResolvedValue(
        o.config === undefined
          ? { mode: "auto_borne", auto_champs: ["metaDescription"] }
          : o.config,
      ),
    lireQuota: vi.fn().mockResolvedValue(o.quota),
    killSwitchActif: o.killSwitch ?? vi.fn().mockResolvedValue(false),
    appliquer,
    maintenant: NOW,
    env: o.env ?? ALLUME,
  };
  return { d, count, appliquer };
}

describe("parsing des interrupteurs", () => {
  it("auto_champs : défaut vide, seules les chaînes non vides comptent", () => {
    expect(autoChampsDepuisValeur(undefined)).toEqual([]);
    expect(autoChampsDepuisValeur(null)).toEqual([]);
    expect(autoChampsDepuisValeur({ mode: "auto_borne" })).toEqual([]);
    expect(autoChampsDepuisValeur({ auto_champs: "metaDescription" })).toEqual([]);
    expect(autoChampsDepuisValeur({ auto_champs: ["metaDescription", 3, ""] })).toEqual([
      "metaDescription",
    ]);
  });
  it("quota : défaut 3, valeur invalide ou négative retombe sur le défaut", () => {
    expect(quotaModifsDepuisValeur(undefined)).toBe(QUOTA_MODIFS_MAX_JOUR_DEFAUT);
    expect(quotaModifsDepuisValeur("3")).toBe(QUOTA_MODIFS_MAX_JOUR_DEFAUT);
    expect(quotaModifsDepuisValeur(-1)).toBe(QUOTA_MODIFS_MAX_JOUR_DEFAUT);
    expect(quotaModifsDepuisValeur(Number.NaN)).toBe(QUOTA_MODIFS_MAX_JOUR_DEFAUT);
    expect(quotaModifsDepuisValeur(0)).toBe(0);
    expect(quotaModifsDepuisValeur(5.9)).toBe(5);
  });
  it("le jour du quota est le jour UTC", () => {
    expect(debutJourneeUtc(NOW).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("clauses des compteurs du journal", () => {
  it("preuves mesurées : clause COMPLÈTE (J+28, sans baisse de clics, cible article)", async () => {
    const { prisma, count } = fauxJournal([]);
    await compterPreuvesMesurees(prisma, "metaDescription", NOW);
    expect(clause(count.mock.calls[0]![0])).toEqual({
      cibleType: "article",
      champ: "metaDescription",
      etat: { in: ["appliquee", "mesuree"] },
      appliqueeLe: { lte: new Date(NOW.getTime() - JOUR_RELEVE_PREUVE * MS_JOUR) },
      AND: [
        { mesureApres: { path: ["final"], equals: true } },
        {
          OR: [
            { mesureApres: { path: ["verdict"], equals: "neutre" } },
            { mesureApres: { path: ["verdict"], equals: "amelioration" } },
          ],
        },
      ],
    });
  });
  it("le seuil est de 10 propositions mesurées (décision du dirigeant, ex-20 validations humaines)", () => {
    expect(SEUIL_PREUVES_AUTO).toBe(10);
    expect(JOUR_RELEVE_PREUVE).toBe(28);
    expect(CHAMPS_AUTO_AUTORISES).toEqual(["metaDescription"]);
  });
  it("un verdict de baisse, un relevé J+21 ou une application récente ne comptent pas", async () => {
    const { prisma } = fauxJournal([
      ...preuves(9),
      preuve(11, { mesure: mesureFinale("degradation_unique") }),
      preuve(13, { mesure: mesureFinale("non_concluant") }),
      preuve(15, { mesure: mesureFinale("neutre", false) }),
      preuve(17, { appliqueeLe: new Date(NOW.getTime() - 5 * MS_JOUR) }),
      preuve(19, { mesure: null }),
    ]);
    expect(await compterPreuvesMesurees(prisma, "metaDescription", NOW)).toBe(9);
  });
  it("annulations humaines et récentes : clauses COMPLÈTES", async () => {
    const { prisma, count } = fauxJournal([]);
    await compterAnnulationsHumaines(prisma, "metaDescription");
    await compterAnnulationsAutoRecentes(prisma, "metaDescription", NOW);
    expect(clause(count.mock.calls[0]![0])).toEqual({
      cibleType: "article",
      champ: "metaDescription",
      etat: "annulee",
      decidePar: { not: null, notIn: [DECIDE_PAR_AUTO] },
    });
    expect(clause(count.mock.calls[1]![0])).toEqual({
      cibleType: "article",
      champ: "metaDescription",
      etat: "annulee",
      decidePar: DECIDE_PAR_AUTO,
      annuleeLe: {
        gte: new Date(NOW.getTime() - JOURS_ANTI_ANNULATION_AUTO * MS_JOUR),
      },
    });
  });
  it("quota : clause COMPLÈTE, début de journée UTC", async () => {
    const { prisma, count } = fauxJournal([]);
    await compterEcrituresAutoDuJour(prisma, NOW);
    expect(clause(count.mock.calls[0]![0])).toEqual({
      decidePar: DECIDE_PAR_AUTO,
      appliqueeLe: { gte: debutJourneeUtc(NOW) },
    });
  });
});

describe("traiterPropositionsAutoBornees (P16)", () => {
  it("éteint par défaut : sans CONTENT_PILOTAGE_SEO=true, rien n'est lu ni écrit", async () => {
    const { d, appliquer } = deps([candidate("m1")], { env: {} });
    expect(await traiterPropositionsAutoBornees(d)).toEqual({
      appliquees: 0,
      restees: [],
      arret: "eteint",
    });
    expect(appliquer).not.toHaveBeenCalled();
    expect(d.listerProposees).not.toHaveBeenCalled();
  });

  it("champ hors auto_champs : la proposition reste dans la file de validation", async () => {
    const { d, appliquer } = deps([candidate("m1", { champ: "metaTitle" })]);
    const b = await traiterPropositionsAutoBornees(d);
    expect(b).toEqual({ appliquees: 0, restees: [{ id: "m1", motif: "champ_hors_liste" }] });
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("cible hors article : jamais d'écriture automatique", async () => {
    const { d, appliquer } = deps([candidate("m1", { cibleType: "faq" })]);
    expect((await traiterPropositionsAutoBornees(d)).restees[0]!.motif).toBe("champ_hors_liste");
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("moins de 10 propositions mesurées à J+28 : la proposition reste en file", async () => {
    const { d, appliquer, count } = deps([candidate("m1")], {
      preuves: SEUIL_PREUVES_AUTO - 1,
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b.restees).toEqual([{ id: "m1", motif: "preuves_insuffisantes" }]);
    expect(appliquer).not.toHaveBeenCalled();
    expect(clause(count.mock.calls[0]![0])).toMatchObject({
      cibleType: "article",
      champ: "metaDescription",
      appliqueeLe: { lte: new Date(NOW.getTime() - JOUR_RELEVE_PREUVE * MS_JOUR) },
    });
  });

  it("une validation humaine seule ne suffit plus : sans relevé J+28, la preuve manque", async () => {
    const { prisma } = fauxJournal(
      Array.from({ length: 25 }, (_, i) => ligne({ etat: "appliquee", decidePar: `admin-${i}` })),
    );
    const { d, appliquer } = deps([candidate("m1")], { prisma });
    expect((await traiterPropositionsAutoBornees(d)).restees[0]!.motif).toBe(
      "preuves_insuffisantes",
    );
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("seul metaDescription est automatique, même si metaTitle figure dans auto_champs", async () => {
    const { d, appliquer } = deps([candidate("m1", { champ: "metaTitle" })], {
      config: { mode: "auto_borne", auto_champs: ["metaTitle", "metaDescription"] },
    });
    expect((await traiterPropositionsAutoBornees(d)).restees).toEqual([
      { id: "m1", motif: "champ_hors_liste" },
    ]);
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("10 mesurées mais un retour arrière humain sur le champ : la proposition reste en file", async () => {
    const { prisma } = fauxJournal([
      ...preuves(SEUIL_PREUVES_AUTO),
      ligne({
        etat: "annulee",
        decidePar: "admin-20",
        annuleeLe: new Date("2026-11-20T00:00:00Z"),
      }),
    ]);
    const { d, appliquer } = deps([candidate("m1")], { prisma });
    expect((await traiterPropositionsAutoBornees(d)).restees).toEqual([
      { id: "m1", motif: "annulation_passee" },
    ]);
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("écriture auto annulée depuis moins de 30 jours : le mode se ferme pour ce champ", async () => {
    const { prisma } = fauxJournal([
      ...preuves(SEUIL_PREUVES_AUTO),
      ligne({
        etat: "annulee",
        decidePar: DECIDE_PAR_AUTO,
        annuleeLe: new Date(NOW.getTime() - 10 * MS_JOUR),
      }),
    ]);
    const { d, appliquer } = deps([candidate("m1")], { prisma });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b.restees).toEqual([{ id: "m1", motif: "annulation_auto_recente" }]);
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("écriture auto annulée depuis plus de 30 jours : le mode reste ouvert", async () => {
    const { prisma } = fauxJournal([
      ...preuves(SEUIL_PREUVES_AUTO),
      ligne({
        etat: "annulee",
        decidePar: DECIDE_PAR_AUTO,
        annuleeLe: new Date(NOW.getTime() - (JOURS_ANTI_ANNULATION_AUTO + 1) * MS_JOUR),
      }),
    ]);
    const { d } = deps([candidate("m1")], { prisma });
    expect(await traiterPropositionsAutoBornees(d)).toEqual({ appliquees: 1, restees: [] });
  });

  it("quota du jour atteint : la proposition reste en file", async () => {
    const { d, appliquer, count } = deps([candidate("m1")], { ecrituresJour: 3, quota: 3 });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b.restees).toEqual([{ id: "m1", motif: "quota_atteint" }]);
    expect(appliquer).not.toHaveBeenCalled();
    const quotaCall = count.mock.calls.find(([a]) => {
      const w = clause(a);
      return w["decidePar"] === DECIDE_PAR_AUTO && w["appliqueeLe"] !== undefined;
    });
    expect(clause(quotaCall![0])).toEqual({
      decidePar: DECIDE_PAR_AUTO,
      appliqueeLe: { gte: debutJourneeUtc(NOW) },
    });
  });

  it("arrêt d'urgence allumé entre deux propositions : la suivante reste en file", async () => {
    // Deux propositions éligibles ; l'arrêt d'urgence s'allume après la première écriture.
    let actif = false;
    const appliquer = vi.fn(async () => {
      actif = true; // allumé entre-temps
      return { ok: true as const, cheminsARevalider: [] };
    });
    const { d } = deps([candidate("m1"), candidate("m2")], {
      appliquer,
      killSwitch: async () => actif,
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(appliquer).toHaveBeenCalledTimes(1);
    expect(b.appliquees).toBe(1);
    expect(b.restees).toEqual([{ id: "m2", motif: "arret_urgence" }]);
  });

  it("interrupteur CONTENT_PILOTAGE_SEO coupé entre la décision et l'écriture : aucune écriture", async () => {
    const env: Record<string, string | undefined> = { CONTENT_PILOTAGE_SEO: "true" };
    const appliquer = vi.fn(async () => {
      env["CONTENT_PILOTAGE_SEO"] = "false"; // coupé entre-temps
      return { ok: true as const, cheminsARevalider: [] };
    });
    const { d } = deps([candidate("m1"), candidate("m2")], { appliquer, env });
    const b = await traiterPropositionsAutoBornees(d);
    expect(appliquer).toHaveBeenCalledTimes(1);
    expect(b.restees).toEqual([{ id: "m2", motif: "arret_urgence" }]);
  });

  it("mode repassé en observation entre-temps : la proposition reste en file", async () => {
    const { d, appliquer } = deps([candidate("m1")], { config: { mode: "observation" } });
    expect((await traiterPropositionsAutoBornees(d)).restees[0]!.motif).toBe("mode_non_auto");
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("cas nominal : appliquée par le chemin de P14, journalisée avec la marque auto_borne", async () => {
    const { tx, dateAvant } = txApp();
    const { d } = deps([candidate("m1")], {
      appliquer: (e) =>
        appliquerProposition(tx, {
          ...e,
          decidePar: DECIDE_PAR_AUTO,
          killSwitchActif: async () => false,
          conforme: async () => true,
          env: ALLUME,
        }),
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b).toEqual({ appliquees: 1, restees: [] });
    // Le site est écrit (méta remplacée, date publiée d'origine conservée)…
    expect(tx.articleTranslation.updateMany.mock.calls[0]![0].data).toEqual({
      metaDescription: APRES,
      updatedAt: dateAvant,
    });
    // …et le journal P13 est mis à jour dans la même transaction, avec la marque automatique :
    // le retour arrière de P13 reste possible.
    const journal = tx.seoModification.updateMany.mock.calls[0]![0];
    expect(journal.data).toMatchObject({
      etat: "appliquee",
      decidePar: DECIDE_PAR_AUTO,
      appliqueeLe: NOW,
      dateAvant,
    });
    expect(journal.data.hashApres).toBe(hashTexte(APRES));
    // Le quota est recompté atomiquement dans la transaction, sur le jour UTC.
    expect(tx.seoModification.count.mock.calls[0]![0].where).toEqual({
      decidePar: DECIDE_PAR_AUTO,
      appliqueeLe: { gte: debutJourneeUtc(NOW) },
    });
  });

  it("refus du chemin P14 (ex. verrou des 28 jours) : la proposition reste en file avec le motif", async () => {
    const { d } = deps([candidate("m1")], {
      appliquer: vi.fn().mockResolvedValue({ ok: false, motif: "verrou" }),
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b).toEqual({ appliquees: 0, restees: [{ id: "m1", motif: "verrou" }] });
  });
});

describe("appliquerProposition — gardes du mode automatique", () => {
  it("le champ doit figurer dans auto_champs RELU EN BASE, pas dans la liste de l'appelant", async () => {
    // La liste de l'appelant contient le champ, mais la base non : refus avant toute écriture.
    for (const autoChamps of [["metaTitle"], []]) {
      const { tx } = txApp({ autoChamps });
      expect(
        await appliquerProposition(tx, entreeAuto({ champsAuto: ["metaDescription"] })),
      ).toEqual({ ok: false, motif: "champ_non_autorise" });
      expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
      expect(tx.seoModification.updateMany).not.toHaveBeenCalled();
    }
    // Symétriquement, une liste d'appelant périmée ne bloque pas si la base autorise.
    const { tx } = txApp();
    expect(await appliquerProposition(tx, entreeAuto({ champsAuto: ["metaTitle"] }))).toEqual({
      ok: true,
      cheminsARevalider: ["/fr/blog/x"],
    });
  });

  it("decidePar auto_borne alors que la base dit proposition : refus sans écriture", async () => {
    const { tx } = txApp({ mode: "proposition" });
    expect(await appliquerProposition(tx, entreeAuto())).toEqual({
      ok: false,
      motif: "mode_non_proposition",
    });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
    expect(tx.seoModification.updateMany).not.toHaveBeenCalled();
  });

  it("quota recompté dans la transaction sous verrou : refus quota_atteint", async () => {
    const { tx } = txApp({ ecrituresJour: 3 });
    expect(await appliquerProposition(tx, entreeAuto({ quotaModifs: 3 }))).toEqual({
      ok: false,
      motif: "quota_atteint",
    });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
    // Verrou consultatif à clé fixe, pris AVANT le recompte.
    const verrou = tx.$executeRaw.mock.calls[0]!;
    expect((verrou[0] as TemplateStringsArray).join("?")).toContain("pg_advisory_xact_lock");
    expect(verrou[1]).toBe(CLE_VERROU_QUOTA);
    expect(tx.seoModification.count.mock.calls[0]![0].where).toEqual({
      decidePar: DECIDE_PAR_AUTO,
      appliqueeLe: { gte: debutJourneeUtc(NOW) },
    });
  });

  it("relit le mode DANS la transaction : observation l'emporte sur la décision d'appel", async () => {
    const { tx } = txApp({ mode: "observation" });
    expect(await appliquerProposition(tx, entreeAuto())).toEqual({
      ok: false,
      motif: "mode_non_proposition",
    });
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });

  it("relit l'arrêt d'urgence DANS la transaction, pas le pré-contrôle de l'appelant", async () => {
    // Le pré-contrôle d'auto-borne (1er appel) est passé ; l'arrêt s'allume avant l'écriture.
    const { tx } = txApp();
    const killSwitchActif = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { d } = deps([candidate("m1")], {
      killSwitch: killSwitchActif,
      appliquer: (e) =>
        appliquerProposition(tx, {
          ...e,
          decidePar: DECIDE_PAR_AUTO,
          killSwitchActif,
          conforme: async () => true,
          env: ALLUME,
        }),
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b).toEqual({ appliquees: 0, restees: [{ id: "m1", motif: "arret_urgence" }] });
    expect(killSwitchActif).toHaveBeenCalledTimes(2);
    expect(tx.articleTranslation.updateMany).not.toHaveBeenCalled();
  });
});
