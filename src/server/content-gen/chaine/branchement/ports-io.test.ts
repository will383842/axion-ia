/** Lot L4 : parties testables sans base ni réseau des ports réels (conception § 6, tests 18, 19, 23). */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn() }));
vi.mock("../../strategie/carte-requetes-source", () => ({ chargerCarteRequetes: vi.fn() }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../porte-qualite-contexte-reel-io", () => ({ enrichirContexteReel: vi.fn() }));
vi.mock("../../porte-qualite-coupe-circuit-io", () => ({ lireVueCoupeCircuitIo: vi.fn() }));
vi.mock("../../queue/plafond-jour", () => ({
  depenseDuJourParisUsd: vi.fn(),
  plafondJourUsd: vi.fn(),
  plafondJourUsdEffectif: vi.fn(async () => 15),
  verifierPlafondJour: vi.fn(),
}));

vi.mock("../roles/pages-reelles", async (orig) => ({
  ...(await orig<typeof import("../roles/pages-reelles")>()),
  pagesProchesDuTitre: vi.fn(() => []),
}));

import { pagesProchesDuTitre } from "../roles/pages-reelles";
import { sendTelegram } from "@/lib/telegram";
import { prisma } from "@/lib/prisma";
import { chargerCarteRequetes } from "../../strategie/carte-requetes-source";
import { BlogClaudeRefusError } from "../../providers/blog-claude-ledger";
import { HOTES_DEFAUT, hotesDepuisUrl } from "../roles/pages-reelles";
import { PlafondAtteintError } from "../roles/commun";
import { FactCheckClaudeError } from "../../clients/claude-search";
import { ChaineEteinteError } from "../roles/interrupteur";
import {
  MESSAGE_CARTE_INDISPONIBLE,
  adressePrivee,
  appelQuiReporte,
  lireCarteOuReporter,
  creerPortsChaine,
  briefPretDepuisJson,
  repriseDepuisJson,
  testerLienExterne,
} from "./ports-io";
import { contexteJob } from "@/server/queue/lib/signal-job";

const requete = { role: "strateg", modele: "m", system: "s", user: "u", maxTokens: 1 } as never;

describe("appelQuiReporte : un plafond reporte, il n'abandonne jamais", () => {
  for (const code of [
    "plafond_jour",
    "plafond_mois",
    "suspendu",
    "eteint",
    "credit_refuse",
  ] as const) {
    it(`« ${code} » devient un report (ChaineEteinteError)`, async () => {
      const appel = appelQuiReporte(async () => {
        throw new BlogClaudeRefusError("refus", code);
      });
      await expect(appel(requete)).rejects.toBeInstanceOf(ChaineEteinteError);
    });
  }
  for (const code of ["modele_interdit", "config_invalide"] as const) {
    it(`« ${code} » reste une erreur franche`, async () => {
      const appel = appelQuiReporte(async () => {
        throw new BlogClaudeRefusError("refus", code);
      });
      await expect(appel(requete)).rejects.toBeInstanceOf(BlogClaudeRefusError);
    });
  }
  it("plafond du job entier : abandon motivé « plafond atteint », pas une erreur inattendue", async () => {
    const appel = appelQuiReporte(async () => {
      throw new BlogClaudeRefusError("refus", "plafond_job");
    });
    await expect(appel(requete)).rejects.toBeInstanceOf(PlafondAtteintError);
  });
  it.each([
    ["429", new FactCheckClaudeError("HTTP 429", "appel", 429)],
    ["529", new FactCheckClaudeError("HTTP 529", "appel", 529)],
    ["500", new FactCheckClaudeError("HTTP 500", "appel", 500)],
    ["clé refusée", new FactCheckClaudeError("HTTP 401", "appel", 401)],
    ["crédit épuisé", new FactCheckClaudeError("Your credit balance is too low", "appel", 400)],
    ["réponse coupée", new FactCheckClaudeError("réponse illisible", "appel")],
    ["coupure réseau", new TypeError("fetch failed", { cause: new Error("ECONNRESET") })],
    ["délai", Object.assign(new Error("délai"), { name: "TimeoutError" })],
  ])("panne du fournisseur (%s) : report, jamais un abandon", async (_nom, panne) => {
    const appel = appelQuiReporte(async () => {
      throw panne;
    });
    await expect(appel(requete)).rejects.toBeInstanceOf(ChaineEteinteError);
  });
  it.each([
    ["requête refusée", new FactCheckClaudeError("HTTP 400 : bad request", "appel", 400)],
    ["usage absent", new FactCheckClaudeError("usage", "reponse_invalide")],
    ["erreur du code", new Error("undefined is not a function")],
  ])("%s : reste une erreur franche", async (_nom, erreur) => {
    const appel = appelQuiReporte(async () => {
      throw erreur;
    });
    await expect(appel(requete)).rejects.toBe(erreur);
  });
  it("une réponse normale passe telle quelle", async () => {
    const r = { texte: "x", coutUsd: 0.1, sources: [] };
    expect(await appelQuiReporte(async () => r)(requete)).toBe(r);
  });
});

describe("briefPretDepuisJson (points de reprise, test 18)", () => {
  it("refuse tout ce qui n'est pas une enveloppe valide : pas de demi-rejeu", () => {
    expect(briefPretDepuisJson(null)).toBeNull();
    expect(briefPretDepuisJson([])).toBeNull();
    expect(briefPretDepuisJson({ version: 2 })).toBeNull();
    expect(briefPretDepuisJson({ version: 1, brief: {}, structure: {} })).toBeNull();
  });
});

describe("adressePrivee (anti-SSRF)", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "pas-une-ip",
  ])("%s est refusée", (a) => expect(adressePrivee(a)).toBe(true));
  it.each(["93.184.216.34", "172.32.0.1", "8.8.8.8", "2606:4700:4700::1111"])(
    "%s est publique",
    (a) => expect(adressePrivee(a)).toBe(false),
  );
});

