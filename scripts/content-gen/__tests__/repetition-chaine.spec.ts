/**
 * Répétition de la chaîne (C36) : tests en mode --simuler UNIQUEMENT (faux modèle, zéro appel
 * payant, zéro réseau). Prisma et Redis sont piégés : leur simple import ferait échouer le test.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  throw new Error("Prisma importé par la répétition : interdit");
});
vi.mock("@/lib/redis", () => {
  throw new Error("Redis importé par la répétition : interdit");
});
vi.mock("../../../prisma/generated/client", () => {
  throw new Error("Client Prisma importé par la répétition : interdit");
});
vi.mock("bullmq", () => {
  throw new Error("BullMQ importé par la répétition : interdit");
});

import {
  PlafondAtteintError,
  estimerCoutMax,
  type RoleChaine,
} from "@/server/content-gen/chaine/roles/commun";
import {
  ORDRE_ROLES,
  PLAFOND_DEFAUT_USD,
  CleManquanteError,
  RefusDemarrage,
  TARIFS_USD_PAR_MILLION,
  besoinRepetition,
  creerAppelReel,
  creerEnregistreur,
  creerFauxModele,
  executerRepetition,
  lireArguments,
  main,
  trouverSujet,
  verifierEnvironnement,
  type AppelBrut,
  type OptionsRepetition,
} from "../repetition-chaine";
import { articleExemple } from "../repetition-chaine.fixtures";

const ENV_STUB = {
  DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
  REDIS_URL: "redis://stub.invalid:6379",
};
const MAINTENANT = new Date("2026-12-21T10:00:00Z");
const OPTIONS: OptionsRepetition = {
  tousLesRoles: false,
  plafondUsd: PLAFOND_DEFAUT_USD,
  sansReseau: true,
  simuler: true,
};
const deps = (extra: Record<string, unknown> = {}) => ({
  env: ENV_STUB,
  maintenant: () => MAINTENANT,
  ...extra,
});

/** Faux modèle dont un rôle rend une réponse hors schéma (même pour la relance de correction). */
function fauxAvecRoleCasse(role: RoleChaine): AppelBrut {
  const sujet = trouverSujet(undefined);
  const bon = creerFauxModele({ question: sujet.question, motCle: sujet.motCle }, () => MAINTENANT);
  return async (requete) =>
    requete.role === role
      ? { texte: "ceci n'est pas du JSON", coutUsd: 0.05, sources: [], stopReason: "end_turn" }
      : bon(requete);
}

