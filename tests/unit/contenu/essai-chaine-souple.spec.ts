// @vitest-environment node
/**
 * C44 lot 3 : l'essai de la chaîne souple, en mode --sec (aucun appel réel, aucune base).
 */
import { estCritereFond } from "@/server/content-gen/chaine/contrat-porte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  detailLigne,
  ecrireTextesConserves,
  masquerSecrets,
  nomTexteARelire,
  nomTexteConserve,
  nomTrace,
  bilanRejeu,
  ligneDefautVerificateur,
  rejouerDossier,
  pireCoutAppelUsd,
  TARIFS_ESSAI,
  type Lanceur,
} from "../../../scripts/contenu/essai-chaine-souple";
import { SUJETS_ESSAI_HORS_PLAN } from "../../../scripts/content-gen/sujets-essai-hors-plan";
import { pageExiste } from "../../../scripts/contenu/titres-2027-vers-ts.mjs";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChaineEteinteError } from "@/server/content-gen/chaine/roles/interrupteur";
import {
  MODELES_ROLES,
  estimerCoutMaxRole,
  type AppelModele,
} from "@/server/content-gen/chaine/roles/commun";
import { creerAppelModeleChaine } from "@/server/content-gen/chaine/branchement/appel-modele-io";
import { computeCost } from "@/server/content-gen/providers/anthropic";
import type { Besoin, IssueContenu } from "@/server/content-gen/chaine/orchestrateur";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import { MARQUE_DESACCORD } from "@/server/content-gen/chaine/desaccord";
import { evaluerB05 } from "@/server/content-gen/porte-qualite/criteres/intention";
import { evaluerB06 } from "@/server/content-gen/porte-qualite/criteres/unicite";
import { REGLAGES_PAR_DEFAUT } from "@/server/content-gen/porte-qualite/reglages";
import {
  codesDoctrineTitre,
  verifierH1,
  verifierMetaTitre,
} from "@/server/content-gen/shared/titre-unique";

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