describe("testerLienExterne", () => {
  const publique = async () => ["93.184.216.34"];

  it("suit les redirections à la main et rend le statut et l'URL finale", async () => {
    const requeter = vi
      .fn()
      .mockResolvedValueOnce({ status: 301, location: "https://www.exemple.fr/b" })
      .mockResolvedValueOnce({ status: 200, location: null });
    const r = await testerLienExterne("https://exemple.fr/a", { resoudre: publique, requeter });
    expect(r).toEqual({ statut: 200, urlFinale: "https://www.exemple.fr/b" });
  });

  it("refuse un hôte non public AVANT toute requête", async () => {
    const requeter = vi.fn();
    await expect(
      testerLienExterne("http://localhost/x", { resoudre: publique, requeter }),
    ).rejects.toThrow();
    expect(requeter).not.toHaveBeenCalled();
  });

  it("refuse un nom public qui se résout vers une adresse privée", async () => {
    const requeter = vi.fn();
    await expect(
      testerLienExterne("https://piege.exemple.fr/x", {
        resoudre: async () => ["10.0.0.5"],
        requeter,
      }),
    ).rejects.toThrow(/non publique/);
    expect(requeter).not.toHaveBeenCalled();
  });

  it("une redirection vers une adresse privée est refusée au saut suivant", async () => {
    const resoudre = vi
      .fn()
      .mockResolvedValueOnce(["93.184.216.34"])
      .mockResolvedValueOnce(["127.0.0.1"]);
    const requeter = vi
      .fn()
      .mockResolvedValue({ status: 302, location: "https://interne.exemple.fr/" });
    await expect(
      testerLienExterne("https://exemple.fr/a", { resoudre, requeter }),
    ).rejects.toThrow();
    expect(requeter).toHaveBeenCalledTimes(1);
  });

  it("trop de redirections : jamais 200", async () => {
    const requeter = vi.fn().mockResolvedValue({ status: 302, location: "https://exemple.fr/z" });
    const r = await testerLienExterne("https://exemple.fr/a", { resoudre: publique, requeter });
    expect(r.statut).not.toBe(200);
  });

  it("HEAD refusé (405) : le GET tranche", async () => {
    const requeter = vi
      .fn()
      .mockResolvedValueOnce({ status: 405, location: null })
      .mockResolvedValueOnce({ status: 200, location: null });
    const r = await testerLienExterne("https://exemple.fr/a", { resoudre: publique, requeter });
    expect(r.statut).toBe(200);
    expect(requeter.mock.calls.map((c) => c[1])).toEqual(["HEAD", "GET"]);
  });

  it("schéma non http(s) refusé", async () => {
    await expect(
      testerLienExterne("file:///etc/passwd", { resoudre: publique, requeter: vi.fn() }),
    ).rejects.toThrow();
  });
});