describe("répétition de la chaîne : rapport en mode simulé", () => {
  it("rapport complet par rôle, issue finale et total", async () => {
    const r = await executerRepetition(OPTIONS, deps());
    expect(r.simule).toBe(true);
    expect(r.mode).toBe("normal");
    expect(r.roles.map((x) => x.role)).toEqual(ORDRE_ROLES);
    for (const role of r.roles) {
      expect(role.statut).toBe("ok");
      expect(role.joue).toBe(true);
      expect(role.modele).toMatch(/^claude-(opus|sonnet)-5-5$/);
      expect(role.appels.length).toBeGreaterThan(0);
      expect(role.sortie_brute.length).toBeGreaterThan(2);
      expect(role.entree_resumee.length).toBeGreaterThan(0);
      expect(role.cout_usd).toBeGreaterThan(0);
      expect(role.stop_reason).toBe("end_turn");
      expect(role.erreurs_schema).toEqual([]);
      expect(role.refus).toEqual([]);
    }
    expect(r.issue["issue"]).toBe("a_relire");
    expect(r.total.appels).toBe(r.roles.reduce((n, x) => n + x.appels.length, 0));
    expect(r.total.cout_usd).toBeCloseTo(
      r.roles.reduce((n, x) => n + x.cout_usd, 0),
      6,
    );
    expect(r.total.plafond_atteint).toBe(false);
    expect(r.porte.jouee).toBe(false);
    expect(r.journal.at(-1)).toBe("a_relire (0.82 $)");
  });

  it("mode --tous-les-roles sans défaut : même résultat, tous les rôles joués", async () => {
    const r = await executerRepetition({ ...OPTIONS, tousLesRoles: true }, deps());
    expect(r.mode).toBe("tous-les-roles");
    expect(r.roles.every((x) => x.statut === "ok")).toBe(true);
    expect(r.issue["issue"]).toBe("a_relire");
  });

  it("sans --tous-les-roles : arrêt au premier échec, rôles suivants non joués", async () => {
    const r = await executerRepetition(OPTIONS, deps({ appelBase: fauxAvecRoleCasse("strateg") }));
    expect(r.issue["issue"]).toBe("abandonne");
    const [strateg, ...suite] = r.roles;
    expect(strateg!.statut).toBe("echec");
    expect(strateg!.refus.length).toBeGreaterThan(0);
    expect(strateg!.erreurs_schema.join(" ")).toMatch(/json/i);
    expect(suite.every((x) => x.statut === "non_joue")).toBe(true);
  });

  it("--tous-les-roles : poursuit après un rôle en échec, le note, et donne une entrée d'exemple", async () => {
    const r = await executerRepetition(
      { ...OPTIONS, tousLesRoles: true },
      deps({ appelBase: fauxAvecRoleCasse("strateg") }),
    );
    const parRole = new Map(r.roles.map((x) => [x.role, x]));
    const strateg = parRole.get("strateg")!;
    expect(strateg.statut).toBe("echec");
    expect(strateg.erreurs_schema.join(" ")).toMatch(/json/i);
    expect(strateg.sortie_brute).toBe("ceci n'est pas du JSON");
    // Le rôle suivant a bien tourné, avec l'entrée d'exemple.
    const collecteur = parRole.get("collecteur")!;
    expect(collecteur.joue).toBe(true);
    expect(collecteur.entree_exemple_utilisee).toBe(true);
    for (const role of ["collecteur", "redacteur", "expert", "verificateur", "editeur"] as const) {
      expect(parRole.get(role)!.statut).toBe("ok");
    }
    expect(r.issue["issue"]).toBe("a_relire_avec_defauts");
    expect(r.issue["roles_en_defaut"]).toEqual(["strateg"]);
  });

  it("--tous-les-roles : une exception d'un rôle est notée, la chaîne continue", async () => {
    const sujet = trouverSujet(undefined);
    const bon = creerFauxModele(
      { question: sujet.question, motCle: sujet.motCle },
      () => MAINTENANT,
    );
    const base: AppelBrut = async (requete) => {
      if (requete.role === "expert") throw new Error("panne réseau simulée");
      return bon(requete);
    };
    const r = await executerRepetition(
      { ...OPTIONS, tousLesRoles: true },
      deps({ appelBase: base }),
    );
    const expert = r.roles.find((x) => x.role === "expert")!;
    expect(expert.statut).toBe("echec");
    expect(expert.erreurs.join(" ")).toContain("panne réseau simulée");
    expect(r.roles.find((x) => x.role === "editeur")!.statut).toBe("ok");
  });

  it("plafond en mémoire : arrêt propre avec rapport partiel (mode normal)", async () => {
    const r = await executerRepetition({ ...OPTIONS, plafondUsd: 0.4 }, deps());
    expect(r.total.plafond_atteint).toBe(true);
    expect(r.total.cout_usd).toBeLessThanOrEqual(0.4);
    expect(r.issue["issue"]).toBe("abandonne");
    expect(r.issue["code"]).toBe("plafond_atteint");
    expect(r.roles.some((x) => x.statut === "non_joue")).toBe(true);
    expect(r.roles[0]!.statut).toBe("ok");
  });

  it("plafond en mémoire : arrêt propre aussi en --tous-les-roles", async () => {
    const r = await executerRepetition({ ...OPTIONS, tousLesRoles: true, plafondUsd: 0.4 }, deps());
    expect(r.total.plafond_atteint).toBe(true);
    expect(r.total.cout_usd).toBeLessThanOrEqual(0.4);
    expect(r.issue["issue"]).toBe("arret_plafond");
    expect(r.roles.some((x) => x.statut === "non_joue")).toBe(true);
  });

  it("n'écrit rien d'autre que le rapport : sortie sur stdout et dans le fichier demandé", async () => {
    const ecrits: Array<[string, string]> = [];
    let stdout = "";
    const code = await main(
      ["--simuler", "--sans-reseau", "--sortie", "repetition-mon-rapport.json"],
      {
        ...deps(),
        ecrireFichier: (c, s) => void ecrits.push([c, s]),
        ecrireStdout: (s) => void (stdout += s),
      },
    );
    expect(code).toBe(0);
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]![0]).toBe("repetition-mon-rapport.json");
    expect(JSON.parse(ecrits[0]![1])).toMatchObject({ version: 1, simule: true });
    expect(stdout).toBe(ecrits[0]![1]);
  });

  it("nom de fichier par défaut : repetition-<date>T<heure>.json", async () => {
    const ecrits: string[] = [];
    await main(["--simuler"], {
      ...deps(),
      ecrireFichier: (c) => void ecrits.push(c),
      ecrireStdout: () => undefined,
    });
    expect(ecrits).toEqual([expect.stringMatching(/^repetition-2026-12-21T\d{6}\.json$/)]);
  });

  it("rend les interrupteurs de la chaîne dans l'état où il les a trouvés", async () => {
    expect(process.env["CONTENT_CHAINE_EDITORIALE"]).toBeUndefined();
    await executerRepetition(OPTIONS, deps());
    expect(process.env["CONTENT_CHAINE_EDITORIALE"]).toBeUndefined();
    expect(process.env["CONTENT_CHAINE_ROLE_STRATEG"]).toBeUndefined();
  });
});

