// @vitest-environment node
/**
 * C44 lot 3 : l'essai de la chaîne souple, en mode --sec (aucun appel réel, aucune base).
 */
import { describe, expect, it, vi } from "vitest";
import {
  PLAFOND_ESSAI_USD,
  afficherBilan,
  choisirTitres,
  codeSortie,
  analyserIssue,
  creerLanceurAvecDependances,
  creerLanceurSec,
  forcerUrlsStub,
  preparerInterrupteursEssai,
  DRAPEAU_FOND_PUBLIE,
  executerEssai,
  lireIdentifiantsCatalogue,
  lireOptions,
  resumeMarkdown,
  type Lanceur,
} from "../../../scripts/contenu/essai-chaine-souple";
import { readFileSync } from "node:fs";
import { ChaineEteinteError } from "@/server/content-gen/chaine/roles/interrupteur";
import { MODELES_ROLES } from "@/server/content-gen/chaine/roles/commun";
import type { Besoin, IssueContenu } from "@/server/content-gen/chaine/orchestrateur";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";

const catalogue = lireIdentifiantsCatalogue(
  readFileSync("docs/contenu/titres-2027-priorite.csv", "utf8"),
);

describe("choix des titres", () => {
  it("le catalogue compte 200 titres, tous présents dans le plan", () => {
    expect(catalogue).toHaveLength(200);
    for (const id of catalogue) expect(PLAN_COMPLET.some((s) => s.id === id)).toBe(true);
  });
  it("graine fixe : même tirage, 5 titres distincts", () => {
    const a = choisirTitres(catalogue, { graine: 44 });
    expect(a).toEqual(choisirTitres(catalogue, { graine: 44 }));
    expect(new Set(a).size).toBe(5);
    expect(a).not.toEqual(choisirTitres(catalogue, { graine: 45 }));
  });
  it("--ids prime ; un identifiant hors catalogue est refusé", () => {
    expect(choisirTitres(catalogue, { ids: [catalogue[0]!, catalogue[3]!] })).toEqual([
      catalogue[0],
      catalogue[3],
    ]);
    expect(() => choisirTitres(catalogue, { ids: ["ZZZ"] })).toThrow(/absents/);
  });
});

describe("mode sec par défaut", () => {
  it("sans option : sec ; --vrai : vrai ; les deux : refus", () => {
    expect(lireOptions([]).mode).toBe("sec");
    expect(lireOptions(["--vrai"]).mode).toBe("vrai");
    expect(() => lireOptions(["--sec", "--vrai"])).toThrow();
  });
  it("le lanceur sec n'appelle ni le réseau ni la base", async () => {
    const fetchEspion = vi.fn();
    vi.stubGlobal("fetch", fetchEspion);
    const ids = choisirTitres(catalogue, { graine: 44 });
    const bilan = await executerEssai({ mode: "sec", ids, lancer: creerLanceurSec() });
    expect(fetchEspion).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    expect(bilan.lignes).toHaveLength(5);
    expect(bilan.totalUsd).toBeLessThanOrEqual(PLAFOND_ESSAI_USD);
    expect(codeSortie(bilan)).toBe(0);
  });
});

describe("plafond et arrêt", () => {
  it("le plafond est 3 $ en dur et ne se relève pas", async () => {
    expect(PLAFOND_ESSAI_USD).toBe(3);
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 1),
      lancer: creerLanceurSec(0.1),
      plafondUsd: 99,
    });
    expect(b.plafondUsd).toBe(3);
  });
  it("à 3 $ atteint, il s'arrête et liste ce qui reste", async () => {
    const lancer = vi.fn(creerLanceurSec(1.5));
    const ids = catalogue.slice(0, 5);
    const b = await executerEssai({ mode: "sec", ids, lancer });
    expect(lancer).toHaveBeenCalledTimes(2);
    expect(b.arretPlafond).toBe(true);
    expect(b.totalUsd).toBeCloseTo(3);
    expect(b.restants.map((r) => r.id)).toEqual(ids.slice(2));
    const texte = afficherBilan(b);
    expect(texte).toContain("ARRÊT : plafond atteint");
    expect(texte).toContain(ids[4]!);
  });
  it("le budget restant est transmis au lanceur", async () => {
    const vus: number[] = [];
    const lancer: Lanceur = async (besoin, sujet, reste) => {
      vus.push(reste);
      return creerLanceurSec(1)(besoin, sujet, reste);
    };
    await executerEssai({ mode: "sec", ids: catalogue.slice(0, 3), lancer });
    expect(vus).toEqual([3, 2, 1]);
  });
});