describe("repriseDepuisJson (R4 : points de reprise après l'écriture)", () => {
  const article = { directAnswer: "R.", bodyHtml: "<h2>A</h2>", faq: [], h1DansSortieBrute: false };
  const verdict = { versionPorte: "v1", verdict: "publiable", note: 90, criteres: [] };

  it("relit l'article, le compteur de réécritures et le verdict", () => {
    const r = repriseDepuisJson({
      version: 1,
      reprise: { version: 1, article, reecritures: 1, verdict },
    });
    expect(r).toMatchObject({ article, reecritures: 1, verdict });
  });

  it("relit les preuves confirmées ; une preuve abîmée est ignorée, sans perdre le texte", () => {
    const bonne = { phrase: "Une phrase prouvée.", url: "https://www.insee.fr/a" };
    const reprise = { version: 1, article, reecritures: 1, preuves: [bonne, { phrase: 3 }, null] };
    expect(repriseDepuisJson({ reprise })?.preuves).toEqual([bonne]);
    expect(repriseDepuisJson({ reprise: { ...reprise, preuves: "x" } })?.preuves).toBeUndefined();
  });

  it("une enveloppe de brief ancienne, sans reprise, rend null (compatible avec l'existant)", () => {
    expect(repriseDepuisJson({ version: 1, brief: {}, structure: {} })).toBeNull();
    expect(repriseDepuisJson(null)).toBeNull();
  });

  it("une reprise abîmée rend null : on repaie plutôt que de rejouer à moitié", () => {
    expect(
      repriseDepuisJson({
        reprise: { version: 1, article: { ...article, bodyHtml: "" }, reecritures: 0 },
      }),
    ).toBeNull();
    expect(repriseDepuisJson({ reprise: { version: 1, article, reecritures: -1 } })).toBeNull();
    expect(repriseDepuisJson({ reprise: { version: 2, article, reecritures: 0 } })).toBeNull();
  });

  it("un verdict illisible est ignoré, l'article reste repris", () => {
    const r = repriseDepuisJson({
      reprise: { version: 1, article, reecritures: 0, verdict: { note: "x" } },
    });
    expect(r?.verdict).toBeUndefined();
    expect(r?.article).toEqual(article);
  });
});

describe("creerPortsChaine : deposerEnRelecture sur la voie API (C44)", () => {
  const contenuMin = (relectureObligatoire: boolean) => ({ relectureObligatoire }) as never;
  const brancher = () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const upsert = vi.fn(async () => ({}));
    Object.assign(prisma as object, {
      contenuBrief: { updateMany },
      reviewQueue: { upsert },
    });
    return { updateMany, upsert };
  };

  it("fond non corrigé : fiche en attente avec la note de relecture humaine", async () => {
    const { updateMany, upsert } = brancher();
    const ports = await creerPortsChaine("j-fond", "blog_article");
    await ports.deposerEnRelecture(contenuMin(true));
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith({
      where: { jobId: "j-fond" },
      create: {
        jobId: "j-fond",
        status: "pending",
        reviewNotes: "[C44] fond non corrigé, relecture humaine",
      },
      update: { reviewNotes: "[C44] fond non corrigé, relecture humaine" },
    });
  });

  it("sinon : le brief est confirmé, aucune fiche posée ici", async () => {
    const { updateMany, upsert } = brancher();
    const ports = await creerPortsChaine("j-ok", "blog_article");
    await ports.deposerEnRelecture(contenuMin(false));
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("creerPortsChaine : l'alerte de carte indisponible ne part qu'au premier usage de la carte", () => {
  it("aucune alerte à la création ; une seule au premier appel, pas au second", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    const ports = await creerPortsChaine("j1", "blog_article");
    expect(warn).not.toHaveBeenCalled();
    expect(() => ports.urlCouvrante("x")).toThrow(ChaineEteinteError);
    expect(() => ports.pageProprietaire("x")).toThrow(ChaineEteinteError);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toMatchObject({
      evt: "chaine.carte_requetes_indisponible",
      jobId: "j1",
    });
    warn.mockRestore();
  });

  it("l'alerte Telegram chaine.carte_requetes_indisponible part avec la cause", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(sendTelegram).mockClear();
    await expect(
      lireCarteOuReporter(async () => ({ carte: new Map() }) as never, {
        jobId: "j9",
        contentType: "blog",
      }),
    ).rejects.toThrow(MESSAGE_CARTE_INDISPONIBLE);
    expect(sendTelegram).toHaveBeenCalledTimes(1);
    const msg = vi.mocked(sendTelegram).mock.calls[0]![0];
    expect(msg.body).toContain("chaine.carte_requetes_indisponible");
    expect(msg.body).toContain("j9");
    warn.mockRestore();
  });
});

describe("creerPortsChaine : l'interrupteur de conviction vaut exactement « true »", () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each([
    ["true", true],
    ["TRUE", false],
    ["1", false],
    ["false", false],
    [" true", false],
    ["", false],
  ])("CONTENU_GUIDE_CONVICTION_V1=%j → conviction=%s", async (valeur, attendu) => {
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", valeur);
    const ports = await creerPortsChaine("j1", "blog_article");
    expect(ports.consignes?.conviction).toBe(attendu);
  });
  it("variable absente → conviction éteinte", async () => {
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", undefined as unknown as string);
    delete process.env.CONTENU_GUIDE_CONVICTION_V1;
    const ports = await creerPortsChaine("j1", "blog_article");
    expect(ports.consignes?.conviction).toBe(false);
  });
});