describe("répétition de la chaîne : refus de démarrer", () => {
  it("refuse une DATABASE_URL de prod, sans aucun appel au modèle", async () => {
    const appelBase = vi.fn();
    await expect(
      executerRepetition(OPTIONS, {
        env: { ...ENV_STUB, DATABASE_URL: "postgresql://u:p@db.axion-ia.com:5432/prod" },
        appelBase,
      }),
    ).rejects.toThrow(RefusDemarrage);
    expect(appelBase).not.toHaveBeenCalled();
  });

  it("refuse une URL qui cite stub.invalid sans en être l'hôte", () => {
    const raisons = verifierEnvironnement(
      { ...ENV_STUB, DATABASE_URL: "postgresql://u:p@prod.example.com:5432/stub.invalid" },
      { simuler: true },
    );
    expect(raisons.join(" ")).toContain("DATABASE_URL");
  });

  it("refuse REDIS_URL absente ou de prod", () => {
    expect(
      verifierEnvironnement({ DATABASE_URL: ENV_STUB.DATABASE_URL }, { simuler: true }).join(" "),
    ).toContain("REDIS_URL");
    expect(
      verifierEnvironnement(
        { ...ENV_STUB, REDIS_URL: "redis://10.0.0.5:6379" },
        { simuler: true },
      ).join(" "),
    ).toContain("REDIS_URL");
  });

  it("exige ANTHROPIC_API_KEY hors --simuler seulement", () => {
    expect(verifierEnvironnement(ENV_STUB, { simuler: false }).join(" ")).toContain(
      "ANTHROPIC_API_KEY",
    );
    expect(verifierEnvironnement(ENV_STUB, { simuler: true })).toEqual([]);
    expect(
      verifierEnvironnement({ ...ENV_STUB, ANTHROPIC_API_KEY: "sk-ant-x" }, { simuler: false }),
    ).toEqual([]);
  });

  it("main rend 1 et n'écrit aucun fichier en cas de refus", async () => {
    const ecrits: string[] = [];
    const code = await main(["--simuler"], {
      env: { DATABASE_URL: "postgresql://u:p@prod:5432/x", REDIS_URL: ENV_STUB.REDIS_URL },
      ecrireFichier: (c) => void ecrits.push(c),
    });
    expect(code).toBe(1);
    expect(ecrits).toEqual([]);
  });
});

