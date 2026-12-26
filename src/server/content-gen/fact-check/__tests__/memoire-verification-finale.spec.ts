/**
 * Un lot de vérification finale déjà payé n'est pas repayé après une relance du job ; tout ce qui
 * change le verdict le fait repayer. Vraie décision, vrai vérificateur ; réseau et registre simulés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));

import type { ReponseMessages } from "../../clients/claude-search";
import { MODELES } from "../../providers/blog-claude";
import { decisionFactCheckClaude } from "../fact-check-claude";
import {
  CLE_VERIFICATION_PAYEE,
  lireMemoireVerification,
  type MemoireVerification,
} from "../memoire-verification-finale";
import {
  empreinteVerificationFinale,
  OUTIL_LECTURE,
  OUTIL_RECHERCHE,
  verifierTexteFinal,
  type DossierPreuves,
} from "../verificateur-deux-phases";

const URL_A = "https://www.insee.fr/fr/statistiques/1";
const dossier: DossierPreuves = {
  preuves: [
    {
      affirmation: "Le taux est de 12 %.",
      chiffre: "12 %",
      url: URL_A,
      titreSource: "INSEE",
      extrait: "Le taux observé est de 12 % en 2025.",
      consulteLe: "2026-12-01T00:00:00.000Z",
      expireLe: "2099-01-01T00:00:00.000Z",
    },
  ],
  refusees: 0,
  recherches: 1,
  coutUsd: 0.1,
  sources: [{ url: URL_A, title: "INSEE" }],
};
const TEXTE = "Le taux est de 12 % en 2025.";
const LONG = Array.from({ length: 30 }, (_, i) => `Le secteur ${i + 1} gagne ${i + 11} %.`).join(
  " ",
);

const reponse = (texte: string, stop = "end_turn"): ReponseMessages =>
  ({
    content: [{ type: "text", text: texte }],
    stop_reason: stop,
    usage: { input_tokens: 1000, output_tokens: 500 },
  }) as ReponseMessages;
const CONFIRMEE = '[{"id": 1, "statut": "confirmee", "preuve": 1, "url": null, "note": "ok"}]';
const REFUSEE = '[{"id": 1, "statut": "a_retirer", "preuve": null, "url": null, "note": "faux"}]';

/** Un job : sa colonne JSON survit aux relances, comme en base. */
function creerJob() {
  let colonne = "{}";
  const appeler = vi.fn(async () => reponse(CONFIRMEE));
  const passer = (
    o: { texte?: string; dossier?: DossierPreuves; memoire?: boolean; enPanne?: boolean } = {},
  ) =>
    decisionFactCheckClaude(
      { jobId: "j", contentType: "blog_article", texte: o.texte ?? TEXTE },
      vi.fn(),
      {
        env: { CONTENT_EQUIPE_EDITORIALE: "true" },
        dossier: o.dossier ?? dossier,
        verifierFinal: (a) =>
          verifierTexteFinal(a, {
            appeler,
            reserver: async () =>
              ({
                model: "m",
                reservation: { id: "L", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
                coutReserveUsd: 2,
              }) as never,
            solder: async () => undefined,
          }),
        ...(o.memoire === false
          ? {}
          : {
              memoire: {
                lire: () => lireMemoireVerification(JSON.parse(colonne)),
                enregistrer: async (m: MemoireVerification) => {
                  if (o.enPanne) throw new Error("base en panne");
                  colonne = JSON.stringify({ [CLE_VERIFICATION_PAYEE]: m });
                },
              },
            }),
      },
    );
  return {
    appeler,
    passer,
    lire: () => JSON.parse(colonne) as Record<string, MemoireVerification>,
    ecrire: (v: unknown) => (colonne = JSON.stringify(v)),
  };
}

beforeEach(() => {
  vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", "true");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("relance du job, rien n'a changé", () => {
  it("quatre passages, un seul appel payé, même décision et même coût", async () => {
    const job = creerJob();
    const d1 = await job.passer();
    expect(d1.barriere).toBeNull();
    for (let i = 0; i < 3; i++) expect(await job.passer()).toEqual(d1);
    expect(job.appeler).toHaveBeenCalledTimes(1);
  });

  it("verdict négatif : reste négatif, la barrière de relecture humaine est reposée", async () => {
    const job = creerJob();
    job.appeler.mockResolvedValue(reponse(REFUSEE));
    const d1 = await job.passer();
    const d2 = await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(1);
    expect(d2.barriere?.code).toBe("fact-check-claude");
    expect(d2.affirmationsCouvertes).toBeUndefined();
    expect(d2).toEqual(d1);
  });

  it("deux lots, le second échoue : à la relance, seul le second est payé", async () => {
    const job = creerJob();
    job.appeler.mockResolvedValueOnce(reponse(REFUSEE)).mockRejectedValueOnce(new Error("coupée"));
    const d1 = await job.passer({ texte: LONG });
    expect(d1.barriere?.detail).toMatchObject({ erreur: true, deja_verifiees: 25 });
    await job.passer({ texte: LONG });
    expect(job.appeler).toHaveBeenCalledTimes(3);
    await job.passer({ texte: LONG });
    expect(job.appeler).toHaveBeenCalledTimes(3);
  });

  it("sans mémoire (réglage éteint) : chaque passage est payé, comme avant", async () => {
    const job = creerJob();
    await job.passer({ memoire: false });
    await job.passer({ memoire: false });
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });

  it("écriture en panne : le verdict est rendu quand même", async () => {
    const job = creerJob();
    expect((await job.passer({ enPanne: true })).barriere).toBeNull();
  });
});

describe("jamais réutilisé si quelque chose a changé", () => {
  const p = dossier.preuves[0]!;
  it.each([
    ["texte, même hors des phrases vérifiées", { texte: `Une phrase de plus. ${TEXTE}` }],
    ["chiffre de la preuve", { dossier: { ...dossier, preuves: [{ ...p, chiffre: null }] } }],
    [
      "extrait",
      { dossier: { ...dossier, preuves: [{ ...p, extrait: "Le taux de 12 % baisse." }] } },
    ],
    [
      "preuve expirée depuis",
      { dossier: { ...dossier, preuves: [{ ...p, expireLe: "2026-01-01T00:00:00.000Z" }] } },
    ],
    ["recherches restantes", { dossier: { ...dossier, recherches: 3 } }],
  ])("%s", async (_nom, change) => {
    const job = creerJob();
    await job.passer();
    await job.passer(change);
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });

  it("empreinte : rang du lot, nombre de lots et type de contenu comptent", () => {
    const args = { jobId: "j", contentType: "blog_article", phrases: [TEXTE], dossier };
    const lot = { texte: TEXTE, rang: 0, total: 1 };
    const e = empreinteVerificationFinale(args, lot);
    expect(empreinteVerificationFinale(args, lot)).toBe(e);
    // Le job n'entre pas : il ne change pas le verdict, et la mémoire est dans le job.
    expect(empreinteVerificationFinale({ ...args, jobId: "k" }, lot)).toBe(e);
    const autres = [
      empreinteVerificationFinale(args, { ...lot, rang: 1 }),
      empreinteVerificationFinale(args, { ...lot, total: 2 }),
      empreinteVerificationFinale({ ...args, contentType: "guide_pilier" }, lot),
    ];
    expect(new Set([e, ...autres]).size).toBe(4);
  });

  it("modèle changé : la vérification est repayée", async () => {
    const job = creerJob();
    await job.passer();
    const modeles = MODELES as { court: string };
    const avant = modeles.court;
    try {
      modeles.court = "autre-modele";
      await job.passer();
    } finally {
      modeles.court = avant;
    }
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });

  it("empreinte : outils et version des règles de lecture en font partie", () => {
    // Constantes du module : on lit ce qui est haché, faute de pouvoir les changer ici.
    const json = vi.spyOn(JSON, "stringify");
    empreinteVerificationFinale(
      { jobId: "j", contentType: "blog_article", phrases: [TEXTE], dossier },
      { texte: TEXTE, rang: 7, total: 9 },
    );
    const hache = json.mock.calls.map((c) => c[0]).find(Array.isArray) as unknown[];
    json.mockRestore();
    expect(hache.slice(0, 4)).toEqual([expect.any(Number), TEXTE, 7, 9]);
    expect(hache).toContainEqual(expect.arrayContaining([OUTIL_RECHERCHE, OUTIL_LECTURE]));
  });
});

describe("durée de vie d'un lot : 90 jours, comme les preuves du dossier", () => {
  const JOUR = 86_400_000;
  const DEBUT = Date.parse("2026-12-25T10:00:00.000Z");
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(DEBUT);
  });
  afterEach(() => vi.useRealTimers());

  it("repris juste avant 90 jours, repayé à 90 jours ; une reprise ne prolonge pas le lot", async () => {
    const job = creerJob();
    await job.passer();
    expect(job.lire()[CLE_VERIFICATION_PAYEE]!.lots[0]!.verifieLe).toBe("2026-12-25T10:00:00.000Z");
    vi.setSystemTime(DEBUT + 45 * JOUR);
    await job.passer();
    vi.setSystemTime(DEBUT + 90 * JOUR - 1);
    await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(1);
    vi.setSystemTime(DEBUT + 90 * JOUR);
    await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(2);
    // Le lot repayé repart avec sa nouvelle date.
    await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });

  it("second lot payé plus tard : le premier garde sa date d'origine et expire seul", async () => {
    const job = creerJob();
    job.appeler.mockResolvedValueOnce(reponse(REFUSEE)).mockRejectedValueOnce(new Error("coupée"));
    await job.passer({ texte: LONG });
    vi.setSystemTime(DEBUT + 60 * JOUR);
    await job.passer({ texte: LONG });
    expect(job.appeler).toHaveBeenCalledTimes(3);
    vi.setSystemTime(DEBUT + 100 * JOUR);
    await job.passer({ texte: LONG });
    expect(job.appeler).toHaveBeenCalledTimes(4);
    // Le second, encore valable, est resté rangé.
    await job.passer({ texte: LONG });
    expect(job.appeler).toHaveBeenCalledTimes(4);
  });

  it.each([
    ["à 5 minutes dans le futur : tolérée", 5 * 60_000, 1],
    ["au-delà de 5 minutes dans le futur : refusée, repayé", 5 * 60_000 + 1, 2],
  ])("date %s", async (_nom, avance, appels) => {
    const job = creerJob();
    await job.passer();
    const m = JSON.parse(JSON.stringify(job.lire()));
    m[CLE_VERIFICATION_PAYEE].lots[0].verifieLe = new Date(DEBUT + avance).toISOString();
    job.ecrire(m);
    await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(appels);
  });

  it.each([
    ["absente", undefined],
    ["illisible", "hier"],
    ["pas un texte", 5],
  ])("date %s : lot périmé, repayé", async (_nom, date) => {
    const job = creerJob();
    await job.passer();
    const m = JSON.parse(JSON.stringify(job.lire()));
    m[CLE_VERIFICATION_PAYEE].lots[0].verifieLe = date;
    job.ecrire(m);
    await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });
});