describe("verdicts et résumé", () => {
  it("un défaut de FOND retient ; la forme seule est publiable ; la forme bloquante fait échouer", async () => {
    const lancer: Lanceur = async (besoin, sujet) => {
      const base = (await creerLanceurSec(0.5)(besoin, sujet, 3)).issue;
      if (sujet.id === catalogue[0]) {
        return {
          issue: {
            issue: "abandonne",
            code: "chiffre_hors_dossier",
            raison: "chiffre sans source",
            etatAtteint: "redige",
            coutUsd: 0.5,
          },
          jetonsEntree: 10,
          jetonsSortie: 5,
        } as never;
      }
      if (sujet.id === catalogue[1]) {
        return {
          issue: {
            issue: "abandonne",
            code: "meta_longueur",
            raison: "trop longue",
            etatAtteint: "porte",
            coutUsd: 0.5,
          },
          jetonsEntree: 10,
          jetonsSortie: 5,
        } as never;
      }
      return { issue: base, jetonsEntree: 10, jetonsSortie: 5 };
    };
    const b = await executerEssai({ mode: "sec", ids: catalogue.slice(0, 3), lancer });
    expect(b.lignes.map((l) => l.verdict)).toEqual([
      "retenu pour le FOND",
      "bloqué pour la FORME",
      "publiable",
    ]);
    expect(codeSortie(b)).toBe(1);
  });
  it("le résumé markdown a ses colonnes, sans adresse de console ni nom de client", async () => {
    const b = await executerEssai({
      mode: "sec",
      ids: choisirTitres(catalogue, { graine: 44 }),
      lancer: creerLanceurSec(),
    });
    const md = resumeMarkdown(b, "2026-12-22");
    expect(md).toContain("# C44 : résultat de l'essai de la chaîne souple");
    expect(md).toContain("## Publiés avec avertissements");
    expect(md).toContain("| Identifiant | Titre | Coût | Avertissements de FORME | Verdict |");
    expect(md).toContain("publiable");
    expect(md).toContain("Total :");
    expect(md).not.toMatch(/https?:\/\//);
    expect(md).not.toMatch(/console/i);
    for (const l of b.lignes) expect(md).toContain(`| ${l.id} |`);
  });
});

const besoinBidon = {} as Besoin;
const requeteBidon = (role: "redacteur" | "editeur" = "editeur") =>
  ({
    role,
    modele: MODELES_ROLES[role],
    system: "s",
    user: "u",
    maxTokens: 12000,
  }) as never;
const issueAbandon = (code: string, raison: string): IssueContenu =>
  ({ issue: "abandonne", code, raison, etatAtteint: "redige", coutUsd: 0.1 }) as never;

describe("garde avant appel (mode vrai, appeler injecté)", () => {
  it("refuse AVANT l'appel si dépense + coût max dépasse le budget restant", async () => {
    const appelReel = vi.fn(async () => ({ texte: "x", coutUsd: 0.1 }));
    const lanceur = creerLanceurAvecDependances({
      creerAppel: () => appelReel as never,
      portsLecture: {} as never,
      lancerContenu: async (_b, ports) => {
        try {
          await ports.appel(requeteBidon());
        } catch (e) {
          return issueAbandon((e as { code?: string }).code ?? "autre", (e as Error).message);
        }
        return issueAbandon("autre", "appel passé");
      },
    });
    const m = await lanceur(besoinBidon, {} as never, 0.05);
    expect(appelReel).not.toHaveBeenCalled();
    expect(m.arretEssai).toBe(true);
    const l = analyserIssue("X", "t", m);
    expect(l.verdict).toBe("arrêté par le plafond de l'essai");
  });
  it("la réservation factice refuse aussi (reprises pause_turn)", async () => {
    let reserver: ((...a: never[]) => Promise<unknown>) | undefined;
    const lanceur = creerLanceurAvecDependances({
      creerAppel: (f) => {
        reserver = f.reserver as never;
        return (async () => ({ texte: "x", coutUsd: 0 })) as never;
      },
      portsLecture: {} as never,
      lancerContenu: async () => issueAbandon("autre", "rien"),
    });
    const m = await lanceur(besoinBidon, {} as never, 0.01);
    expect(m.arretEssai).toBe(false);
    await expect(
      reserver!(
        {
          model: MODELES_ROLES.editeur,
          systemPrompt: "s",
          userPrompt: "u",
          maxTokens: 12000,
        } as never,
        null as never,
        new Date() as never,
        0 as never,
        "t" as never,
      ),
    ).rejects.toThrow(/Plafond de l'essai/);
  });
  it("un appel dans le budget passe et la dépense soldée est comptée", async () => {
    const lanceur = creerLanceurAvecDependances({
      creerAppel: (f) =>
        (async () => {
          await f.solder("e", 0.2, { input: 10, output: 5 });
          return { texte: "x", coutUsd: 0.2 };
        }) as never,
      portsLecture: {} as never,
      lancerContenu: async (_b, ports) => {
        await ports.appel(requeteBidon());
        return issueAbandon("autre", "fin");
      },
    });
    const m = await lanceur(besoinBidon, {} as never, 3);
    expect(m.jetonsEntree).toBe(10);
    expect(m.jetonsSortie).toBe(5);
    expect(m.arretEssai).toBe(false);
  });
  it("chaîne éteinte : erreur claire ; interrupteurs posés par la préparation", async () => {
    const lanceur = creerLanceurAvecDependances({
      creerAppel: () => (async () => ({ texte: "", coutUsd: 0 })) as never,
      portsLecture: {} as never,
      lancerContenu: async () => {
        throw new ChaineEteinteError();
      },
    });
    await expect(lanceur(besoinBidon, {} as never, 3)).rejects.toThrow(/éteinte malgré/);
    const env: Record<string, string | undefined> = {};
    const poses = preparerInterrupteursEssai(env);
    expect(poses).toContain("CONTENT_CHAINE_EDITORIALE");
    expect(poses).toContain("CONTENT_CHAINE_ROLE_REDACTEUR");
    expect(env["CONTENT_CHAINE_ROLE_EDITEUR"]).toBe("true");
    expect(preparerInterrupteursEssai(env)).toEqual([]);
  });
  it("force les URL stub même si une vraie URL est présente", () => {
    const env: Record<string, string | undefined> = { DATABASE_URL: "postgresql://reel/prod" };
    forcerUrlsStub(env);
    expect(env["DATABASE_URL"]).toContain("stub.invalid");
    expect(env["REDIS_URL"]).toContain("stub.invalid");
  });
});

describe("verdict aligné sur la production", () => {
  const contenu = (relectureObligatoire: boolean, corrections: unknown[]) => ({
    issue: "a_relire" as const,
    contenu: {
      coutUsd: 0.5,
      reecrituresFaites: 1,
      relectureObligatoire,
      correctionsARelire: corrections,
    } as never,
  });
  it("publiable + FOND : drapeau, code de sortie 1", async () => {
    const corr = [{ probleme: "chiffre_hors_dossier", demandeePar: "editeur" }];
    const l = analyserIssue("X", "t", {
      issue: contenu(false, corr),
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
    expect(l.verdict).toBe("publiable");
    expect(l.fondPublieSansRelecture).toBe(true);
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 1),
      lancer: async () => ({ issue: contenu(false, corr), jetonsEntree: 1, jetonsSortie: 1 }),
    });
    expect(afficherBilan(b)).toContain(DRAPEAU_FOND_PUBLIE);
    expect(resumeMarkdown(b, "2026-12-22")).toContain(DRAPEAU_FOND_PUBLIE);
    expect(codeSortie(b)).toBe(1);
  });
  it("relectureObligatoire : retenu pour le FOND", () => {
    const l = analyserIssue("X", "t", {
      issue: contenu(true, []),
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
    expect(l.verdict).toBe("retenu pour le FOND");
    expect(l.fondPublieSansRelecture).toBe(false);
  });
  it("incident technique distinct de la FORME ; non jugé en vrai : sortie 1", async () => {
    const l = analyserIssue("X", "t", {
      issue: issueAbandon("autre", "Erreur inattendue : réseau"),
      jetonsEntree: 0,
      jetonsSortie: 0,
      reecritures: 2,
    });
    expect(l.verdict).toBe("incident technique");
    expect(l.reecritures).toBe(2);
    const b = await executerEssai({
      mode: "vrai",
      ids: catalogue.slice(0, 1),
      lancer: async () => ({
        issue: { issue: "reporte", coutUsd: 0 },
        jetonsEntree: 0,
        jetonsSortie: 0,
      }),
    });
    expect(b.lignes[0]!.verdict).toBe("non jugé");
    expect(codeSortie(b)).toBe(1);
  });
  it("le résumé annonce ce que l'essai ne reproduit pas et le vrai plafond", async () => {
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 1),
      lancer: creerLanceurSec(),
    });
    const md = resumeMarkdown(b, "2026-12-22");
    expect(md).toContain("Ce que l'essai ne reproduit pas");
    expect(md).toContain("CostLedger");
    expect(md).toContain("dépassement borné par le contrôle avant appel");
    expect(md.indexOf("ne reproduit pas")).toBeLessThan(md.indexOf("## Publiés"));
  });
});

