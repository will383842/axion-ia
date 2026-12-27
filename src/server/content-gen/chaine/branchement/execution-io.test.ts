/**
 * Lot L4 : façade de la voie API. Aucune base, aucun réseau : dépendances injectées.
 * Conception § 6 : tests 2, 5, 17, 21, 22 (côté façade), 23 ; décisions Q3 (2 par jour).
 */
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
import type { SujetPlan365 } from "../../plan-365/types";
import type { ContenuARelire, IssueContenu } from "../orchestrateur";
import { ChaineEteinteError } from "../roles/interrupteur";
import { chargerCarteRequetes } from "../../strategie/carte-requetes-source";
import { lancerContenu } from "../orchestrateur";
import { MESSAGE_CARTE_INDISPONIBLE, NB_REPORTS_CARTE_MAX, creerPortsChaine } from "./ports-io";
import {
  CONTENUS_API_PAR_JOUR_MAX,
  issueTerminaleEcrite,
  produireParChaine,
  prochainMatinParis,
  reportsCarteDepuisMessage,
  sujetDepuisCharge,
  type DependancesFacade,
} from "./execution-io";
import { MARQUEUR_FACT_CHECK_CLAUDE } from "./adaptateurs";
import { PLAN_365 } from "../../plan-365/donnees";
import { chargeUtilePlan365 } from "../../plan-365/plan-365";

const sujet: SujetPlan365 = {
  n: 4,
  jourCible: "2026-12-04",
  id: "E04",
  question: "Peut-on enfin arrêter de saisir les notes de frais à la main ?",
  motCle: "automatiser les notes de frais",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};

const contenu: ContenuARelire = {
  contenuId: "job-1",
  titre: "Titre",
  metaDescription: "Description.",
  article: {
    directAnswer: "Oui, en grande partie.",
    bodyHtml: "<h2>Partie</h2><p>Texte.</p>",
    faq: [{ question: "Q ?", answer: "R." }],
    h1DansSortieBrute: false,
  },
  faits: [],
  note: 90,
  versionPorte: "porte-v1",
  reecrituresFaites: 0,
  coutUsd: 1.5,
  relectureObligatoire: false,
};

function montage(
  over: Partial<DependancesFacade> = {},
  issue: IssueContenu | Error = { issue: "a_relire", contenu },
) {
  const lancer = vi.fn(async (): Promise<IssueContenu> => {
    if (issue instanceof Error) throw issue;
    return issue;
  });
  const deps: DependancesFacade = {
    estStub: () => false,
    lireSortieJob: vi.fn(async () => null),
    prendrePlaceDuJour: vi.fn(async () => true),
    poserPlafondJob: vi.fn(async () => undefined),
    coutParRole: vi.fn(async () => ({ strateg: 0.3 })),
    lancer,
    maintenant: () => new Date("2026-12-05T10:00:00Z"),
    lireReportsCarte: vi.fn(async () => 0),
    ...over,
  };
  return { deps, lancer };
}
const e = { jobId: "job-1", contentType: "blog_article", sujet };

