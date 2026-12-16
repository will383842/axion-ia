import { describe, expect, it, vi } from "vitest";

import { construireCourrielAlertes } from "../courriel";
import type { Alerte } from "../detecteurs";
import {
  CLE_ETATS_ALERTES,
  DELAI_REOUVERTURE_REGLEE_JOURS,
  ETAT_VIDE,
  appliquerEtats,
  marquerAlerte,
  telegramGravesActif,
} from "../etat";
import { PAGES_STRATEGIQUES } from "../../inspection/priorites";
import { tacheAlertes, type DepsAlertes } from "../tache";

const T0 = new Date("2026-12-16T10:00:00Z");
const jours = (n: number): Date => new Date(T0.getTime() + n * 86_400_000);
const alerte = (cle: string, grave = false): Alerte => ({
  cle,
  titre: `titre ${cle}`,
  quoi: "q",
  action: "a",
  ...(grave ? { grave: true } : {}),
});

describe("états d'alerte (P-mesure-5)", () => {
  it("une alerte nouvelle part et passe « en cours » (1 envoi)", () => {
    const r = appliquerEtats(ETAT_VIDE, [alerte("a")], T0);
    expect(r.aEnvoyer.map((x) => x.cle)).toEqual(["a"]);
    expect(r.etats.alertes["a"]).toMatchObject({ etat: "en_cours", renvois: 1 });
  });

  it("un renvoi incrémente le compteur ; « vue » ne coupe pas les renvois", () => {
    let e = appliquerEtats(ETAT_VIDE, [alerte("a")], T0).etats;
    e = marquerAlerte(e, "a", "vue", jours(0.1)).etats;
    const r = appliquerEtats(e, [alerte("a")], jours(1));
    expect(r.aEnvoyer).toHaveLength(1);
    expect(r.etats.alertes["a"]).toMatchObject({ etat: "vue", renvois: 2 });
  });

  it("« réglée » : plus de renvoi tant que l'alerte reste détectée", () => {
    let e = appliquerEtats(ETAT_VIDE, [alerte("a")], T0).etats;
    e = marquerAlerte(e, "a", "reglee", jours(0.5)).etats;
    expect(appliquerEtats(e, [alerte("a")], jours(1)).aEnvoyer).toEqual([]);
    expect(appliquerEtats(e, [alerte("a")], jours(2)).aEnvoyer).toEqual([]);
  });

  it("« réglée » puis disparue, puis de retour : NOUVELLE alerte", () => {
    let e = appliquerEtats(ETAT_VIDE, [alerte("a")], T0).etats;
    e = marquerAlerte(e, "a", "reglee", jours(0.5)).etats;
    e = appliquerEtats(e, [], jours(1)).etats; // le problème a disparu
    const r = appliquerEtats(e, [alerte("a")], jours(2));
    expect(r.aEnvoyer.map((x) => x.cle)).toEqual(["a"]);
    expect(r.etats.alertes["a"]).toMatchObject({ etat: "en_cours", renvois: 1 });
  });

  it("« réglée » mais jamais disparue au-delà du délai : rouverte", () => {
    let e = appliquerEtats(ETAT_VIDE, [alerte("a")], T0).etats;
    e = marquerAlerte(e, "a", "reglee", jours(0.5)).etats;
    const r = appliquerEtats(e, [alerte("a")], jours(0.5 + DELAI_REOUVERTURE_REGLEE_JOURS + 1));
    expect(r.aEnvoyer.map((x) => x.cle)).toEqual(["a"]);
  });

  it("« fausse alerte » : compteur +1, plus de renvoi, même après retour", () => {
    let e = appliquerEtats(ETAT_VIDE, [alerte("a")], T0).etats;
    const m = marquerAlerte(e, "a", "fausse", jours(0.5));
    expect(m.etats.fausses).toBe(1);
    e = m.etats;
    expect(appliquerEtats(e, [alerte("a")], jours(1)).aEnvoyer).toEqual([]);
    e = appliquerEtats(e, [], jours(2)).etats;
    expect(appliquerEtats(e, [alerte("a")], jours(3)).aEnvoyer).toEqual([]);
  });

  it("marquer deux fois « fausse » ne compte qu'une fois ; clé inconnue : refusée", () => {
    let e = appliquerEtats(ETAT_VIDE, [alerte("a")], T0).etats;
    e = marquerAlerte(e, "a", "fausse", jours(1)).etats;
    expect(marquerAlerte(e, "a", "fausse", jours(2)).etats.fausses).toBe(1);
    expect(marquerAlerte(e, "inconnue", "vue", jours(2)).ok).toBe(false);
  });

  it("telegramGravesActif : seule la valeur exacte « true » allume", () => {
    expect(telegramGravesActif({ SEO_ALERTES_TELEGRAM_ENABLED: "true" })).toBe(true);
    for (const v of [undefined, "", "TRUE", "1", " true"])
      expect(telegramGravesActif({ SEO_ALERTES_TELEGRAM_ENABLED: v })).toBe(false);
  });
});