describe("répétition de la chaîne : arguments et titre", () => {
  it("lit toutes les options", () => {
    expect(
      lireArguments([
        "--titre",
        "E01",
        "--tous-les-roles",
        "--plafond",
        "1.5",
        "--sortie",
        "repetition-x.json",
        "--sans-reseau",
        "--simuler",
      ]),
    ).toEqual({
      titre: "E01",
      tousLesRoles: true,
      plafondUsd: 1.5,
      sortie: "repetition-x.json",
      sansReseau: true,
      simuler: true,
    });
  });

  it("défaut : plafond 3 $, rien d'allumé ; refuse une option inconnue ou un plafond absurde", () => {
    expect(lireArguments([])).toEqual({
      tousLesRoles: false,
      plafondUsd: 3,
      sansReseau: false,
      simuler: false,
    });
    expect(() => lireArguments(["--oups"])).toThrow(RefusDemarrage);
    expect(() => lireArguments(["--plafond", "0"])).toThrow(RefusDemarrage);
    expect(() => lireArguments(["--titre"])).toThrow(RefusDemarrage);
  });

  it("trouve un sujet par id ou par morceau de question, et refuse l'inconnu", () => {
    const premier = trouverSujet(undefined);
    expect(trouverSujet(premier.id)).toBe(premier);
    expect(trouverSujet(premier.id.toLowerCase())).toBe(premier);
    expect(trouverSujet(premier.question)).toBe(premier);
    expect(() => trouverSujet("zzz titre qui n'existe pas zzz")).toThrow(RefusDemarrage);
  });

  it("le besoin a la forme de la production (origine plan, pas de note de terrain)", () => {
    const s = trouverSujet(undefined);
    const b = besoinRepetition(s, "c1");
    expect(b.strateg.besoin).toMatchObject({
      question: s.question,
      origine: "plan-editorial",
      reference: `plan365:v1:${s.id}`,
    });
    expect(b.strateg.noteTerrain).toBeNull();
    expect(b.strateg.contextePlan?.motCle).toBe(s.motCle);
  });
});

describe("répétition de la chaîne : fidélité à la production", () => {
  it("le besoin est identique à celui de `besoinDepuisSujetPlan365` (hors tâche et situations)", async () => {
    vi.doMock("@/lib/prisma", () => ({ prisma: {} }));
    vi.resetModules();
    const { besoinDepuisSujetPlan365 } =
      await import("@/server/content-gen/chaine/branchement/adaptateurs");
    const { PLAN_COMPLET } = await import("@/server/content-gen/plan-365/plan-complet");
    const { besoinRepetition: copie } = await import("../repetition-chaine");
    for (const s of PLAN_COMPLET.slice(0, 400)) {
      const vrai = besoinDepuisSujetPlan365(s, "c");
      const mien = copie(s, "c");
      expect(mien.sujetSensible).toBe(vrai.sujetSensible);
      expect(mien.strateg.besoin).toEqual(vrai.strateg.besoin);
      const { situations: _s, ...contexteVrai } = vrai.strateg.contextePlan!;
      expect(mien.strateg.contextePlan).toEqual(contexteVrai);
    }
    vi.doUnmock("@/lib/prisma");
  });

  it("la table de tarifs copiée donne les mêmes montants que `estimerCoutMax`", () => {
    for (const [modele, t] of Object.entries(TARIFS_USD_PAR_MILLION)) {
      const sortie = estimerCoutMax(modele, { system: "", user: "", maxTokens: 1_000_000 });
      const entree = estimerCoutMax(modele, {
        system: "",
        user: "x".repeat(3_000_000),
        maxTokens: 0,
      });
      expect(sortie).toBeCloseTo(t.sortie, 6);
      expect(entree).toBeCloseTo(t.entree, 6);
    }
  });

  it("l'appel réel envoie la requête de la production et ne laisse pas fuiter la clé", async () => {
    const corps: unknown[] = [];
    let entetes: Record<string, string> = {};
    const fetchFaux = vi.fn(async (_url: unknown, init?: RequestInit) => {
      corps.push(JSON.parse(String(init?.body)));
      entetes = init?.headers as Record<string, string>;
      return new Response(
        JSON.stringify({
          content: [{ type: "text", text: "{}" }],
          stop_reason: "end_turn",
          usage: {
            input_tokens: 1000,
            output_tokens: 500,
            server_tool_use: { web_search_requests: 2 },
          },
        }),
        { status: 200 },
      );
    });
    const appel = creerAppelReel(
      { ANTHROPIC_API_KEY: "sk-ant-secret-123456" },
      fetchFaux as unknown as typeof fetch,
    );
    const r = await appel({
      role: "strateg",
      modele: "claude-opus-5-5",
      system: "s",
      user: "u",
      maxTokens: 100,
      outils: ["web_search"],
      maxRecherches: 3,
    });
    expect(corps[0]).toMatchObject({
      model: "claude-opus-5-5",
      max_tokens: 100,
      output_config: { effort: "low" },
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }],
    });
    expect(entetes["x-api-key"]).toBe("sk-ant-secret-123456");
    // 1000 × 4 $/M + 500 × 20 $/M + 2 recherches × 0,01 $
    expect(r.coutUsd).toBeCloseTo(0.004 + 0.01 + 0.02, 6);
    expect(r.stopReason).toBe("end_turn");
  });

  it("l'appel réel refuse sans clé, avant toute requête", async () => {
    const fetchFaux = vi.fn();
    const appel = creerAppelReel({}, fetchFaux as unknown as typeof fetch);
    await expect(
      appel({
        role: "editeur",
        modele: "claude-sonnet-5-5",
        system: "s",
        user: "u",
        maxTokens: 10,
      }),
    ).rejects.toThrow(/ANTHROPIC_API_KEY/);
    expect(fetchFaux).not.toHaveBeenCalled();
  });

  it("l'article d'exemple respecte les contrats des rôles (sans problème de contrat)", async () => {
    const r = await executerRepetition({ ...OPTIONS, tousLesRoles: true }, deps());
    const redacteur = r.roles.find((x) => x.role === "redacteur")!;
    expect(redacteur.notes).toEqual([]);
    expect(articleExemple({ question: "q ?", motCle: "mot clé" }).faq).toEqual([]);
  });
});