describe("options invalides", () => {
  it("--graine et --nombre non numériques : erreur claire", () => {
    expect(() => lireOptions(["--graine=abc"])).toThrow(/--graine doit être un entier/);
    expect(() => lireOptions(["--nombre=abc"])).toThrow(/--nombre doit être un entier/);
    expect(lireOptions(["--graine=7"]).graine).toBe(7);
  });
});

describe("détail du coût et de la collecte", () => {
  const mesure = {
    requetes: 2,
    miseEnForme: true,
    recherches: 5,
    lectures: 4,
    jetonsEntree: 100,
    jetonsCacheLus: 9000,
    jetonsCacheEcrits: 3000,
    jetonsSortie: 50,
  };
  const DIAGNOSTIC =
    "collecte : 3 fait(s) proposé(s), 0 retenu(s)\n- date_absente : « x » [a.example/p]";
  const lanceur = (echec = false) =>
    creerLanceurAvecDependances({
      creerAppel: (f) =>
        (async () => {
          await f.solder("e", 0.2, { input: 12100, output: 50 });
          if (echec) throw new Error("réseau");
          return { texte: "x", coutUsd: 0.2, mesure };
        }) as never,
      portsLecture: {} as never,
      lancerContenu: async (_b, ports) => {
        await ports.appel(requeteBidon()).catch(() => undefined);
        await ports.appel(requeteBidon("redacteur")).catch(() => undefined);
        await ports.enregistrerRefus({ role: "collecteur", preuve: DIAGNOSTIC } as never);
        return issueAbandon("dossier_insuffisant", "Pas assez de faits");
      },
    });

  it("journal et rapport : coût par rôle et par appel, recherches, lectures, diagnostic", async () => {
    const b = await executerEssai({
      mode: "vrai",
      ids: catalogue.slice(0, 1),
      lancer: lanceur(),
    });
    for (const sortie of [afficherBilan(b), resumeMarkdown(b, "2026-12-25")]) {
      expect(sortie).toContain(
        "coût par rôle : editeur 0.20 $ (1 appel(s)), redacteur 0.20 $ (1 appel(s))",
      );
      expect(sortie).toContain("5 recherche(s), 4 lecture(s), 2 requête(s) dont la mise en forme");
      expect(sortie).toContain("3000 écrits en cache + 9000 relus du cache");
      expect(sortie).toContain("collecte : 3 fait(s) proposé(s), 0 retenu(s)");
      expect(sortie).toContain("- date_absente : « x » [a.example/p]");
    }
  });

  it("un appel en échec mais payé reste compté", async () => {
    const m = await lanceur(true)(besoinBidon, {} as never, 3);
    expect(m.appels).toHaveLength(2);
    expect(m.appels![0]).toMatchObject({ role: "editeur", coutUsd: 0.2, jetonsEntree: 12100 });
    expect(m.appels![0]!.mesure).toBeUndefined();
  });

  it("mode sec : aucun détail inventé", async () => {
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 1),
      lancer: creerLanceurSec(),
    });
    expect(resumeMarkdown(b, "2026-12-25")).not.toContain("Détail par titre");
  });
});