describe("produireParChaine", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("issue favorable : sortie du worker, marqueur du fact-check Claude JAMAIS posé (test 5)", async () => {
    const { deps } = montage();
    const r = await produireParChaine(e, deps);
    expect(r.issue).toBe("a_relire");
    if (r.issue !== "a_relire") return;
    expect(r.sortie.title).toBe(sujet.question);
    expect(r.sortie.chaine.issue).toBe("a_relire");
    expect(r.sortie.chaine.parRole).toEqual({ strateg: 0.3 });
    expect(MARQUEUR_FACT_CHECK_CLAUDE in r.sortie).toBe(false);
    expect(r.coutUsd).toBe(1.5);
  });

  it("le plafond de 3 $ du job entier est posé AVANT le premier appel", async () => {
    const { deps, lancer } = montage();
    const ordre: string[] = [];
    (deps.poserPlafondJob as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      ordre.push("plafond");
    });
    lancer.mockImplementation(async () => {
      ordre.push("lancer");
      return { issue: "a_relire", contenu };
    });
    await produireParChaine(e, deps);
    expect(ordre).toEqual(["plafond", "lancer"]);
  });

  it("test 17 : une issue terminale déjà écrite rend `deja_traite`, zéro appel, zéro dépense", async () => {
    for (const issue of ["a_relire", "abandonne"]) {
      const { deps, lancer } = montage({
        lireSortieJob: async () => ({ chaine: { issue } }),
      });
      const r = await produireParChaine(e, deps);
      expect(r).toEqual({ issue: "deja_traite", etat: issue });
      expect(lancer).not.toHaveBeenCalled();
      expect(deps.poserPlafondJob).not.toHaveBeenCalled();
    }
  });

  it("une issue non terminale (reporte) ne ferme pas le dossier : la chaîne reprend", async () => {
    const { deps, lancer } = montage({
      lireSortieJob: async () => ({ chaine: { issue: "reporte" } }),
    });
    await produireParChaine(e, deps);
    expect(lancer).toHaveBeenCalledTimes(1);
  });

  it("Q3 : sans place du jour (2 déjà prises), le job est reporté SANS appel ni plafond posé", async () => {
    expect(CONTENUS_API_PAR_JOUR_MAX).toBe(2);
    const { deps, lancer } = montage({ prendrePlaceDuJour: async () => false });
    const r = await produireParChaine(e, deps);
    expect(r).toMatchObject({ issue: "reporte", coutUsd: 0 });
    expect(lancer).not.toHaveBeenCalled();
    expect(deps.poserPlafondJob).not.toHaveBeenCalled();
  });

  it("la place est prise AVANT tout appel payant", async () => {
    const ordre: string[] = [];
    const { deps, lancer } = montage({
      prendrePlaceDuJour: async () => {
        ordre.push("place");
        return true;
      },
    });
    lancer.mockImplementation(async () => {
      ordre.push("lancer");
      return { issue: "a_relire", contenu };
    });
    await produireParChaine(e, deps);
    expect(ordre).toEqual(["place", "lancer"]);
  });

  it("test 12 : sous l'URL stub de build, rien ne part (ni lecture, ni appel)", async () => {
    const { deps, lancer } = montage({ estStub: () => true });
    const r = await produireParChaine(e, deps);
    expect(r.issue).toBe("reporte");
    expect(lancer).not.toHaveBeenCalled();
    expect(deps.lireSortieJob).not.toHaveBeenCalled();
  });

  it("test 21 : abandon -> issue `abandonne` avec son code ; la façade n'invente rien", async () => {
    const { deps } = montage(
      {},
      {
        issue: "abandonne",
        code: "dossier_insuffisant",
        raison: "r",
        etatAtteint: "faits",
        coutUsd: 0.4,
      },
    );
    expect(await produireParChaine(e, deps)).toEqual({
      issue: "abandonne",
      code: "dossier_insuffisant",
      raison: "r",
      coutUsd: 0.4,
    });
  });

  it("reporte / en_attente / a_trancher gardent leur sens", async () => {
    expect(
      await produireParChaine(e, montage({}, { issue: "reporte", coutUsd: 0.2 }).deps),
    ).toMatchObject({ issue: "reporte", coutUsd: 0.2 });
    expect(
      await produireParChaine(
        e,
        montage({}, { issue: "en_attente", raison: "B04", coutUsd: 1 }).deps,
      ),
    ).toMatchObject({ issue: "en_attente", detail: "B04" });
    expect(
      await produireParChaine(
        e,
        montage({}, { issue: "a_trancher", criteres: ["B05", "B06"], coutUsd: 1 }).deps,
      ),
    ).toMatchObject({ issue: "a_trancher", detail: "B05, B06" });
  });

  it("chaîne éteinte (ou plafond du blog Claude) en cours de route : reporté, jamais abandonné", async () => {
    const { deps } = montage({}, new ChaineEteinteError("x"));
    expect((await produireParChaine(e, deps)).issue).toBe("reporte");
  });

  it("carte vide : le VRAI parcours (ports réels + lancerContenu) reporte avec le message de la carte, pas « plafond du jour »", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    vi.stubEnv("CONTENT_CHAINE_ROLE_STRATEG", "true");
    const { deps } = montage({
      lancer: async (_s, jobId, contentType) => {
        const ports = await creerPortsChaine(jobId, contentType);
        return lancerContenu(
          { contenuId: jobId, strateg: { besoin: { question: sujet.question } } } as never,
          {
            ...ports,
            journaliser: async () => undefined,
            relireBrief: async () => null,
            relireDepotSecours: async () => null,
          },
        );
      },
    });
    const r = await produireParChaine(e, deps);
    expect(r).toMatchObject({ issue: "reporte", detail: MESSAGE_CARTE_INDISPONIBLE });
  });

  it("carte indisponible : le report est compté ; au 3e report consécutif le job passe à trancher (needs_review)", async () => {
    const carte = new ChaineEteinteError(MESSAGE_CARTE_INDISPONIBLE);
    const r1 = await produireParChaine(e, montage({}, carte).deps);
    expect(r1).toMatchObject({ issue: "reporte", reportsCarte: 1 });
    const r2 = await produireParChaine(
      e,
      montage({ lireReportsCarte: async () => NB_REPORTS_CARTE_MAX - 2 }, carte).deps,
    );
    expect(r2).toMatchObject({ issue: "reporte", reportsCarte: NB_REPORTS_CARTE_MAX - 1 });
    const r3 = await produireParChaine(
      e,
      montage({ lireReportsCarte: async () => NB_REPORTS_CARTE_MAX - 1 }, carte).deps,
    );
    expect(r3).toMatchObject({ issue: "a_trancher" });
    expect(NB_REPORTS_CARTE_MAX).toBe(3);
  });

  it("une autre cause de report n'est jamais comptée", async () => {
    const lireReportsCarte = vi.fn(async () => 99);
    const r = await produireParChaine(
      e,
      montage({ lireReportsCarte }, new ChaineEteinteError("x")).deps,
    );
    expect(r.issue).toBe("reporte");
    expect(lireReportsCarte).not.toHaveBeenCalled();
  });

  it("le rang du report se relit dans le message du job", () => {
    expect(
      reportsCarteDepuisMessage(`chaine_reportee: ${MESSAGE_CARTE_INDISPONIBLE} [report 2/3]`),
    ).toBe(2);
    expect(reportsCarteDepuisMessage("chaine_reportee: limite de contenus par jour")).toBe(0);
    expect(reportsCarteDepuisMessage(null)).toBe(0);
  });

  it("une panne d'écriture (ou toute autre erreur) remonte : BullMQ retente", async () => {
    const { deps } = montage({}, new Error("base indisponible"));
    await expect(produireParChaine(e, deps)).rejects.toThrow("base indisponible");
  });
});