describe("réservation du pire cas et garde-fous de sortie", () => {
  const requete = {
    role: "strateg" as RoleChaine,
    modele: "claude-opus-5-5",
    system: "s",
    user: "u",
    maxTokens: 1000,
  };

  it("un appel qui lève reste compté au pire cas ; l'appel suivant est refusé", async () => {
    const pire = estimerCoutMax(requete.modele, requete as never);
    const enr = creerEnregistreur(async () => {
      throw new Error("délai 300 s");
    }, pire * 1.5);
    await expect(enr.appel(requete as never)).rejects.toThrow("délai");
    expect(enr.cumulUsd()).toBeCloseTo(pire, 6);
    await expect(enr.appel(requete as never)).rejects.toThrow(/Plafond/);
    expect(enr.plafondAtteint()).toBe(true);
    expect(enr.appels[0]!.cout_usd).toBeCloseTo(pire, 6);
    expect(enr.appels[0]!.erreur).toMatch(/compté au maximum/);
  });

  it("rapport complet : faux modèle qui lève, plafond 0,4 → coût compté et refus suivant", async () => {
    const r = await executerRepetition(
      { ...OPTIONS, tousLesRoles: true, plafondUsd: 0.4 },
      {
        ...deps(),
        appelBase: async () => {
          throw new Error("réseau");
        },
      },
    );
    expect(r.total.cout_usd).toBeGreaterThan(0);
    expect(r.total.cout_usd).toBeLessThanOrEqual(0.4);
    expect(r.total.plafond_atteint).toBe(true);
    expect(r.total.appels).toBe(1); // le 2e appel est refusé avant envoi
    expect(r.roles.find((x) => x.joue)!.cout_usd).toBeGreaterThan(0);
  });

  it("clé manquante : réservation rendue", async () => {
    const enr = creerEnregistreur(async () => {
      throw new CleManquanteError();
    }, 5);
    await expect(enr.appel(requete as never)).rejects.toThrow("manquante");
    expect(enr.cumulUsd()).toBe(0);
    expect(enr.appels[0]!.cout_usd).toBe(0);
  });

  it("--sortie : nom, dossier courant et fichier existant", () => {
    expect(() => lireArguments(["--sortie", "rapport.json"])).toThrow(/repetition-/);
    expect(() => lireArguments(["--sortie", "package.json"])).toThrow(RefusDemarrage);
    expect(() => lireArguments(["--sortie", "repetition-x.tsx"])).toThrow(/repetition-/);
    expect(() => lireArguments(["--sortie", "../../repetition-x.json"])).toThrow(/dossier courant/);
    expect(() => lireArguments(["--sortie", join(tmpdir(), "repetition-x.json")])).toThrow(
      /dossier courant/,
    );
    expect(lireArguments(["--sortie", "repetition-nouveau-xyz.json"]).sortie).toBe(
      "repetition-nouveau-xyz.json",
    );
  });

  it("--sortie : un vrai fichier existant est refusé", () => {
    const nom = `repetition-test-${Math.random().toString(36).slice(2)}.json`;
    writeFileSync(nom, "{}");
    try {
      expect(() => lireArguments(["--sortie", nom])).toThrow(/existe/);
    } finally {
      rmSync(nom, { force: true });
    }
  });

  it("main : écriture en « wx », un fichier apparu entre-temps n'est pas écrasé, rapport sur stdout", async () => {
    const nom = `repetition-test-${Math.random().toString(36).slice(2)}.json`;
    const sorties: string[] = [];
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const code = await main(["--simuler", "--sans-reseau", "--sortie", nom], {
        ...deps(),
        ecrireStdout: (s) => void sorties.push(s),
        // le fichier apparaît après la lecture des arguments, avant l'écriture
        maintenant: () => {
          if (!existsSync(nom)) writeFileSync(nom, "ORIGINAL");
          return MAINTENANT;
        },
      });
      expect(code).toBe(1);
      expect(readFileSync(nom, "utf8")).toBe("ORIGINAL");
      expect(sorties.join("")).toContain('"version": 1');
      expect(stderr).toHaveBeenCalled();
    } finally {
      stderr.mockRestore();
      rmSync(nom, { force: true });
    }
  });

  it("main : écrit un nouveau fichier et le rapport sur stdout", async () => {
    const dossier = mkdtempSync(join(tmpdir(), "rep-"));
    const sorties: string[] = [];
    const ecrits: string[] = [];
    try {
      const code = await main(["--simuler", "--sans-reseau"], {
        ...deps(),
        ecrireStdout: (s) => void sorties.push(s),
        ecrireFichier: (c, s) => void ecrits.push(c, s),
      });
      expect(code).toBe(0);
      expect(ecrits[0]).toMatch(/^repetition-.*\.json$/);
      expect(sorties[0]).toBe(ecrits[1]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it("total.plafond_atteint : vrai aussi pour un arrêt plafond de CompteurCout", async () => {
    const r = await executerRepetition(
      { ...OPTIONS, tousLesRoles: true },
      {
        ...deps(),
        appelBase: async () => {
          throw new PlafondAtteintError("plafond du rôle", "strateg");
        },
      },
    );
    expect(r.issue.issue).toBe("arret_plafond");
    expect(r.total.plafond_atteint).toBe(true);
  });

  it("clé manquante : réservation rendue, « atteint » recalculé sans jamais retomber à faux", async () => {
    const enr = creerEnregistreur(
      async () => {
        throw new CleManquanteError();
      },
      estimerCoutMax("claude-opus-5-5", requete as never) || 1,
    );
    await expect(enr.appel(requete as never)).rejects.toThrow("manquante");
    expect(enr.cumulUsd()).toBe(0);
    expect(enr.plafondAtteint()).toBe(false);
  });

  it("masque la valeur exacte de ANTHROPIC_API_KEY, sans préfixe sk-ant-", async () => {
    const ancienne = process.env.ANTHROPIC_API_KEY;
    // Valeur factice simple : aucun motif de secret pour gitleaks.
    const fausseCle = "valeur-factice-de-test";
    process.env.ANTHROPIC_API_KEY = fausseCle;
    try {
      const m = await executerRepetition(OPTIONS, {
        ...deps(),
        appelBase: async () => {
          throw new Error(`boom ${fausseCle}`);
        },
      });
      expect(JSON.stringify(m)).not.toContain(fausseCle);
    } finally {
      if (ancienne === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = ancienne;
    }
  });

  it("stop_reason max_tokens signalé comme sortie tronquée, clé masquée", async () => {
    const r = await executerRepetition(OPTIONS, {
      ...deps(),
      appelBase: async () => ({ texte: "{", coutUsd: 0.01, sources: [], stopReason: "max_tokens" }),
    });
    const role = r.roles.find((x) => x.joue)!;
    expect(role.sortie_tronquee).toBe(true);
    expect(role.notes.join(" ")).toMatch(/SORTIE TRONQUÉE/);
    const m = await executerRepetition(OPTIONS, {
      ...deps(),
      appelBase: async () => {
        throw new Error("boom sk-ant-abc123");
      },
    });
    expect(JSON.stringify(m)).not.toContain("sk-ant-abc123");
  });
});