describe("courriel d'alerte : en-tête", () => {
  it("sans émoji, avec « Axion-IA.com »", () => {
    const m = construireCourrielAlertes([alerte("a")], "https://x");
    expect(m.subject).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(m.html).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(m.subject).toContain("Axion-IA.com");
  });
});

describe("tâche : états et Telegram des graves", () => {
  const ENV = {
    CONTENT_PILOTAGE_SEO: "true",
    CONTENT_PILOTAGE_ALERTES: "true",
    DATABASE_URL: "postgresql://u:p@db:5432/x",
    NEXT_PUBLIC_SITE_URL: "https://axion-ia.com",
  };
  function fabrique(env: Record<string, string>, etatsStockes: unknown = null) {
    const vide = vi.fn(async () => []);
    const ecrit = vi.fn(async () => ({}));
    const prisma = {
      gscImportRun: { findFirst: vi.fn(async () => null), findMany: vide },
      gscPageJour: { groupBy: vide },
      seoOpportunite: { findMany: vide },
      gscRequete: { findMany: vide },
      gscPageRequeteJour: { groupBy: vide },
      gscInspection: { findMany: vide },
      contentGenConfig: {
        findMany: vide,
        findUnique: vi.fn(async (a: { where: { key: string } }) =>
          a.where.key === CLE_ETATS_ALERTES && etatsStockes ? { value: etatsStockes } : null,
        ),
        upsert: ecrit,
      },
      $queryRaw: vide,
    } as unknown as DepsAlertes["prisma"];
    const vus = new Set<string>();
    const redis = {
      set: vi.fn(async (...a: unknown[]) =>
        vus.has(String(a[0])) ? null : (vus.add(String(a[0])), "OK"),
      ),
      del: vi.fn(async () => undefined),
    };
    const envoyer = vi.fn(async () => ({ messageId: "m" }));
    const notifierGrave = vi.fn(async () => undefined);
    const deps: DepsAlertes = {
      prisma,
      redis,
      envoyer,
      journaliser: vi.fn(async () => undefined),
      env: { ...ENV, ...env },
      // /fr/audit en panne (500) : alerte « page-en-panne », non grave ; un robots modifié est grave.
      fetcher: (async () => new Response("", { status: 500 })) as typeof fetch,
      pause: async () => undefined,
      maintenant: () => T0,
      lireDepense: async () => null,
      notifierGrave,
    };
    return { deps, envoyer, notifierGrave, ecrit };
  }

  it("toutes les alertes « réglées » : aucun courriel ; sinon le courriel part", async () => {
    const reglees = Object.fromEntries(
      PAGES_STRATEGIQUES.map((c) => [
        `page-en-panne:${c}`,
        {
          etat: "reglee",
          premiereLe: T0.toISOString(),
          derniereLe: T0.toISOString(),
          renvois: 1,
          marqueLe: T0.toISOString(),
        },
      ]),
    );
    const tue = fabrique({}, { version: 1, fausses: 0, alertes: reglees });
    expect(await tacheAlertes(tue.deps)).toMatchObject({ issue: "fait", envoyees: 0 });
    expect(tue.envoyer).not.toHaveBeenCalled();

    const parle = fabrique({}, null);
    const r = await tacheAlertes(parle.deps);
    expect(r).toMatchObject({ issue: "fait" });
    expect(parle.envoyer).toHaveBeenCalledTimes(1);
    expect(parle.ecrit).toHaveBeenCalled(); // états posés : « en cours », 1 envoi
  });

  it("grave + interrupteur éteint : pas d'appel notify ; allumé : un appel par grave", async () => {
    const grave: Alerte = { ...alerte("robots-txt-modifie", true) };
    const a = fabrique({});
    const b = fabrique({ SEO_ALERTES_TELEGRAM_ENABLED: "true" });
    const { envoyerGravesTelegram } = await import("../tache");
    await envoyerGravesTelegram([grave, alerte("x")], a.deps);
    await envoyerGravesTelegram([grave, alerte("x")], b.deps);
    expect(a.notifierGrave).not.toHaveBeenCalled();
    expect(b.notifierGrave).toHaveBeenCalledTimes(1);
    expect(b.notifierGrave).toHaveBeenCalledWith(
      expect.objectContaining({ cle: "robots-txt-modifie" }),
    );
  });
});