describe("creerPortsChaine : câblage du contrôle d'existence des pages (lot 6)", () => {
  const carteOk = {
    carte: new Map([["r", "https://axion-ia.com/fr/a-propos"]]),
    proprietaire: () => null,
  };
  const appeler = async () => {
    vi.mocked(chargerCarteRequetes).mockResolvedValue(carteOk as never);
    vi.mocked(pagesProchesDuTitre).mockClear();
    const ports = await creerPortsChaine("j1", "blog_article");
    ports.pagesReelles?.("titre");
    return vi.mocked(pagesProchesDuTitre).mock.calls[0]!;
  };
  it("interrupteur éteint : `existe` indéfini, hôtes d'origine", async () => {
    vi.stubEnv("CONTENU_PAGES_REELLES_V1", "");
    const [, , , existe, hotes] = await appeler();
    expect(existe).toBeUndefined();
    expect(hotes).toEqual(HOTES_DEFAUT);
    vi.unstubAllEnvs();
  });
  it("interrupteur allumé : `existe` fourni (résultat mis en cache), hôtes tirés de l'URL du site", async () => {
    vi.stubEnv("CONTENU_PAGES_REELLES_V1", "true");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://exemple.test");
    const [, , , existe, hotes] = await appeler();
    expect(existe).toBeTypeOf("function");
    expect(hotes).toEqual(hotesDepuisUrl("https://exemple.test"));
    expect(existe!("/fr/a-propos")).toBe(true);
    expect(existe!("/fr/a-propos")).toBe(true);
    expect(existe!("/fr/chemin/inexistant")).toBe(false);
    vi.unstubAllEnvs();
  });
});

describe("lireCarteOuReporter : carte vide ou illisible = report, jamais « tout couvert »", () => {
  const ctx = { jobId: "j1", contentType: "blog" };
  it.each([
    ["vide", async () => ({ carte: new Map(), cannibalisations: [] }) as never],
    [
      "illisible",
      async () => {
        throw new Error("historique Google incomplet");
      },
    ],
  ])("carte %s : ChaineEteinteError et alerte JSON", async (_nom, charger) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(lireCarteOuReporter(charger, ctx)).rejects.toThrow(MESSAGE_CARTE_INDISPONIBLE);
    await expect(lireCarteOuReporter(charger, ctx)).rejects.toBeInstanceOf(ChaineEteinteError);
    const ligne = JSON.parse(String(warn.mock.calls[0]![0]));
    expect(ligne).toMatchObject({ evt: "chaine.carte_requetes_indisponible", jobId: "j1" });
    warn.mockRestore();
  });
  it("carte lisible : rendue telle quelle", async () => {
    const c = { carte: new Map([["a", "https://x/fr/a"]]), cannibalisations: [] } as never;
    expect(await lireCarteOuReporter(async () => c, ctx)).toBe(c);
  });
});