describe("sujetDepuisCharge / issueTerminaleEcrite", () => {
  const plan = [sujet];
  // Charge RÉELLE d'un job du plan (`chargeUtilePlan365`) : pas de question ni d'intention.
  const charge = {
    title: sujet.question,
    primaryKeyword: sujet.question,
    plan365: {
      id: "E04",
      n: 4,
      jourCible: "2026-12-04",
      motCle: sujet.motCle,
      cta: "diagnostic",
      modele: "guide",
    },
  };
  it("retrouve le sujet complet dans le plan par son identifiant", () => {
    expect(sujetDepuisCharge(charge, plan)).toBe(sujet);
  });
  it("la charge réelle d'un job du vrai plan est reconnue", () => {
    const s = PLAN_365[3]!;
    const c = chargeUtilePlan365(s).inputPayload;
    expect(sujetDepuisCharge(c)?.id).toBe(s.id);
    expect(sujetDepuisCharge(c)?.question).toBe(s.question);
  });
  it("refuse une charge sans plan, un identifiant inconnu ou un mot-clé contredit", () => {
    expect(sujetDepuisCharge({}, plan)).toBeNull();
    expect(sujetDepuisCharge(null, plan)).toBeNull();
    expect(sujetDepuisCharge({ plan365: { id: "ZZ99" } }, plan)).toBeNull();
    expect(sujetDepuisCharge({ plan365: { id: " " } }, plan)).toBeNull();
    expect(sujetDepuisCharge({ plan365: { id: "E04", motCle: "autre chose" } }, plan)).toBeNull();
  });
  it("accepte l'ancienne forme (motCle = question, d'avant #3948)", () => {
    expect(sujetDepuisCharge({ plan365: { id: "E04", motCle: sujet.question } }, plan)).toBe(sujet);
  });
  it("accepte la nouvelle forme (motCle du plan)", () => {
    expect(sujetDepuisCharge({ plan365: { id: "E04", motCle: sujet.motCle } }, plan)).toBe(sujet);
  });
  it("compare après trim : un motCle avec espaces (nouvelle ou ancienne forme) est accepté", () => {
    const f = (motCle: string) => ({ plan365: { id: "E04", motCle } });
    expect(sujetDepuisCharge(f(`  ${sujet.motCle}  `), [sujet])).toBe(sujet);
    expect(sujetDepuisCharge(f(`\t${sujet.question}\n`), [sujet])).toBe(sujet);
  });
  it("refuse un motCle sans rapport avec le plan", () => {
    expect(sujetDepuisCharge({ plan365: { id: "E04", motCle: "sans rapport" } }, plan)).toBeNull();
  });
  it("seules a_relire et abandonne ferment le dossier", () => {
    expect(issueTerminaleEcrite({ chaine: { issue: "a_relire" } })).toBe("a_relire");
    expect(issueTerminaleEcrite({ chaine: { issue: "abandonne" } })).toBe("abandonne");
    expect(issueTerminaleEcrite({ chaine: { issue: "reporte" } })).toBeNull();
    expect(issueTerminaleEcrite(null)).toBeNull();
    expect(issueTerminaleEcrite({})).toBeNull();
  });
});

describe("prochainMatinParis", () => {
  it("l'étalement décale le réveil de chaque reporté", () => {
    const base = prochainMatinParis(new Date("2026-12-05T10:00:00Z")).getTime();
    expect(prochainMatinParis(new Date("2026-12-05T10:00:00Z"), 45).getTime() - base).toBe(
      45 * 60_000,
    );
  });
  it("lendemain 7 h heure de Paris (hiver : 06 h UTC)", () => {
    expect(prochainMatinParis(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe(
      "2026-12-06T06:00:00.000Z",
    );
    expect(prochainMatinParis(new Date("2026-12-05T23:30:00Z")).toISOString()).toBe(
      "2026-12-07T06:00:00.000Z",
    );
  });
  it("été : 05 h UTC", () => {
    expect(prochainMatinParis(new Date("2026-07-10T10:00:00Z")).toISOString()).toBe(
      "2026-07-11T05:00:00.000Z",
    );
  });
});
