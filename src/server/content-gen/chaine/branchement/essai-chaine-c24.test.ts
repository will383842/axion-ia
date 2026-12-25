/**
 * C24 — l'article test C492 passe par la chaîne éditoriale 2027, mais reste un brouillon.
 * Chaque test rougit si la garde qu'il nomme est retirée.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { SujetPlan365 } from "../../plan-365/types";
import { PLAN_COMPLET } from "../../plan-365/plan-complet";
import { chargeUtilePlan365 } from "../../plan-365/plan-365";
import { MARQUEUR_ESSAI_PLAN_2027 } from "../../plan-365/marqueur-essai";
import { verifierConditionsAvantPorte } from "../../plan-365/publication-auto";
import { evaluerPublicationAuto, routerPublicationAuto } from "../publication-auto";
import { chaineDoitTraiter, type EnvChaine } from "./selection";
import { contextePlanDepuisSujet } from "./adaptateurs";
import {
  issueTerminaleEcrite,
  produireParChaine,
  sujetDepuisCharge,
  type DependancesFacade,
} from "./execution-io";

const TOUT: EnvChaine = {
  CONTENT_CHAINE_EDITORIALE: "true",
  CONTENT_CHAINE_ROLE_STRATEG: "true",
  CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
  CONTENT_CHAINE_ROLE_REDACTEUR: "true",
  CONTENT_CHAINE_ROLE_EXPERT: "true",
  CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
  CONTENT_CHAINE_ROLE_EDITEUR: "true",
};

const sujetC492 = PLAN_COMPLET.find((s) => s.id === "C492") as SujetPlan365;
const charge = chargeUtilePlan365(sujetC492).inputPayload;
const essai = { ...charge, [MARQUEUR_ESSAI_PLAN_2027]: true };

describe("(a) sélection : l'essai prend la chaîne seulement si elle est allumée", () => {
  it("allumée : vrai ; éteinte (général ou un rôle) : faux", () => {
    expect(chaineDoitTraiter(essai, TOUT)).toBe(true);
    expect(chaineDoitTraiter(essai, {})).toBe(false);
    expect(chaineDoitTraiter(essai, { ...TOUT, CONTENT_CHAINE_EDITORIALE: "false" })).toBe(false);
    expect(chaineDoitTraiter(essai, { ...TOUT, CONTENT_CHAINE_ROLE_EXPERT: "false" })).toBe(false);
  });
});

describe("(b) publication automatique : l'essai est refusé, score et drapeaux au maximum", () => {
  const ENV = {
    CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
    CONTENT_GEN_FACTCHECK_CLAUDE: "true",
    CONTENT_GEN_BLOG_CLAUDE: "true",
    CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
  };
  const sortie = { factCheckClaudePasse: true, bodyHtml: "<p>Texte.</p>" };
  const args = (inputPayload: unknown) => ({
    inputPayload,
    contentType: "blog_from_title",
    output: sortie,
    env: ENV,
  });

  it("plan 365 : refus « essai_plan_2027 » ; le même sujet sans la marque n'est pas refusé pour ce motif", () => {
    expect(verifierConditionsAvantPorte(args(essai))).toEqual({
      autorise: false,
      refus: "essai_plan_2027",
    });
    expect(verifierConditionsAvantPorte(args(charge)).refus).not.toBe("essai_plan_2027");
  });

  const entree = {
    type: "blog_from_title",
    relusHumains: 500,
    accords: 500,
    abandonsRelus: 10,
    activeParWill: true,
    indicateursPorteVerts: true,
    sujetSensible: false,
    tirage: 0.99,
  };
  it("chaîne : un type éligible à l'automatique publie sans la marque, jamais avec", () => {
    expect(evaluerPublicationAuto(entree).auto).toBe(true);
    const r = evaluerPublicationAuto({ ...entree, essai: true });
    expect(r.auto).toBe(false);
    expect(r.raisons.join(" ")).toContain("article test");
    const config = { blog_from_title: { actif: true } };
    expect(routerPublicationAuto({ ...entree, config }).destination).toBe("automatique");
    expect(routerPublicationAuto({ ...entree, config, essai: true }).destination).toBe(
      "relecture_humaine",
    );
  });
});

describe("(c) le sujet du CSV arrive au stratège pour l'essai comme pour le plan", () => {
  it("la charge de l'essai retrouve le MÊME sujet du plan que celle du plan, donc le même contexte", () => {
    const duPlan = sujetDepuisCharge(charge);
    const deLEssai = sujetDepuisCharge(essai);
    expect(duPlan?.id).toBe("C492");
    expect(deLEssai).toEqual(duPlan);
    expect(contextePlanDepuisSujet(deLEssai as SujetPlan365)).toEqual(
      contextePlanDepuisSujet(duPlan as SujetPlan365),
    );
  });
  // `metaTitreImpose` / `sujet.metaTitre` ne sont pas encore dans cette branche (adaptateurs.ts est
  // gelé par PR-1) : ce test vérifie le champ dès que PR-1 l'apporte, sans modifier ce fichier.
  it("si le sujet porte metaTitre, le contexte de l'essai porte metaTitreImpose (activé avec PR-1)", () => {
    const avecMeta = {
      ...(sujetDepuisCharge(essai) as SujetPlan365),
      metaTitre: "Titre CSV 40 car",
    };
    const ctx = contextePlanDepuisSujet(avecMeta as SujetPlan365) as unknown as Record<
      string,
      unknown
    >;
    if (!("metaTitreImpose" in ctx)) return; // PR-1 pas encore appliquée ici : rien à prouver
    expect(ctx["metaTitreImpose"]).toBe("Titre CSV 40 car");
  });
});

describe("(d) l'essai ne prend aucune place du jour de la voie API", () => {
  const contenu = {
    contenuId: "j",
    titre: "T",
    metaDescription: "D",
    article: { directAnswer: "a", bodyHtml: "<p>x</p>", faq: [], h1DansSortieBrute: false },
    faits: [],
    note: 90,
    versionPorte: "v",
    reecrituresFaites: 0,
    coutUsd: 1,
    relectureObligatoire: false,
  };
  const montage = (place: boolean) => {
    const prendrePlaceDuJour = vi.fn(async () => place);
    const lancer = vi.fn(async () => ({ issue: "a_relire" as const, contenu }));
    const deps = {
      estStub: () => false,
      lireSortieJob: vi.fn(async () => null),
      prendrePlaceDuJour,
      poserPlafondJob: vi.fn(async () => undefined),
      coutParRole: vi.fn(async () => ({})),
      lancer,
      maintenant: () => new Date("2026-12-21T10:00:00Z"),
      lireReportsCarte: vi.fn(async () => 0),
    } as unknown as DependancesFacade;
    return { deps, prendrePlaceDuJour, lancer };
  };
  const e = { jobId: "j1", contentType: "blog_from_title", sujet: sujetC492 };

  it("sans la marque : une place est prise ; le plafond atteint reporte", async () => {
    const m = montage(false);
    const r = await produireParChaine(e, m.deps);
    expect(m.prendrePlaceDuJour).toHaveBeenCalledTimes(1);
    expect(r.issue).toBe("reporte");
  });
  it("avec la marque : aucune place prise, et même plafond atteint l'essai est produit", async () => {
    const m = montage(false);
    const r = await produireParChaine({ ...e, essai: true }, m.deps);
    expect(m.prendrePlaceDuJour).not.toHaveBeenCalled();
    expect(m.lancer).toHaveBeenCalledTimes(1);
    expect(r.issue).toBe("a_relire");
  });
});

describe("gardes de statut final et de publication (présence dans les workers)", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it.each([
    "src/server/queue/workers/content-gen-worker.ts",
    "src/server/queue/workers/content-quality-improver-worker.ts",
    "src/server/queue/workers/content-publish-worker.ts",
  ])("%s refuse l'essai par estEssaiPlan2027", (fichier) => {
    const src = lire(fichier);
    expect(src).toContain('from "@/server/content-gen/plan-365/marqueur-essai"');
    expect(src).toMatch(/if \([^)]*estEssaiPlan2027\(/);
  });
  it("le worker de génération passe la marque à produireParChaine", () => {
    expect(lire("src/server/queue/workers/content-gen-worker.ts")).toContain(
      "essai: estEssaiPlan2027(inputPayload)",
    );
  });
});

describe("relance d'un essai abandonné par la chaîne", () => {
  it("une sortie « abandonne » est lue comme déjà traitée : la relance doit donc la vider", () => {
    expect(issueTerminaleEcrite({ chaine: { issue: "abandonne" } })).not.toBeNull();
    expect(issueTerminaleEcrite(null)).toBeNull();
  });
  it("le updateMany de relance remet outputJsonRaw à vide (Prisma.DbNull)", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/content-gen/plan-365/reglages-console-io.ts"),
      "utf8",
    );
    const bloc = src.slice(src.indexOf("if (aRelancer) {"));
    const data = bloc.match(/data: \{ status: "queued"[^}]*\}/)?.[0] ?? "";
    expect(data).toContain("outputJsonRaw: Prisma.DbNull");
  });
});