describe("échec, réponse incomplète ou mémoire abîmée : jamais un verdict bon", () => {
  it.each(["max_tokens", "pause_turn"])("réponse coupée (%s) : rien n'est rangé", async (stop) => {
    const job = creerJob();
    job.appeler.mockResolvedValue(reponse(CONFIRMEE, stop));
    expect((await job.passer()).barriere).not.toBeNull();
    expect(job.lire()).toEqual({});
  });

  it("appel en panne : rien n'est rangé, la relance vérifie pour de vrai", async () => {
    const job = creerJob();
    job.appeler.mockRejectedValueOnce(new Error("coupée"));
    expect((await job.passer()).barriere).not.toBeNull();
    expect(job.lire()).toEqual({});
    expect((await job.passer()).barriere).toBeNull();
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });

  it("réponse illisible (aucun verdict) : reprise comme refus, jamais comme accord", async () => {
    const job = creerJob();
    job.appeler.mockResolvedValue(reponse("désolé"));
    await job.passer();
    expect((await job.passer()).barriere?.detail).toMatchObject({ a_retirer: 1 });
    expect(job.appeler).toHaveBeenCalledTimes(1);
  });

  it("phrase à retirer cachée dans la mémoire : recalculée, barrière gardée", async () => {
    const job = creerJob();
    job.appeler.mockResolvedValue(reponse(REFUSEE));
    await job.passer();
    const m = JSON.parse(JSON.stringify(job.lire()));
    m[CLE_VERIFICATION_PAYEE].lots[0].resultat.aRetirer = [];
    job.ecrire(m);
    expect((await job.passer()).barriere).not.toBeNull();
    expect(job.appeler).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "confirmée sans source",
      (r: Record<string, unknown>) =>
        (r["phrases"] = [{ phrase: TEXTE, statut: "confirmee", url: null, via: null, note: "" }]),
    ],
    [
      "autre phrase",
      (r: Record<string, unknown>) =>
        (r["phrases"] = [
          { phrase: "autre", statut: "confirmee", url: URL_A, via: "dossier", note: "" },
        ]),
    ],
    ["aucune phrase", (r: Record<string, unknown>) => (r["phrases"] = [])],
    ["coût illisible", (r: Record<string, unknown>) => (r["coutUsd"] = "x")],
  ])("mémoire abîmée (%s) : ignorée, vérification refaite", async (_nom, abimer) => {
    const job = creerJob();
    await job.passer();
    const m = JSON.parse(JSON.stringify(job.lire()));
    abimer(m[CLE_VERIFICATION_PAYEE].lots[0].resultat);
    job.ecrire(m);
    await job.passer();
    expect(job.appeler).toHaveBeenCalledTimes(2);
  });
});
