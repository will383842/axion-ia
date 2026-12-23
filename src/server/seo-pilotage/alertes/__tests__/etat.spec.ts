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

const notifyMock = vi.hoisted(() => vi.fn());
vi.mock("@/server/notifications", () => ({ notify: notifyMock }));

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
  function fabrique(
    env: Record<string, string>,
    etatsStockes: unknown = null,
    opt: {
      /** Lectures successives du document d'états (la dernière se répète). */
      lectures?: unknown[];
      lectureEchoue?: boolean;
      robotsModifieLe?: string;
      envoyer?: DepsAlertes["envoyer"];
      notifier?: NonNullable<DepsAlertes["notifierGrave"]>;
    } = {},
  ) {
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
        findUnique: vi.fn(async (a: { where: { key: string } }) => {
          if (a.where.key === "exploration_sondeur_robots" && opt.robotsModifieLe) {
            return {
              value: {
                mesureLe: T0.toISOString(),
                verification: { robots: [] },
                robotsTxt: { modifieLe: opt.robotsModifieLe },
              },
            };
          }
          if (a.where.key !== CLE_ETATS_ALERTES) return null;
          if (opt.lectureEchoue) throw new Error("base");
          const v = opt.lectures
            ? opt.lectures[Math.min(lecture++, opt.lectures.length - 1)]
            : etatsStockes;
          return v ? { value: v } : null;
        }),
        upsert: ecrit,
      },
      $queryRaw: vide,
    } as unknown as DepsAlertes["prisma"];
    let lecture = 0;
    const vus = new Set<string>();
    const redis = {
      set: vi.fn(async (...a: unknown[]) =>
        vus.has(String(a[0])) ? null : (vus.add(String(a[0])), "OK"),
      ),
      del: vi.fn(async (...ks: string[]) => {
        ks.forEach((k) => vus.delete(k));
      }),
    };
    const envoyer = vi.fn(opt.envoyer ?? (async () => ({ messageId: "m" })));
    const notifierGrave = vi.fn(opt.notifier ?? (async () => undefined));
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
    return { deps, envoyer, notifierGrave, ecrit, redis };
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

  const ROBOTS = "2026-12-15T08:00:00Z";
  const TG = { SEO_ALERTES_TELEGRAM_ENABLED: "true" };
  const rapportee = (cle: string, etat: string, marqueLe?: string) => ({
    etat,
    premiereLe: T0.toISOString(),
    derniereLe: T0.toISOString(),
    renvois: 1,
    ...(marqueLe ? { marqueLe } : {}),
  });

  it("tacheAlertes appelle Telegram pour une alerte grave (robots-txt-modifie)", async () => {
    const f = fabrique(TG, null, { robotsModifieLe: ROBOTS });
    await tacheAlertes(f.deps);
    expect(f.notifierGrave).toHaveBeenCalledTimes(1);
    expect(f.notifierGrave).toHaveBeenCalledWith(
      expect.objectContaining({ cle: expect.stringMatching(/^robots-txt-modifie/) }),
    );
  });

  it("« fausse » sur une modification de robots.txt ne tait pas la modification SUIVANTE", async () => {
    const premiere = fabrique(TG, null, { robotsModifieLe: ROBOTS });
    await tacheAlertes(premiere.deps);
    const cle = (premiere.notifierGrave.mock.calls[0] as unknown as [{ cle: string }])[0].cle;
    const stock = {
      version: 1,
      fausses: 1,
      alertes: { [cle]: rapportee("fausse", "fausse", ROBOTS) },
    };
    // même modification : tue
    const meme = fabrique(TG, stock, { robotsModifieLe: ROBOTS });
    await tacheAlertes(meme.deps);
    expect(meme.notifierGrave).not.toHaveBeenCalled();
    // nouvelle modification : part
    const autre = fabrique(TG, stock, { robotsModifieLe: "2026-12-16T09:00:00Z" });
    await tacheAlertes(autre.deps);
    expect(autre.notifierGrave).toHaveBeenCalledTimes(1);
  });

  it("Telegram grave part même si le courriel échoue", async () => {
    const f = fabrique(TG, null, {
      robotsModifieLe: ROBOTS,
      envoyer: async () => {
        throw new Error("smtp");
      },
    });
    await expect(tacheAlertes(f.deps)).rejects.toThrow("smtp");
    expect(f.notifierGrave).toHaveBeenCalledTimes(1);
  });

  it("Telegram en échec (le notificateur lève) : sa clé est libérée, la grave repart, le courriel non", async () => {
    let tombe = true;
    const f = fabrique(TG, null, {
      robotsModifieLe: ROBOTS,
      notifier: async () => {
        if (tombe) throw new Error("telegram");
      },
    });
    expect(await tacheAlertes(f.deps)).toMatchObject({ issue: "fait" });
    expect(f.redis.del).toHaveBeenCalledWith(
      expect.stringMatching(/^seo-pilotage:alerte-tg:robots-txt-modifie/),
    );
    tombe = false;
    await tacheAlertes(f.deps);
    expect(f.notifierGrave).toHaveBeenCalledTimes(2);
    expect(f.envoyer).toHaveBeenCalledTimes(1);
  });

  it("lecture des états en échec : on ne filtre pas et on n'écrit RIEN", async () => {
    const f = fabrique(TG, null, { lectureEchoue: true, robotsModifieLe: ROBOTS });
    expect(await tacheAlertes(f.deps)).toMatchObject({ issue: "fait" });
    expect(f.envoyer).toHaveBeenCalledTimes(1);
    expect(f.ecrit).not.toHaveBeenCalled();
  });

  it("document d'états de version inconnue ou illisible : jamais écrasé", async () => {
    for (const stock of [
      { version: 2, fausses: 4, alertes: { a: rapportee("a", "fausse") } },
      "texte",
      { version: 1, alertes: "pas un objet" },
    ]) {
      const f = fabrique({}, stock);
      await tacheAlertes(f.deps);
      expect(f.ecrit).not.toHaveBeenCalled();
    }
  });

  it("marquage posé pendant le passage : relu avant d'écrire, il n'est pas perdu", async () => {
    const cle = `page-en-panne:${PAGES_STRATEGIQUES[0]}`;
    const avant = { version: 1, fausses: 0, alertes: { [cle]: rapportee(cle, "en_cours") } };
    const apres = {
      version: 1,
      fausses: 1,
      alertes: { [cle]: rapportee(cle, "fausse", "2026-12-16T10:00:30Z") },
    };
    const f = fabrique({}, null, { lectures: [avant, apres] });
    await tacheAlertes(f.deps);
    const ecrit = (
      f.ecrit.mock.calls[0] as unknown as [
        { update: { value: { fausses: number; alertes: Record<string, { etat: string }> } } },
      ]
    )[0].update.value;
    expect(ecrit.alertes[cle]?.etat).toBe("fausse");
    expect(ecrit.fausses).toBe(1);
  });

  describe("notificateur par défaut (notify ne lève jamais)", () => {
    const envTg = { ...TG };
    it("notify rend {ok:false, telegram:'failed'} : échec, clé Telegram libérée, courriel pas renvoyé", async () => {
      notifyMock.mockReset();
      notifyMock.mockResolvedValue({ ok: false, channels: { telegram: "failed" } });
      const f = fabrique(envTg, null, { robotsModifieLe: ROBOTS });
      delete (f.deps as { notifierGrave?: unknown }).notifierGrave;
      await tacheAlertes(f.deps);
      expect(notifyMock).toHaveBeenCalledTimes(1);
      expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({ sync: true });
      expect(f.redis.del).toHaveBeenCalledWith(
        expect.stringMatching(/^seo-pilotage:alerte-tg:robots-txt-modifie/),
      );
      expect(f.redis.del).not.toHaveBeenCalledWith(expect.stringMatching(/^seo-pilotage:alerte:/));
      // passage suivant : Telegram réessaie, le courriel ne repart pas
      await tacheAlertes(f.deps);
      expect(notifyMock).toHaveBeenCalledTimes(2);
      expect(f.envoyer).toHaveBeenCalledTimes(1);
    });

    it("Telegram non configuré (skipped) = échec ; sent et deduped = succès", async () => {
      for (const [res, repart] of [
        [{ ok: false, channels: { telegram: "skipped" } }, true],
        [{ ok: true, channels: { telegram: "sent" } }, false],
        [{ ok: true, deduped: true, channels: {} }, false],
      ] as const) {
        notifyMock.mockReset();
        notifyMock.mockResolvedValue(res);
        const f = fabrique(envTg, null, { robotsModifieLe: ROBOTS });
        delete (f.deps as { notifierGrave?: unknown }).notifierGrave;
        await tacheAlertes(f.deps);
        await tacheAlertes(f.deps);
        expect(notifyMock).toHaveBeenCalledTimes(repart ? 2 : 1);
      }
    });
  });
});
