import { describe, expect, it } from "vitest";
import { CONSIGNE_FORMULES_REFUSEES } from "../../brand/formules-refusees";
import { CONSIGNE_CONVICTION, guideConvictionActif } from "../../brand/guide-conviction";
import {
  CONSIGNE_PRESSE,
  MARQUEUR_GUIDE_CONVICTION,
  avecConsignes,
  blocConsignes,
  type ConsignesRedaction,
} from "./consignes-editoriales";
import { CompteurCout, type AppelModele } from "./commun";
import { PROMPT_REDACTEUR_SYSTEME, reecrireSections, redigerArticle } from "./redacteur";
import { critiquerArticle } from "./expert-critique";
import { strategeBrief } from "./strateg-brief";

const ALLUME: ConsignesRedaction = { conviction: true, registre: "direct" };
const ETEINT: ConsignesRedaction = { conviction: false, registre: "direct" };
const compte = (t: string, m: string) => t.split(m).length - 1;

describe("consignes éditoriales (LOT 2)", () => {
  it("bloc vide si conviction éteinte et registre direct", () => {
    expect(blocConsignes(ETEINT)).toBe("");
  });

  it("bloc = conviction + formules refusées quand allumé", () => {
    const b = blocConsignes(ALLUME);
    expect(b).toContain(CONSIGNE_CONVICTION);
    expect(b).toContain(CONSIGNE_FORMULES_REFUSEES);
  });

  it("registre presse sans conviction : formules refusées seules, sans guide", () => {
    const b = blocConsignes({ conviction: false, registre: "presse" });
    expect(b).toBe(`${CONSIGNE_FORMULES_REFUSEES}\n\n${CONSIGNE_PRESSE}`);
    expect(b).not.toContain(MARQUEUR_GUIDE_CONVICTION);
  });

  it("bloc presse : 3e personne, aucun concurrent, aucune citation, rien d'inventé", () => {
    expect(CONSIGNE_PRESSE).toMatch(/troisième personne/);
    expect(CONSIGNE_PRESSE).toMatch(/jamais « nous », « notre » ni « nos »/);
    expect(CONSIGNE_PRESSE).toMatch(/aucun concurrent/);
    expect(CONSIGNE_PRESSE).toMatch(/aucune parole de Williams/);
    expect(CONSIGNE_PRESSE).toMatch(/aucun journal/);
    expect(CONSIGNE_PRESSE).toMatch(/N'invente rien/);
    expect(blocConsignes({ conviction: true, registre: "direct" })).not.toContain(CONSIGNE_PRESSE);
  });

  it("sans consignes ou éteint : le system est identique octet pour octet", () => {
    expect(avecConsignes(PROMPT_REDACTEUR_SYSTEME)).toBe(PROMPT_REDACTEUR_SYSTEME);
    expect(avecConsignes(PROMPT_REDACTEUR_SYSTEME, ETEINT)).toBe(PROMPT_REDACTEUR_SYSTEME);
  });

  it("le marqueur n'apparaît qu'une fois, même appliqué deux fois", () => {
    const une = avecConsignes("base", ALLUME);
    const deux = avecConsignes(une, ALLUME);
    expect(deux).toBe(une);
    expect(compte(deux, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    const presse: ConsignesRedaction = { conviction: false, registre: "presse" };
    const p = avecConsignes("base", presse);
    expect(avecConsignes(p, presse)).toBe(p);
  });

  it("idempotence par partie : marqueur présent, formules refusées absentes → elles sont ajoutées", () => {
    const sys = `base\n\n${CONSIGNE_CONVICTION}`;
    const r = avecConsignes(sys, ALLUME);
    expect(r).toBe(`${sys}\n\n${CONSIGNE_FORMULES_REFUSEES}`);
    expect(compte(r, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(avecConsignes(r, ALLUME)).toBe(r);
  });

  it("l'interrupteur vaut exactement « true »", () => {
    expect(guideConvictionActif({ CONTENU_GUIDE_CONVICTION_V1: "true" })).toBe(true);
    for (const v of ["TRUE", "1", " true", "yes", "", undefined]) {
      expect(guideConvictionActif({ CONTENU_GUIDE_CONVICTION_V1: v })).toBe(false);
    }
  });
});

describe("rôles : le system reçoit les consignes une seule fois", () => {
  const capture = (reponse: string) => {
    const systems: string[] = [];
    const appel: AppelModele = (async (a: { system: string }) => {
      systems.push(a.system);
      return { texte: reponse, coutUsd: 0 };
    }) as unknown as AppelModele;
    return { appel, systems };
  };

  it("rédacteur : identique sans consignes ; marqueur unique en rédaction et en réécriture", async () => {
    const e = {
      brief: { questions: [], motCle: "mot" },
      structure: {
        h1: "t",
        planHn: [],
        liensInternes: [],
        faqPrevue: [],
        angleUnique: "a",
        lecteur: { profil: "pme", metier: "s" },
        fourchetteMots: { min: 0, max: 99999 },
      },
      faits: [],
      maintenant: new Date("2026-12-17T00:00:00Z"),
    } as never;
    const sans = capture("{}");
    await redigerArticle(e, sans.appel, new CompteurCout());
    expect(sans.systems[0]).toBe(PROMPT_REDACTEUR_SYSTEME);

    const avec = capture("{}");
    await redigerArticle(
      { ...(e as object), consignes: ALLUME } as never,
      avec.appel,
      new CompteurCout(),
    );
    expect(compte(avec.systems[0]!, MARQUEUR_GUIDE_CONVICTION)).toBe(1);

    const re = capture("{}");
    await reecrireSections(
      { ...(e as object), consignes: ALLUME } as never,
      { directAnswer: "", bodyHtml: "<h2>A</h2><p>x</p>", faq: [], h1DansSortieBrute: false },
      [{ section: 0, probleme: "p", attendu: "a" }],
      re.appel,
      new CompteurCout(),
    );
    expect(compte(re.systems[0]!, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(re.systems[0]).toContain("MODE RÉÉCRITURE CIBLÉE");
  });

  it("expert et stratège : consignes ajoutées seulement si fournies", async () => {
    const entreeExpert = {
      titre: "t",
      lecteur: { profil: "pme", metier: "services" },
      secteur: "services",
      directAnswer: "",
      bodyHtml: "",
      faq: [],
      types: [],
      gabarit: "guide",
    } as never;
    const a = capture("{}");
    await critiquerArticle(entreeExpert, a.appel, new CompteurCout());
    const b = capture("{}");
    await critiquerArticle(
      { ...(entreeExpert as object), consignes: ALLUME } as never,
      b.appel,
      new CompteurCout(),
    );
    expect(a.systems[0]).not.toContain(MARQUEUR_GUIDE_CONVICTION);
    expect(b.systems[0]).toBe(avecConsignes(a.systems[0]!, ALLUME));

    const entreeStrateg = (consignes?: ConsignesRedaction) =>
      ({
        besoin: { question: "q", reference: "plan n° 1", origine: "plan-editorial" },
        noteTerrain: "n".repeat(400),
        questionsConnues: [],
        urlCouvrante: () => null,
        pageProprietaire: () => null,
        ...(consignes ? { consignes } : {}),
      }) as never;
    const c = capture("{}");
    await strategeBrief(entreeStrateg(), c.appel, new CompteurCout());
    const d = capture("{}");
    await strategeBrief(entreeStrateg(ALLUME), d.appel, new CompteurCout());
    expect(c.systems[0]).not.toContain(MARQUEUR_GUIDE_CONVICTION);
    expect(d.systems[0]).toBe(avecConsignes(c.systems[0]!, ALLUME));
    expect(compte(d.systems[0]!, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
  });
});