describe("creerPortsChaine : un dossier de preuves VIDE se relit (pas de seconde collecte payée)", () => {
  it("marque le dossier vide, le relit [], puis efface la marque quand des faits arrivent", async () => {
    let enveloppe: Record<string, unknown> = { version: 1 };
    Object.assign(prisma, {
      contenuBrief: {
        findFirst: vi.fn(async () => ({ id: "b1", brief: enveloppe })),
        update: vi.fn(async ({ data }: { data: { brief: Record<string, unknown> } }) => {
          enveloppe = data.brief;
        }),
      },
      contenuFait: {
        updateMany: vi.fn(async () => ({ count: 0 })),
        createMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
      },
      $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
    });
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    const ports = await creerPortsChaine("j-vide", "blog_article");
    expect(await ports.relireFaits!("c1")).toBeNull();
    await ports.memoriserFaits!("c1", []);
    expect(await ports.relireFaits!("c1")).toEqual([]);
    expect(enveloppe).toEqual({ version: 1, dossierVide: true });
    await ports.memoriserFaits!("c1", [
      {
        enonce: "e",
        valeur: null,
        extrait: "x",
        url: "https://a.fr",
        editeur: null,
        datePublication: "2026-01-01",
        confiance: "haute",
        texteReference: false,
      },
    ]);
    expect(enveloppe).toEqual({ version: 1 });
  });
});

describe("points de reprise : écriture tardive après le délai maximal", () => {
  const JETON = new Date("2026-12-31T08:00:00Z");
  const brief = {
    verdict: "brief_pret",
    brief: { motCle: "kw", intention: "information" },
    structure: { angleUnique: "a" },
    relectureHumaineObligatoire: false,
  } as never;

  async function ecrireTout(startedAt: Date | null, abandonnee: boolean) {
    const ecritures = vi.fn(async () => ({ id: "b1", count: 1 }));
    Object.assign(prisma, {
      contentGenJob: { findUnique: vi.fn(async () => ({ status: "queued", startedAt })) },
      contenuBrief: {
        findFirst: vi.fn(async () => ({ id: "b1", brief: { version: 1 } })),
        update: ecritures,
        create: ecritures,
        updateMany: ecritures,
      },
      contenuFait: {
        updateMany: ecritures,
        createMany: ecritures,
      },
      $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
    });
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    const ports = await creerPortsChaine("j", "blog_article");
    const controller = new AbortController();
    if (abandonnee) controller.abort();
    await contexteJob.run({ jobId: "j", controller, delaiMs: 1, jeton: JETON }, async () => {
      await ports.memoriserBrief!("j", brief);
      await ports.memoriserArticle!("j", {} as never, 0);
      await ports.memoriserVerdict!("j", {} as never);
      await ports.memoriserDepotSecours!("j", {} as never);
      await ports.memoriserFaits!("j", []);
      await ports.journaliser({ etat: "abandonne", coutUsd: 0, parRole: {} } as never);
    });
    return ecritures;
  }

  it("délai dépassé et relance : rien n'est écrit par-dessus", async () => {
    expect(await ecrireTout(null, true)).not.toHaveBeenCalled();
  });
  it("délai dépassé sans relance : le travail payé est enregistré", async () => {
    expect((await ecrireTout(JETON, true)).mock.calls.length).toBeGreaterThanOrEqual(6);
  });
  it("exécution en cours (jeton relu différent, signal non levé) : écrit comme avant", async () => {
    expect((await ecrireTout(null, false)).mock.calls.length).toBeGreaterThanOrEqual(6);
  });
});

describe("creerPortsChaine : l'appel de correction ciblée reste en mémoire du job", () => {
  it("mémoire ancienne sans le champ : faux ; après écriture : vrai, reprise gardée", async () => {
    let brief: Record<string, unknown> = { reprise: { version: 1 } };
    Object.assign(prisma, {
      contentGenerationJob: { findUnique: vi.fn(async () => null) },
      contenuBrief: {
        findFirst: vi.fn(async () => ({ id: "b1", brief })),
        update: vi.fn(async ({ data }: { data: { brief: Record<string, unknown> } }) => {
          brief = data.brief;
        }),
      },
    });
    const ports = await creerPortsChaine("j1", "blog_article");
    await expect(ports.relireCorrectionAppelee!("j1")).resolves.toBe(false);
    await ports.memoriserCorrectionAppelee!("j1");
    await expect(ports.relireCorrectionAppelee!("j1")).resolves.toBe(true);
    expect(brief["reprise"]).toEqual({ version: 1 });
  });
});
