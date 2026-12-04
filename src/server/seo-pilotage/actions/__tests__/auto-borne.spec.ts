import { describe, expect, it, vi } from "vitest";

import {
  DECIDE_PAR_AUTO,
  JOURS_ANTI_ANNULATION_AUTO,
  QUOTA_MODIFS_MAX_JOUR_DEFAUT,
  SEUIL_VALIDATIONS_AUTO,
  autoChampsDepuisValeur,
  compterAnnulationsAutoRecentes,
  compterAnnulationsHumaines,
  compterEcrituresAutoDuJour,
  compterValidationsHumaines,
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

/** Faux journal qui FILTRE réellement sur `where` (etat, champ, decidePar, dates). */
function correspond(l: LigneJournal, where: Record<string, unknown>): boolean {
  for (const [cle, attendu] of Object.entries(where)) {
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
      const a = attendu as { gte?: Date };
      if (a.gte && (!(valeur instanceof Date) || valeur.getTime() < a.gte.getTime())) return false;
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
  readonly validations?: number;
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
    return o.validations ?? SEUIL_VALIDATIONS_AUTO;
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
  it("validations humaines : clause COMPLÈTE, cible article", async () => {
    const { prisma, count } = fauxJournal([]);
    await compterValidationsHumaines(prisma, "metaDescription");
    expect(clause(count.mock.calls[0]![0])).toEqual({
      cibleType: "article",
      champ: "metaDescription",
      etat: { in: ["appliquee", "mesuree"] },
      decidePar: { not: null, notIn: [DECIDE_PAR_AUTO] },
    });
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

  it("moins de 20 validations humaines sur le champ : la proposition reste en file", async () => {
    const { d, appliquer, count } = deps([candidate("m1")], {
      validations: SEUIL_VALIDATIONS_AUTO - 1,
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b.restees).toEqual([{ id: "m1", motif: "validations_insuffisantes" }]);
    expect(appliquer).not.toHaveBeenCalled();
    // Clause COMPLÈTE : état appliquée/mesurée, décision HUMAINE, cible article.
    expect(clause(count.mock.calls[0]![0])).toEqual({
      cibleType: "article",
      champ: "metaDescription",
      etat: { in: ["appliquee", "mesuree"] },
      decidePar: { not: null, notIn: [DECIDE_PAR_AUTO] },
    });
  });

  it("20 validations humaines mais un retour arrière sur le champ : la proposition reste en file", async () => {
    // Vraie fausse base : 20 lignes encore appliquées + 1 ligne passée à `annulee`. Le compteur
    // « valeurs appliquées » vaut bien 20, mais l'annulation humaine ferme l'ouverture du mode.
    const { prisma } = fauxJournal([
      ...Array.from({ length: 20 }, (_, i) =>
        ligne({ etat: "appliquee", decidePar: `admin-${i}` }),
      ),
      ligne({
        etat: "annulee",
        decidePar: "admin-20",
        annuleeLe: new Date("2026-11-20T00:00:00Z"),
      }),
    ]);
    const { d, appliquer } = deps([candidate("m1")], { prisma });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b.restees).toEqual([{ id: "m1", motif: "annulation_passee" }]);
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("19 appliquées + 1 annulée : le filtre d'état ramène sous le seuil", async () => {
    const { prisma } = fauxJournal([
      ...Array.from({ length: 19 }, (_, i) => ligne({ etat: "mesuree", decidePar: `admin-${i}` })),
      ligne({ etat: "annulee", decidePar: "admin-19", annuleeLe: NOW }),
    ]);
    const { d, appliquer } = deps([candidate("m1")], { prisma });
    expect((await traiterPropositionsAutoBornees(d)).restees[0]!.motif).toBe(
      "validations_insuffisantes",
    );
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("écriture auto annulée depuis moins de 30 jours : le mode se ferme pour ce champ", async () => {
    const { prisma } = fauxJournal([
      ...Array.from({ length: 20 }, (_, i) =>
        ligne({ etat: "appliquee", decidePar: `admin-${i}` }),
      ),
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
      ...Array.from({ length: 20 }, (_, i) =>
        ligne({ etat: "appliquee", decidePar: `admin-${i}` }),
      ),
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
