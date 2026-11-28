import { describe, expect, it, vi } from "vitest";

import {
  DECIDE_PAR_AUTO,
  QUOTA_MODIFS_MAX_JOUR_DEFAUT,
  SEUIL_VALIDATIONS_AUTO,
  autoChampsDepuisValeur,
  debutJourneeUtc,
  quotaModifsDepuisValeur,
  traiterPropositionsAutoBornees,
  type DependancesAutoBorne,
  type PropositionCandidate,
} from "../auto-borne";
import { appliquerProposition, type TxApplication } from "../appliquer";
import { hashTexte } from "../journal";

const NOW = new Date("2026-12-01T10:00:00Z");
const AVANT = "Description actuelle de 3 étapes.";
const APRES = "Description plus claire en 3 étapes.";

const candidate = (id: string, over: Partial<PropositionCandidate> = {}): PropositionCandidate => ({
  id,
  champ: "metaDescription",
  cibleType: "article",
  ...over,
});

/** Faux tx de P14 : une proposition ouverte, la traduction FR dans l'état « avant ». */
function txApp() {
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
    seoModification: {
      findUnique: vi.fn().mockResolvedValue(ligne),
      findFirst: vi.fn().mockResolvedValue(null),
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
  } satisfies TxApplication;
  return { tx, dateAvant };
}

interface OptionsDeps {
  /** Réponses successives de `count` : d'abord les validations humaines, puis les écritures du jour. */
  readonly validations?: number;
  readonly ecrituresJour?: number;
  readonly config?: unknown;
  readonly quota?: unknown;
  readonly killSwitch?: () => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly appliquer?: DependancesAutoBorne["appliquer"];
}

function deps(candidates: ReadonlyArray<PropositionCandidate>, o: OptionsDeps = {}) {
  // `count` est appelé pour deux compteurs : on distingue par la clause `where`.
  const count = vi.fn(async (a: { where: { decidePar?: unknown } }) =>
    a.where.decidePar === DECIDE_PAR_AUTO
      ? (o.ecrituresJour ?? 0)
      : (o.validations ?? SEUIL_VALIDATIONS_AUTO),
  );
  const appliquer = o.appliquer ?? vi.fn().mockResolvedValue({ ok: true, cheminsARevalider: [] });
  const d: DependancesAutoBorne = {
    prisma: { seoModification: { count } },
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
    env: o.env ?? { CONTENT_PILOTAGE_SEO: "true" },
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
    // Le compteur vise le journal : état appliquée/mesurée, décision HUMAINE (pas auto).
    const arg = count.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(arg.where).toMatchObject({
      champ: "metaDescription",
      etat: { in: ["appliquee", "mesuree"] },
      decidePar: { not: null, notIn: [DECIDE_PAR_AUTO] },
    });
  });

  it("20 validations dont un retour arrière : l'annulée sort du compteur, la proposition reste en file", async () => {
    // 20 lignes appliquées par un humain, dont 1 annulée depuis (etat "annulee") : le compteur
    // du journal n'en voit que 19 → sous le seuil.
    const { d, appliquer } = deps([candidate("m1")], { validations: SEUIL_VALIDATIONS_AUTO - 1 });
    expect((await traiterPropositionsAutoBornees(d)).restees[0]!.motif).toBe(
      "validations_insuffisantes",
    );
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("quota du jour atteint : la proposition reste en file", async () => {
    const { d, appliquer } = deps([candidate("m1")], { ecrituresJour: 3, quota: 3 });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b.restees).toEqual([{ id: "m1", motif: "quota_atteint" }]);
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("kill switch coupé entre la décision et l'écriture : aucune écriture", async () => {
    // Deux propositions éligibles ; l'arrêt d'urgence s'allume après la première écriture.
    let actif = false;
    const appliquer = vi.fn(async () => {
      actif = true; // coupé entre-temps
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
      appliquer: (id) =>
        appliquerProposition(tx, {
          modificationId: id,
          decidePar: DECIDE_PAR_AUTO,
          maintenant: NOW,
          mode: { mode: "auto_borne" },
          killSwitchActif: false,
          conforme: async () => true,
          env: { CONTENT_PILOTAGE_SEO: "true" },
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
  });

  it("refus du chemin P14 (ex. verrou des 28 jours) : la proposition reste en file avec le motif", async () => {
    const { d } = deps([candidate("m1")], {
      appliquer: vi.fn().mockResolvedValue({ ok: false, motif: "verrou" }),
    });
    const b = await traiterPropositionsAutoBornees(d);
    expect(b).toEqual({ appliquees: 0, restees: [{ id: "m1", motif: "verrou" }] });
  });
});