describe("sujets régionaux hors plan", () => {
  it("R1 et R2 : hors du plan et du catalogue, liens existants, titre court de longueur admise", () => {
    expect(SUJETS_ESSAI_HORS_PLAN.map((s) => s.id)).toEqual(["R1", "R2"]);
    for (const s of SUJETS_ESSAI_HORS_PLAN) {
      expect(PLAN_COMPLET.some((p) => p.id === s.id)).toBe(false);
      expect(catalogue).not.toContain(s.id);
      expect(s.metaTitre!.length).toBeGreaterThanOrEqual(38);
      expect(s.metaTitre!.length).toBeLessThanOrEqual(45);
      for (const lien of s.liensInternes!) expect(pageExiste(lien), lien).toBe(true);
    }
  });
  it("R1 et R2 : question et méta-titre passent les contrôles de titre du dépôt", () => {
    for (const s of SUJETS_ESSAI_HORS_PLAN) {
      expect(verifierH1(s.question), s.question).toEqual([]);
      expect(verifierMetaTitre(s.metaTitre, { motCle: s.motCle }), s.metaTitre!).toEqual([]);
      expect(codesDoctrineTitre(s.question), s.question).toEqual([]);
      expect(codesDoctrineTitre(s.metaTitre!), s.metaTitre!).toEqual([]);
    }
  });
  it("R1 passe en mode sec de bout en bout", async () => {
    const ids = choisirTitres(catalogue, { ids: ["R1"] });
    const bilan = await executerEssai({ mode: "sec", ids, lancer: creerLanceurSec() });
    expect(bilan.lignes.map((l) => [l.id, l.titre])).toEqual([
      ["R1", SUJETS_ESSAI_HORS_PLAN[0]!.question],
    ]);
    expect(codeSortie(bilan)).toBe(0);
  });
  it("un tirage sans ids ne sort jamais R1 ni R2, même sur tout le catalogue", () => {
    const tout = choisirTitres(catalogue, { nombre: 1000 });
    expect(tout).toHaveLength(catalogue.length);
    expect(tout).not.toContain("R1");
    expect(tout).not.toContain("R2");
  });
  it("un identifiant inconnu reste refusé, au choix comme à l'exécution", async () => {
    expect(() => choisirTitres(catalogue, { ids: ["R1", "R3"] })).toThrow(/absents.*R3/);
    await expect(
      executerEssai({ mode: "sec", ids: ["R3"], lancer: creerLanceurSec() }),
    ).rejects.toThrow(/inconnu/);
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
  it("un défaut de FOND retient ; la forme seule ne retient pas ; la forme bloquante fait échouer", async () => {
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
      "erreur à corriger",
      "bloqué pour la FORME",
      "rien à signaler",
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
    expect(md).toContain("rien à signaler");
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
  it("FOND sans relecture : erreur à corriger, drapeau, code de sortie 1", async () => {
    const corr = [{ probleme: "chiffre_hors_dossier", demandeePar: "editeur" }];
    const l = analyserIssue("X", "t", {
      issue: contenu(false, corr),
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
    expect(l.verdict).toBe("erreur à corriger");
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
  it("relectureObligatoire sans détail : à relire", () => {
    const l = analyserIssue("X", "t", {
      issue: contenu(true, []),
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
    expect(l.verdict).toBe("à relire");
    expect(l.problemesFond).toEqual([]);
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
    expect(md).toContain("aucun appel ne part si son pire coût calculé dépasse le reste");
    expect(md.indexOf("ne reproduit pas")).toBeLessThan(md.indexOf("## Publiés"));
  });
});

describe("B06 non branché dans l'essai : non jugé, pas un défaut de fond", () => {
  const VERDICT = "bon, sauf B06 non jugé dans l'essai";
  const porte = (probleme: string, nature: "doute" | undefined = "doute") => ({
    section: "global",
    probleme,
    attendu: "Critère non évalué : à vérifier avant toute publication",
    demandeePar: "porte",
    ...(nature ? { nature } : {}),
  });
  const raisonB06 = evaluerB06({} as never, {} as never, REGLAGES_PAR_DEFAUT).raison!;
  const raisonB05 = evaluerB05({} as never, {} as never).raison!;
  const B06 = porte(`B06 : ${raisonB06}`);
  const B05 = porte(`B05 : ${raisonB05}`);
  const arret = (criteres: string) => ({
    ...porte("arret_chaine : autre"),
    attendu: `Critères non évalués : ${criteres}`,
  });
  const mesure = (corrections: unknown[], extra: Record<string, unknown> = {}) => ({
    issue: {
      issue: "a_relire" as const,
      contenu: {
        coutUsd: 0.5,
        reecrituresFaites: 0,
        relectureObligatoire: true,
        correctionsARelire: corrections,
        article: { directAnswer: "r", bodyHtml: "<p>c</p>", faq: [] },
      } as never,
    },
    jetonsEntree: 1,
    jetonsSortie: 1,
    ...extra,
  });
  const analyser = (corrections: unknown[], extra: Record<string, unknown> = {}) =>
    analyserIssue("X", "t", mesure(corrections, extra));

  it("seule cause : nouveau verdict, ligne visible, code de sortie 0", async () => {
    const corr = [B05, B06, arret("B05, B06")];
    const l = analyser(corr);
    expect(l.verdict).toBe(VERDICT);
    expect(l.problemesFond).toEqual([]);
    expect(l.nonJuges).toEqual([`porte : B06 : ${raisonB06}`]);
    expect(l.fondPublieSansRelecture).toBe(false);
    expect(analyser([B06]).verdict).toBe(VERDICT);
    expect(analyser([B06, arret("B06")]).verdict).toBe(VERDICT);
    const b = await executerEssai({
      mode: "vrai",
      ids: catalogue.slice(0, 1),
      lancer: async () => mesure(corr),
    });
    for (const sortie of [afficherBilan(b), resumeMarkdown(b, "2026-12-30")]) {
      expect(sortie).toContain(VERDICT);
      expect(sortie.toLowerCase()).toContain("non jugé dans l'essai");
      expect(sortie).not.toContain(DRAPEAU_FOND_PUBLIE);
    }
    expect(resumeMarkdown(b, "2026-12-30")).toContain("## Non jugé dans l'essai");
    expect(codeSortie(b)).toBe(0);
  });

  it("un autre problème de fond : erreur à corriger, B06 à part", () => {
    const l = analyser([B06, porte("B01 : interdit de publication"), arret("B06")]);
    expect(l.verdict).toBe("erreur à corriger");
    expect(l.problemesFond).toEqual(["porte : B01 : interdit de publication"]);
    expect(l.nonJuges).toHaveLength(1);
  });

  it("B06 indisponible ou illisible : reste du fond", () => {
    for (const r of ["indisponible : panne", "illisible"]) {
      const l = analyser([porte(`B06 : Comparaison sémantique ${r}`)]);
      expect(l.verdict).toBe("erreur à corriger");
      expect(l.problemesFond).toHaveLength(1);
      expect(l.nonJuges).toBeUndefined();
    }
  });

  it("toute autre cause de relecture, même sans détail de fond : reste retenu", () => {
    const retenus = [
      analyser([B06, porte("B17 : coupe-circuit illisible")]),
      analyser([B06, arret("B06, B17")]),
      analyser([B06, { ...arret("B06"), attendu: "Erreur inattendue : réseau" }]),
      analyser([B06, { section: 1, probleme: "phrase_retiree", attendu: "x" }]),
      analyser([B06, { section: 1, probleme: "affirmation_a_nuancer : x", attendu: "x" }]),
      analyser([B06], {
        refus: [{ role: "redacteur", code: "plafond_atteint", motif: "Plafond de réécritures" }],
      }),
      analyser([B06], { trace: { brief: { relectureHumaineObligatoire: true } } }),
      analyser([B06], { trace: { faits: [{ enonce: `${MARQUE_DESACCORD}Un chiffre.` }] } }),
      // Sans la ligne B06 non branchée : « relecture obligatoire » sans détail.
      analyser([]),
      analyser([B05, arret("B05")]),
    ];
    for (const l of retenus) {
      expect(l.verdict).toBe("à relire");
      expect(l.aRelire?.length).toBeGreaterThan(0);
    }
  });

  it("un refus écrit par la porte seule ne bloque pas le nouveau verdict", () => {
    const refus = [{ role: "porte", code: "autre", motif: "note" }];
    expect(analyser([B06], { refus }).verdict).toBe(VERDICT);
  });

  it("un renvoi en réécriture corrigé ne retient pas ; un échec réel ou un doute, si", () => {
    const renvoi = {
      role: "verificateur",
      code: "fait_non_source",
      motif: "Renvoi en réécriture (fond) : fait_non_source",
    };
    expect(analyser([B06], { refus: [renvoi] }).verdict).toBe(VERDICT);
    const echec = { role: "verificateur", code: "autre", motif: "Faits non vérifiés" };
    expect(analyser([B06], { refus: [renvoi, echec] }).verdict).toBe("à relire");
    const doute = porte("fait_non_source : x");
    expect(analyser([B06, doute], { refus: [renvoi] }).verdict).toBe("erreur à corriger");
  });

  it("de bout en bout : vraie chaîne, vraie porte sans base, rôles simulés", async () => {
    const article = {
      directAnswer: "Réponse sur kw.",
      bodyHtml: `<h2>kw ?</h2>${`<p>${"Un conseil simple à suivre pas à pas. ".repeat(40)}</p>`}`,
      faq: [],
      h1DansSortieBrute: false,
    };
    const roles: Record<string, Record<string, unknown>> = {
      "strateg-brief": {
        strategeBrief: {
          verdict: "brief_pret",
          brief: { motCle: "kw", intention: "information" },
          structure: {
            h1: "Titre",
            lecteur: { profil: "pme", metier: "services" },
            faitsACollecter: ["q"],
            planHn: [{ type: "reponse" }],
            gabaritCible: "guide",
          },
          relectureHumaineObligatoire: false,
        },
      },
      "collecteur-faits": {
        collecterFaits: { verdict: "dossier_complet", faits: [], ecartes: [], raison: null },
      },
      redacteur: {
        redigerArticle: { verdict: "redige", article, problemes: [] },
        reecrireSections: { verdict: "redige", article, problemes: [] },
      },
      "expert-critique": {
        critiquerArticle: { verdict: "ok", notes: {}, corrections: [], codeRefus: null },
      },
      "verificateur-faits": {
        verifierFaits: {
          verdict: "verifie",
          tableau: [],
          corrections: [],
          liensMorts: [],
          codeRefus: null,
        },
      },
      "editeur-forme": {
        editerForme: {
          verdict: "inchange",
          article,
          motifRejet: null,
          renvoiR4: [],
          problemesResiduels: [],
          avertissements: [],
        },
      },
    };
    const chemins = Object.keys(roles).map((r) => `@/server/content-gen/chaine/roles/${r}`);
    vi.resetModules();
    Object.values(roles).forEach((fonctions, i) => {
      vi.doMock(chemins[i]!, async (original) => ({
        ...(await original<object>()),
        ...Object.fromEntries(Object.entries(fonctions).map(([n, v]) => [n, async () => v])),
      }));
    });
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"])
      vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
    try {
      const { lancerContenu } = await import("@/server/content-gen/chaine/orchestrateur");
      const adaptateur = await import("@/server/content-gen/chaine/branchement/porte-adaptateur");
      const obs = await import("@/server/content-gen/porte-qualite/observation");
      const { evaluerPorte } = await import("@/server/content-gen/porte-qualite/porte");
      const maintenant = new Date("2026-12-30T10:00:00Z");
      const refus: Array<{ role: string; code: string; motif: string }> = [];
      const issue = await lancerContenu(
        { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin,
        {
          appel: vi.fn(),
          maintenant: () => maintenant,
          urlSite: "https://axion-ia.com",
          urlCouvrante: () => null,
          pageProprietaire: () => null,
          testerLien: vi.fn(),
          appelerPorte: async (e) => {
            const c = adaptateur.contenuPorteDepuisEntree(e, "blog_article", maintenant)!;
            const ctx = obs.contexteDepuisEnv(obs.reglagesDepuisConfig(null), maintenant, {});
            const s = adaptateur.sortiePorteDepuisVerdict(evaluerPorte(c, ctx));
            return { etat: "ok", sortie: s, coutUsd: 0 };
          },
          enregistrerRefus: async (l) =>
            void refus.push({ role: l.role, code: l.code, motif: l.raison }),
          journaliser: async () => {},
          deposerEnRelecture: async () => {},
        },
      );
      expect(issue.issue).toBe("a_relire");
      const l = analyserIssue("X", "t", { issue, jetonsEntree: 0, jetonsSortie: 0, refus });
      expect(l.problemesFond).toEqual([]);
      expect(l.verdict).toBe(VERDICT);
    } finally {
      for (const c of chemins) vi.doUnmock(c);
      vi.unstubAllEnvs();
      vi.resetModules();
    }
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

describe("les 3 $ de l'essai ne sont jamais dépassés (relecture 5)", () => {
  const COLLECTE = {
    role: "collecteur",
    modele: MODELES_ROLES.collecteur,
    system: "s".repeat(3000),
    user: "u".repeat(1000),
    maxTokens: 12000,
    outils: ["web_search", "web_fetch"],
    maxRecherches: 8,
    maxLectures: 10,
    schemaJson: { type: "object" },
  } as unknown as Parameters<AppelModele>[0];

  it("tarifs de l'essai, cache compris : ceux du calcul de coût réel", () => {
    for (const [modele, t] of Object.entries(TARIFS_ESSAI)) {
      expect(computeCost(modele, 1e6, 0, 0, 0)).toBeCloseTo(t.entree);
      expect(computeCost(modele, 0, 1e6, 0, 0)).toBeCloseTo(t.sortie);
      expect(computeCost(modele, 0, 0, 1e6, 0)).toBeCloseTo(t.relecture);
      expect(computeCost(modele, 0, 0, 0, 1e6)).toBeCloseTo(t.ecriture);
    }
    for (const m of Object.values(MODELES_ROLES)) expect(TARIFS_ESSAI[m]).toBeDefined();
  });

  it("le pire coût couvre 8 recherches de 10 000 jetons et 10 lectures successives, cache compris", () => {
    // Boucle du serveur rejouée tour par tour, dans plusieurs ordres.
    const simuler = (tours: number[]) => {
      let contexte = 1000 + 12000;
      let [ecrits, relus] = [contexte, 0];
      for (const r of tours) {
        relus += contexte;
        ecrits += r;
        contexte += r;
      }
      return computeCost(COLLECTE.modele, 0, 12000, relus, ecrits) + 8 * 0.01;
    };
    const [r, l] = [Array<number>(8).fill(10000), Array<number>(10).fill(8000)];
    const pire = pireCoutAppelUsd(COLLECTE.modele, COLLECTE);
    for (const ordre of [
      [...r, ...l],
      [...l, ...r],
    ])
      expect(pire).toBeGreaterThan(simuler(ordre));
    expect(pire).toBeGreaterThan(estimerCoutMaxRole(COLLECTE.modele, COLLECTE));
    expect(pire).toBeLessThan(1.5);
  });

  /** Le VRAI `creerAppelModeleChaine`, avec une API simulée : réservation et solde de l'essai. */
  const lancerCollectes = (appeler: () => Promise<unknown>, nombre: number, budget: number) =>
    creerLanceurAvecDependances({
      creerAppel: (f) =>
        creerAppelModeleChaine("essai", "blog_article", {
          env: { DATABASE_URL: "essai-sans-base" },
          reserver: f.reserver as never,
          solder: f.solder as never,
          appeler: appeler as never,
        }),
      portsLecture: {} as never,
      lancerContenu: async (_b, ports) => {
        for (let i = 0; i < nombre; i++) await ports.appel(COLLECTE).catch(() => undefined);
        return issueAbandon("dossier_insuffisant", "fin");
      },
    })(besoinBidon, {} as never, budget);
  /** Une passe au pire : tout en cache, sortie pleine. */
  const passe = (stop_reason: string) => ({
    content: [{ type: "text", text: "notes" }],
    stop_reason,
    usage: {
      input_tokens: 0,
      output_tokens: 12000,
      cache_creation_input_tokens: 173000,
      cache_read_input_tokens: 1_700_000,
      server_tool_use: { web_search_requests: 8 },
    },
  });

  it.each(["end_turn", "pause_turn"])("appels au pire coût en série (%s)", async (arret) => {
    for (const budget of [0.5, 0.9, 1.2, 1.9, 2.4, 3]) {
      const appeler = vi.fn(async () => passe(arret));
      const m = await lancerCollectes(appeler, 8, budget);
      const paye = appeler.mock.calls.length * 0.8025;
      expect(paye, `budget ${budget}`).toBeLessThanOrEqual(budget);
      expect(m.depenseUsd).toBeGreaterThanOrEqual(paye - 1e-9);
      expect(m.arretEssai).toBe(true);
    }
  });

  it("reste inférieur au pire coût : l'appel ne part pas, alors que l'ancienne estimation l'admettait", async () => {
    const ancienne = estimerCoutMaxRole(COLLECTE.modele, COLLECTE);
    const appeler = vi.fn(async () => passe("end_turn"));
    await lancerCollectes(appeler, 1, ancienne + 0.05);
    expect(appeler).not.toHaveBeenCalled();
  });

  it("appel payé puis perdu : sa réservation est retirée du budget des titres suivants", async () => {
    const vus: number[] = [];
    const lancer: Lanceur = async (_b, _s, reste) => {
      vus.push(reste);
      return lancerCollectes(
        async () => {
          throw new Error("coupure réseau");
        },
        1,
        reste,
      );
    };
    const b = await executerEssai({ mode: "vrai", ids: catalogue.slice(0, 2), lancer });
    const pire = pireCoutAppelUsd(COLLECTE.modele, COLLECTE);
    expect(vus[1]).toBeCloseTo(3 - pire);
    expect(b.totalUsd).toBeCloseTo(2 * pire);
  });
});

describe("un titre arrêté par le budget n'est pas un titre traité", () => {
  const lancer: Lanceur = async (besoin, sujet, reste) =>
    sujet.id === catalogue[0]
      ? creerLanceurSec(2.41)(besoin, sujet, reste)
      : {
          issue: issueAbandon("autre", "Plafond de l'essai atteint"),
          jetonsEntree: 0,
          jetonsSortie: 0,
          arretEssai: true,
          depenseUsd: 0.1,
        };

  it("il figure sous « Reste à faire », jamais sous « Publiés », et le code de sortie vaut 1", async () => {
    const ids = catalogue.slice(0, 3);
    const b = await executerEssai({ mode: "vrai", ids, lancer });
    expect(b.restants.map((r) => r.id)).toEqual(ids.slice(1));
    const md = resumeMarkdown(b, "2026-12-25");
    const [avant, reste] = md.split("## Reste à faire");
    const publies = avant!.split("## Publiés avec avertissements")[1]!;
    expect(md.split("\n").slice(0, 6).join("\n")).toContain("2 titre(s) demandé(s) non traité(s)");
    for (const id of ids.slice(1)) {
      expect(publies).not.toContain(`| ${id} |`);
      expect(reste).toContain(`- ${id} : `);
    }
    expect(reste).toContain("arrêté en cours, 0.10 $ dépensés");
    expect(publies).toContain(`| ${ids[0]} |`);
    expect(afficherBilan(b)).toContain("Reste à faire (2)");
    expect(codeSortie(b)).toBe(1);
  });

  it("titres jamais lancés, faute de budget : code de sortie 1 aussi", async () => {
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 3),
      lancer: creerLanceurSec(1.5),
    });
    expect(b.restants).toHaveLength(1);
    expect(codeSortie(b)).toBe(1);
  });

  it("le workflow garde son rapport avec un code non nul", () => {
    const yml = readFileSync(".github/workflows/essai-chaine-souple.yml", "utf8");
    for (const etape of ["Résumé", "Artefact du rapport"])
      expect(yml).toMatch(new RegExp(`- name: ${etape}\\n\\s+if: always\\(\\)`));
  });
});

describe("abandon : cause réelle, trace et texte conservé", () => {
  const CLE = "sk-ant-api03-ABCDEFGHIJKLMNOP";
  const texteConserve = {
    directAnswer: "Réponse gardée.",
    bodyHtml: "<p>Corps gardé.</p>",
    faq: [],
    h1DansSortieBrute: false,
  };
  const lanceur = (critere: string | undefined, raison = "Plafond de réécritures atteint") =>
    creerLanceurAvecDependances({
      creerAppel: () => (async () => ({ texte: "", coutUsd: 0 })) as never,
      portsLecture: {} as never,
      lancerContenu: async (_b, ports) => {
        await ports.enregistrerRefus({
          contenuId: "c",
          role: "redacteur",
          code: "autre",
          raison: "Renvoi en réécriture (fond)",
          critere: "chiffre_sans_source",
          preuve: "première",
          tentative: 1,
          coutUsd: 0,
        });
        await ports.journaliser({
          contenuId: "c",
          etat: "redige",
          coutUsd: 0,
          parRole: {},
          detail: "réparation sans appel impossible : plus de 20 % des mots à retirer",
        });
        await ports.enregistrerRefus({
          contenuId: "c",
          role: "redacteur",
          code: "plafond_atteint",
          raison,
          ...(critere ? { critere, preuve: `preuve ${critere} ${CLE}` } : {}),
          tentative: 2,
          coutUsd: 0,
        });
        return { ...issueAbandon("plafond_atteint", raison), texteConserve } as never;
      },
    });
  const essai = (l: Lanceur) =>
    executerEssai({ mode: "vrai", ids: catalogue.slice(0, 1), lancer: l });

  it("verdict FOND affiché avec critère et preuve, refus listés dans l'ordre, sans secret", async () => {
    const b = await essai(lanceur("chiffre_hors_dossier"));
    expect(b.lignes[0]!.verdict).toBe("erreur à corriger");
    for (const sortie of [afficherBilan(b), resumeMarkdown(b, "2026-12-26")]) {
      expect(sortie).toContain(
        "critère chiffre_hors_dossier · preuve : preuve chiffre_hors_dossier",
      );
      expect(sortie.indexOf("refus 1 : rôle redacteur · code autre")).toBeGreaterThan(-1);
      expect(sortie.indexOf("refus 2 : rôle redacteur · code plafond_atteint")).toBeGreaterThan(
        sortie.indexOf("refus 1 :"),
      );
      expect(sortie).toContain("réparation sans appel impossible");
      expect(sortie).not.toContain(CLE);
    }
  });

  it("critère de forme : bloqué pour la FORME", async () => {
    const b = await essai(lanceur("meta_longueur"));
    expect(b.lignes[0]!.verdict).toBe("bloqué pour la FORME");
  });

  it.each([
    [undefined, "Plafond de réécritures atteint"],
    ["inconnu", "Plafond de réécritures atteint"],
    ["chiffre_hors_dossier", "Plafond de coût atteint"],
  ])("critère %s (%s) : cause non déterminée, jamais forme", async (critere, raison) => {
    const b = await essai(lanceur(critere, raison));
    const l = b.lignes[0]!;
    expect(l.verdict).toBe("cause non déterminée");
    expect(l.avertissementsForme).toEqual([]);
    expect(l.problemesFond).toEqual([]);
    expect(afficherBilan(b)).toContain("CAUSE NON DÉTERMINÉE");
    expect(resumeMarkdown(b, "2026-12-26")).toContain("## Cause non déterminée");
    expect(codeSortie(b)).toBe(1);
  });

  it("un sujet abandonné n'est jamais sous « Publiés », et son texte est écrit à côté du rapport", async () => {
    const b = await essai(lanceur("chiffre_hors_dossier"));
    const id = catalogue[0]!;
    const publies = resumeMarkdown(b, "2026-12-26")
      .split("## Publiés avec avertissements")[1]!
      .split("\n## ")[0]!;
    expect(publies).not.toContain(`| ${id} |`);
    expect(resumeMarkdown(b, "2026-12-26")).toContain("## Abandonnés ou non jugés");
    expect(detailLigne(b.lignes[0]!).join("\n")).toContain(nomTexteConserve(id));
    const dossier = mkdtempSync(join(tmpdir(), "c44-"));
    try {
      // C44 : la trace JSON est écrite en plus, même à l'abandon.
      expect(ecrireTextesConserves(b, dossier)).toEqual([nomTexteConserve(id), nomTrace(id)]);
      expect(readFileSync(join(dossier, nomTexteConserve(id)), "utf8")).toContain("Corps gardé.");
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it("le texte d'un article à relire est écrit à côté du rapport et cité dans le détail", async () => {
    const ids = catalogue.slice(0, 1);
    const b = await executerEssai({ mode: "vrai", ids, lancer: creerLanceurSec(0.1) });
    const nom = nomTexteARelire(ids[0]!);
    expect(nom).toBe(`C44-TEXTE-A-RELIRE-${ids[0]}.txt`);
    expect(detailLigne(b.lignes[0]!).join("\n")).toContain(nom);
    expect(detailLigne(b.lignes[0]!).join("\n")).not.toContain(nomTexteConserve(ids[0]!));
    expect(codeSortie(b)).toBe(0);
    const sec = await executerEssai({ mode: "sec", ids, lancer: creerLanceurSec(0.1) });
    expect(detailLigne(sec.lignes[0]!).join("\n")).not.toContain(nom);
    const dossier = mkdtempSync(join(tmpdir(), "c44-"));
    try {
      expect(ecrireTextesConserves(b, dossier)).toEqual([nom]);
      expect(readFileSync(join(dossier, nom), "utf8")).toContain("<p>Simulé.</p>");
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it("une adresse publique reste lisible ; une URL de base ou avec mot de passe est masquée", () => {
    const env = {
      NEXT_PUBLIC_SITE_URL: "https://axion-ia.com",
      DATABASE_URL: "postgresql://base.interne:5432/app",
      REDIS_URL: "redis://cache.interne:6379",
      WEBHOOK_URL: "https://robot:motdepasse@crochet.example/x",
    };
    const t = masquerSecrets(
      `<a href="https://axion-ia.com/fr/audit">audit</a> ${env.DATABASE_URL} ${env.REDIS_URL} ${env.WEBHOOK_URL}`,
      env,
    );
    expect(t).toContain('href="https://axion-ia.com/fr/audit"');
    expect(t).not.toMatch(/base\.interne|cache\.interne|motdepasse|crochet/);
  });

  it("masque les clés et les mots de passe d'URL", () => {
    const t = masquerSecrets(
      `x ${CLE} Bearer abcdefghij123 postgresql://u:motdepasse@h/db valeurvaleur`,
      {
        MA_CLE_API_KEY: "valeurvaleur",
      },
    );
    expect(t).not.toMatch(/ABCDEFGH|abcdefghij123|motdepasse|valeurvaleur/);
  });
});

describe("trace du vérificateur et de la FAQ", () => {
  it("phrase visée (200 caractères au plus), motif, url morte et statut, FAQ vide et sa cause", async () => {
    const lancer = creerLanceurAvecDependances({
      creerAppel: () => (async () => ({ texte: "", coutUsd: 0 })) as never,
      portsLecture: {} as never,
      lancerContenu: async (_b, ports) => {
        const base = { contenuId: "c", coutUsd: 0, parRole: {} };
        await ports.journaliser({
          ...base,
          etat: "redige",
          detail: "FAQ vide : 2 question(s) prévue(s) au brief, 0 rendue(s) par le rédacteur",
        });
        await ports.journaliser({
          ...base,
          etat: "verifie",
          detail: "vérificateur : 3 défaut(s)",
          defauts: [
            { section: 3, motif: "non_examinee", phrase: "x".repeat(250) },
            { section: 2, motif: "statut_http", url: "https://exemple.fr/page", statut: 404 },
            { section: "faq", motif: "aucune_reponse", url: "https://exemple.fr/b", statut: null },
          ],
        });
        return issueAbandon("plafond_atteint", "Plafond de réécritures atteint") as never;
      },
    });
    const b = await executerEssai({ mode: "vrai", ids: catalogue.slice(0, 1), lancer });
    for (const sortie of [afficherBilan(b), resumeMarkdown(b, "2026-12-26")]) {
      expect(sortie).toContain(
        `vérificateur, section 3 · motif : non_examinee · phrase : « ${"x".repeat(200)} »`,
      );
      expect(sortie).not.toContain("x".repeat(201));
      expect(sortie).toContain(
        "section 2 · motif : statut_http · url : https://exemple.fr/page · statut : 404",
      );
      expect(sortie).toContain("url : https://exemple.fr/b · statut : aucune réponse");
      expect(sortie).toContain("FAQ vide : 2 question(s) prévue(s) au brief");
    }
  });
});

// ── C44 : trace JSON par titre et rejeu gratuit (`--rejeu=<dossier>`). Textes inventés. ──

let dossier: string;
describe("C44 : trace et rejeu", () => {
  beforeEach(() => {
    dossier = mkdtempSync(join(tmpdir(), "rejeu-"));
  });
  afterEach(() => rmSync(dossier, { recursive: true, force: true }));

  const PHRASE = "Il est utile de relire le texte avant de l'envoyer.";
  const FAUX = "La loi oblige chaque bureau à classer ses dossiers papier.";
  const URL_FAIT = "https://exemple.gouv.fr/page";
  const article = {
    directAnswer: "Une réponse courte et simple.",
    bodyHtml: `<h2>Ranger ses dossiers</h2><p>${PHRASE} ${FAUX}</p>`,
    faq: [{ question: "Comment commencer ?", answer: "Vous rangez un premier dossier." }],
    h1DansSortieBrute: false,
  };
  const brief = {
    verdict: "brief_pret" as const,
    brief: { motCle: "classement", intention: "information", questions: [] },
    structure: {
      h1: "Comment ranger ses dossiers ?",
      lecteur: { profil: "pme", metier: "services" },
      faitsACollecter: [],
      planHn: [{ type: "reponse", intitule: "Ranger ses dossiers" }],
      gabaritCible: "guide",
      liensInternes: [],
      fourchetteMots: { min: 1, max: 3000 },
      faqPrevue: [],
      angleUnique: "a",
    },
    relectureHumaineObligatoire: false,
  };
  const faits = [
    {
      enonce: "Un fait.",
      url: URL_FAIT,
      editeur: "Exemple",
      datePublication: "2026-03-01",
      extrait: `Un extrait assez long. ${"x".repeat(9000)}`,
      valeur: null,
      confiance: "haute" as const,
      texteReference: false,
    },
  ];
  const reponseVerif = JSON.stringify({
    affirmations: [
      { affirmation: PHRASE, section: 0, verdict: "a_nuancer" },
      { affirmation: FAUX, section: 0, verdict: "a_retirer" },
    ],
  });

  async function essaiTrace() {
    const id = "C496";
    const lancer = creerLanceurAvecDependances({
      creerAppel: (): AppelModele => async (r) => ({
        texte:
          r.role === "verificateur"
            ? reponseVerif
            : '{"corrections":[],"cle":"Bearer faux-jeton-de-test"}',
        coutUsd: 0.01,
        sources: [{ url: URL_FAIT, titre: "Page", texte: "Texte lu." }],
      }),
      portsLecture: {
        testerLien: async (url) => ({ statut: 200, urlFinale: url }),
        appelerPorte: async () => ({ etat: "erreur", message: "non utilisée" }),
      },
      lancerContenu: async (besoin, ports) => {
        await ports.memoriserBrief?.(besoin.contenuId, brief as never);
        await ports.memoriserFaits?.(besoin.contenuId, faits);
        const requete = {
          modele: "claude-sonnet-5",
          system: "s",
          maxTokens: 10,
          resteRoleUsd: 1,
        };
        await ports.appel({ ...requete, role: "expert", user: "critique" } as never);
        const faq = article.faq.map((f) => `${f.question} ${f.answer}`).join("\n");
        await ports.appel({
          ...requete,
          role: "verificateur",
          user: `<donnees source="article">\n${article.directAnswer}\n\n${article.bodyHtml}\n\n${faq}\n</donnees>\n\nautre`,
        } as never);
        await ports.journaliser({
          contenuId: besoin.contenuId,
          etat: "verifie",
          coutUsd: 0,
          parRole: {},
          defauts: [{ section: 0, motif: "jugement_modele", phrase: FAUX, verdict: "a_retirer" }],
        });
        // Abandon : le fichier de trace doit être écrit quand même.
        return {
          issue: "abandonne",
          code: "fait_non_source",
          raison: "essai",
          etatAtteint: "verifie",
          coutUsd: 0.02,
          texteConserve: article,
        };
      },
    });
    const bilan = await executerEssai({ mode: "vrai", ids: [id], lancer });
    const ecrits = ecrireTextesConserves(bilan, dossier);
    return { id, bilan, ecrits };
  }

  describe("trace JSON par titre", () => {
    it("écrite même à l'abandon, secrets masqués, extrait borné, réponses et verdicts complets", async () => {
      const { id, ecrits, bilan } = await essaiTrace();
      expect(ecrits).toContain(nomTrace(id));
      const brut = readFileSync(join(dossier, nomTrace(id)), "utf8");
      expect(brut).not.toContain("faux-jeton-de-test");
      const t = JSON.parse(brut);
      expect(t.articleAvantReparation.bodyHtml).toBe(article.bodyHtml);
      expect(t.articleAvantReparation.faq).toEqual(article.faq);
      expect(t.articleFinal.bodyHtml).toBe(article.bodyHtml);
      expect(t.faits[0].url).toBe(URL_FAIT);
      expect(t.faits[0].extrait.length).toBeLessThanOrEqual(4000);
      expect(t.faits[0].extraitTronque).toBe(true);
      expect(t.echanges.map((e: { role: string }) => e.role)).toEqual(["expert", "verificateur"]);
      expect(t.echanges[1].reponse).toBe(reponseVerif);
      expect(t.verdictsVerificateur).toMatchObject([{ verdict: "a_retirer" }]);
      expect(bilan.lignes[0]!.traces?.join("\n")).toContain("verdict : a_retirer");
    });

    it("chaque ligne du vérificateur affiche son verdict", () => {
      expect(
        ligneDefautVerificateur({
          section: 1,
          motif: "jugement_modele",
          phrase: "Une phrase.",
          verdict: "a_nuancer",
        }),
      ).toContain("verdict : a_nuancer");
    });
  });

  describe("rejeu gratuit", { timeout: 60_000 }, () => {
    it("option --rejeu", () => {
      expect(lireOptions(["--rejeu=/tmp/x"]).rejeu).toBe("/tmp/x");
      expect(() => lireOptions(["--rejeu=/tmp/x", "--vrai"])).toThrow();
    });

    it("JSON : tous les motifs, avertissements, réparation, et ce qui n'est pas rejoué", async () => {
      await essaiTrace();
      const r = await rejouerDossier(dossier);
      expect(r.code).toBe(1);
      expect(r.texte).toContain(FAUX);
      expect(r.texte).toContain(`affirmation à nuancer « ${PHRASE} »`);
      expect(r.texte).toContain("réparation");
      expect(r.texte).toContain("NON REJOUÉ");
      expect(r.texte).toContain("jugement de l'expert");
      // Plusieurs motifs, pas seulement le premier : porte ET vérificateur. Les critères de la
      // porte en échec ici sont de FORME : la chaîne ne les bloque pas.
      expect(r.texte).toMatch(/AVERTISSEMENT +porte/);
      expect(r.texte).toMatch(/BLOQUANT +vérificateur/);
    });

    it("ancien texte conservé : dossier et jugement absents, dits clairement", async () => {
      writeFileSync(
        join(dossier, "C44-TEXTE-CONSERVE-C496.txt"),
        "RÉPONSE DIRECTE\nUne réponse.\n\nCORPS\n<h2>Ranger</h2><p>Réservez en ligne avec notre avocat.</p>\n\nFAQ\nQ : Comment faire ?\nR : Vous lisez https://exemple.fr/page avant.\n",
      );
      const r = await rejouerDossier(dossier);
      expect(r.code).toBe(1);
      expect(r.texte).toContain("regle_de_marque");
      expect(r.texte).toContain("dossier de faits absent");
      expect(r.texte).toContain("jugement du modèle absent");
      expect(r.texte).toContain("liens non testés");
      expect(r.texte).not.toMatch(/article (est )?(bon|publiable)\b/i);
    });

    it("porte : la forme avertit, seul le fond bloque, preuves affichées, avocat à confirmer", async () => {
      writeFileSync(
        join(dossier, "C44-TEXTE-CONSERVE-C496.txt"),
        'RÉPONSE DIRECTE\nUne réponse.\n\nCORPS\n<h2>Ranger</h2><p>Notre formation coûte 123 € HT. Lisez <a href="https://exemple.fr/p">le guide des avocats</a> avant.</p>\n\nFAQ\nQ : Comment faire ?\nR : Vous rangez.\n',
      );
      const r = await rejouerDossier(dossier);
      expect(r.texte).toMatch(/BLOQUANT +porte B03 : .*preuve : .*123/);
      for (const l of r.texte.split("\n").filter((x) => /porte B\d\d/.test(x))) {
        const id = /porte (B\d\d)/.exec(l)![1]!;
        if (l.includes("BLOQUANT")) expect(estCritereFond(id as never)).toBe(true);
        if (l.includes("AVERTISSEMENT")) expect(estCritereFond(id as never)).toBe(false);
      }
      expect(r.texte).toMatch(/AVERTISSEMENT +porte B/);
      expect(r.texte).toMatch(/regle_de_marque \(Retirer : [^)]*avocat.*à confirmer/);
    });

    it("compte les exemples que le point final retiendrait, sans changer le code", async () => {
      const exemple =
        "<!--apport:A--><p>Exemple type, non tiré d'un client réel. Prix de vente 100 € HT.</p><!--/apport-->";
      const texte = (corps: string) =>
        `RÉPONSE DIRECTE\nUne réponse.\n\nCORPS\n<h2>Ranger</h2>${corps}\n\nFAQ\nQ : Comment faire ?\nR : Vous rangez.\n`;
      writeFileSync(join(dossier, "C44-TEXTE-CONSERVE-C496.txt"), texte(exemple));
      writeFileSync(join(dossier, "C44-TEXTE-CONSERVE-C497.txt"), texte("<p>Un texte.</p>"));
      const r = await rejouerDossier(dossier);
      expect(r.texte).toContain("Point final (B03 sans marqueurs) : retenu pour relecture.");
      expect(r.texte).toContain("Point final (B03 sans marqueurs) : pas de retenue ajoutée.");
      expect(r.texte).toContain(
        "Total retenu pour relecture au point final (B03) : 1 sur 2 article(s).",
      );
      expect(r.texte).not.toMatch(/(BLOQUANT|AVERTISSEMENT) +porte B03/);
    });

    it("sans motif bloquant, ne conclut jamais que l'article est bon", () => {
      expect(bilanRejeu(0)).toContain("aucune conclusion possible");
      expect(bilanRejeu(2)).toBe("Bilan : 2 motif(s) bloquant(s).");
    });

    it("dossier absent ou vide : dit, code 2", async () => {
      expect((await rejouerDossier(join(dossier, "nulle-part"))).code).toBe(2);
      const vide = await rejouerDossier(dossier);
      expect(vide.code).toBe(2);
      expect(vide.texte).toContain("rien à rejouer");
    });
  });
});

describe("train 14 : erreur à corriger, à relire, rien à signaler", () => {
  const analyser = (corrections: unknown[], relectureObligatoire = true) =>
    analyserIssue("X", "t", {
      issue: {
        issue: "a_relire",
        contenu: {
          coutUsd: 0.5,
          reecrituresFaites: 1,
          relectureObligatoire,
          correctionsARelire: corrections,
        },
      } as never,
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
  const c = (probleme: string, demandeePar = "verificateur") => ({
    section: 1,
    probleme,
    attendu: "x",
    demandeePar,
  });
  // Formes des essais 29 (phrase retirée seulement) et 30 (défauts restés dans le texte).
  const ESSAI_29 = [c("phrase_retiree"), c("longueur_hors_fourchette", "redacteur")];
  const ESSAI_30 = [
    c("lien_mort"),
    c("chiffre_sans_source", "redacteur"),
    c("B01 : Faute de doctrine", "porte"),
    c("phrase_retiree"),
  ];

  it("essai 29 : à relire ; essai 30 : erreur à corriger", () => {
    expect(analyser(ESSAI_29).verdict).toBe("à relire");
    expect(analyser(ESSAI_29).problemesFond).toEqual([]);
    expect(analyser(ESSAI_30).verdict).toBe("erreur à corriger");
    expect(analyser([]).verdict).toBe("à relire");
    expect(analyser([], false).verdict).toBe("rien à signaler");
  });

  it.each([
    "affirmation non confirmée : « x »",
    "lien mort ou détourné : https://a.fr/x",
    "fait_non_source",
    "chiffre_hors_dossier",
    "B02 : chiffre sans source",
  ])("un défaut de fond n'est jamais affiché « à relire » : %s", (probleme) => {
    for (const autres of [[], ESSAI_29])
      expect(analyser([...autres, c(probleme)]).verdict).toBe("erreur à corriger");
  });

  it("le bilan sépare les deux listes", async () => {
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 2),
      lancer: (() => {
        const files = [ESSAI_29, ESSAI_30];
        return async () => ({
          issue: {
            issue: "a_relire",
            contenu: {
              coutUsd: 0.5,
              reecrituresFaites: 0,
              relectureObligatoire: true,
              correctionsARelire: files.shift(),
            },
          } as never,
          jetonsEntree: 1,
          jetonsSortie: 1,
        });
      })(),
    });
    const md = resumeMarkdown(b, "2027-01-01");
    const section = (titre: string) => md.split(`## ${titre}`)[1]!.split("\n## ")[0]!;
    expect(section("Erreurs à corriger")).toContain(b.lignes[1]!.id);
    expect(section("Erreurs à corriger")).not.toContain(b.lignes[0]!.id);
    expect(section("À relire")).toContain(b.lignes[0]!.id);
    expect(section("À relire")).not.toContain(b.lignes[1]!.id);
    expect(afficherBilan(b)).toContain("À RELIRE  phrases retirées");
  });
});
