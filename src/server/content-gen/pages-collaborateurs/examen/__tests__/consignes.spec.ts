import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import {
  CODES_GARDE,
  CODES_RAISONS,
  estCodeRaison,
  phraseDeRaison,
} from "@/server/equipe/examen/libelles";
import { construireConsigneRedaction, type FicheConsigne } from "../../consigne";
import { controlerSection } from "../../controles";
import { questionsEnvoyeesAuModele } from "../../questions-envoyees";
import {
  CODES_ARBITRE,
  CODES_GEO_CODE,
  CODES_GEO_MODELE,
  CODES_IMAGE_CODE,
  CODES_IMAGE_MODELE,
  CODES_REPRISE,
  CODES_SEO_CODE,
  CODES_SEO_MODELE,
  PHRASES_REPRISE,
  TOUS_LES_CODES,
  codeRepriseDe,
  decisionPermise,
  lireReponseArbitre,
  lireReponseSpecialiste,
  recopieTropLaPage,
  type ReponseArbitre,
  schemaArbitre,
  schemaImage,
  schemaSpecialiste,
} from "../codes";
import {
  CONSIGNE_ARBITRE,
  CONSIGNE_GEO,
  CONSIGNE_IMAGE,
  CONSIGNE_SEO,
  MODELE_ARBITRE,
  construireConsigneGeo,
  construireConsigneReprise,
  construireConsigneSeo,
} from "../consignes";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const camille: FicheConsigne = {
  genre: "collaboratrice",
  ville: "Lyon",
  departementCode: "69",
  afficherVille: true,
};
const IDS = questionsEnvoyeesAuModele().map((q) => q.id);

describe("consignes figées (versions pc-examen-*-v1)", () => {
  it("les quatre textes sont égaux aux chaînes figées", () => {
    expect(sha(CONSIGNE_SEO)).toBe(
      "84d679beacd1c2b8b1d766763d61eb5cd334ca9b17d11f93f42349db50b355c6",
    );
    expect(sha(CONSIGNE_GEO)).toBe(
      "1f65ef06afaf45394daa7e8a43ef02ed99979549c581fc66ddbff064905272c8",
    );
    expect(sha(CONSIGNE_IMAGE)).toBe(
      "ae4a5635971e4df6c69f2a5ede0679ac8f4d30d2d7dae866d934e8dcdccfa219",
    );
    expect(sha(CONSIGNE_ARBITRE)).toBe(
      "2e19804850a4921d67ff22d3c6513b2d074f32e8bc5024022a52668280446d07",
    );
  });

  it("les remplacements ne laissent aucune accolade", () => {
    const seo = construireConsigneSeo({
      lieu: "à Lyon",
      secteurs: ["Artisans du bâtiment", "Santé"],
    });
    expect(seo).toContain("Le lieu de la personne est : à Lyon.");
    expect(seo).toContain("Artisans du bâtiment, Santé");
    expect(seo).toContain("- seo_sujet_flou : ");
    expect(seo).not.toMatch(/\{[a-z]+\}/);
    expect(construireConsigneGeo("Camille")).not.toMatch(/\{[a-z]+\}/);
    expect(construireConsigneGeo("Camille")).toContain("« Pourquoi Camille a choisi");
  });

  it("l'arbitre est Opus 5.5 ; les autres consignes ne portent pas de lieu ni de prénom de la photo", () => {
    expect(MODELE_ARBITRE).toBe("claude-opus-5-5");
    expect(CONSIGNE_IMAGE).not.toMatch(/\{(lieu|prenom|secteurs)\}/);
  });
});

describe("pc-reprise-v1", () => {
  it("commence par le texte exact de pc-redaction-v1, puis le bloc de reprise", () => {
    const base = construireConsigneRedaction(camille);
    const t = construireConsigneReprise(camille, [
      { section: "presentation", codes: ["sujet_flou", "lieu_absent"] },
      { section: "chemin_ia", codes: ["jargon"] },
    ]);
    expect(t.startsWith(base)).toBe(true);
    const bloc = t.slice(base.length);
    expect(bloc).toBe(
      `\n\nCONSIGNES DE REPRISE (de la part d'Axion-IA.com)\nTu ne reprends QUE les sections listées ci-dessous. Toutes les règles qui précèdent restent absolues, en particulier : tu n'ajoutes aucun fait.\n<section id="presentation"> : ${PHRASES_REPRISE.sujet_flou} Si l'idée n'y est pas, tu peux citer une fois « à Lyon » dans cette section, naturellement.\n<section id="chemin_ia"> : ${PHRASES_REPRISE.jargon}`,
    );
  });

  it("15 codes de reprise, une phrase fixe chacun, aucune accolade hors {lieu}", () => {
    expect(CODES_REPRISE).toHaveLength(15);
    for (const c of CODES_REPRISE) {
      expect(PHRASES_REPRISE[c].length).toBeGreaterThan(10);
      expect(PHRASES_REPRISE[c].replace("{lieu}", "")).not.toMatch(/[{}]/);
    }
  });

  it("les sauts de ligne entre paragraphes ne déclenchent pas le code balise", () => {
    const c = controlerSection(
      "presentation",
      "Je suis Camille. J'aide les artisans à Lyon à mieux comprendre les outils d'intelligence artificielle. Je me forme chaque semaine.",
      "Je suis Camille. J'aide les artisans à Lyon à mieux comprendre les outils d'intelligence artificielle.\n\nJe me forme chaque semaine.",
      { max: 800, villePropre: "Lyon" },
    );
    expect(c).not.toContain("balise");
  });
});

describe("codes : listes fermées", () => {
  it("chaque code est unique, a une gravité, une cause et une explication", () => {
    const noms = TOUS_LES_CODES.map((c) => c.code);
    expect(new Set(noms).size).toBe(noms.length);
    for (const c of TOUS_LES_CODES) {
      expect(["gabarit", "majeur", "mineur"]).toContain(c.gravite);
      expect(c.explication.length).toBeGreaterThan(5);
      if (c.gravite === "gabarit") expect(c.reprise).toBeNull();
      if (c.reprise !== null) expect(CODES_REPRISE).toContain(c.reprise);
    }
    expect(
      [CODES_SEO_MODELE, CODES_GEO_MODELE, CODES_IMAGE_MODELE, CODES_ARBITRE].map((l) => l.length),
    ).toEqual([6, 6, 5, 5]);
    expect([CODES_SEO_CODE, CODES_GEO_CODE, CODES_IMAGE_CODE].map((l) => l.length)).toEqual([
      14, 6, 8,
    ]);
  });

  it("un code de spécialiste correspond au code de reprise du même nom sans préfixe", () => {
    for (const c of [...CODES_SEO_MODELE, ...CODES_GEO_MODELE]) {
      if (c.reprise !== null) expect(c.code.replace(/^(seo|geo)_/, "")).toBe(c.reprise);
    }
    expect(codeRepriseDe("seo_paragraphe_long")).toBe("paragraphe_long");
    expect(codeRepriseDe("geo_contradiction")).toBeNull();
    expect(codeRepriseDe("img_nettete")).toBeNull();
    expect(codeRepriseDe("n_importe_quoi")).toBeNull();
  });

  it("la contradiction va à la personne, la netteté à la photo, la non-indexation à l'indexation", () => {
    const cause = (n: string) => TOUS_LES_CODES.find((c) => c.code === n)?.cause;
    expect(cause("geo_contradiction")).toBe("personne");
    expect(cause("img_nettete")).toBe("photo");
    expect(cause("seo_non_indexable")).toBe("indexation");
    expect(cause("seo_titre_long")).toBe("gabarit");
  });
});

describe("lecture des réponses des modèles", () => {
  it("un code inconnu est ignoré et compté ; une section inconnue est ignorée ; la note est bornée", () => {
    const r = lireReponseSpecialiste(
      JSON.stringify({
        sections: {
          presentation: { note: 9, codes: ["seo_sujet_flou", "seo_inventé", "seo_sujet_flou"] },
          zzz: { note: 3, codes: ["seo_jargon"] },
        },
        page: { codes: ["geo_contradiction"] },
      }),
      "seo",
      IDS,
    );
    expect(r).toEqual({
      ok: true,
      sections: { presentation: { note: 5, codes: ["seo_sujet_flou"] } },
      page: { codes: [] },
      codesInconnus: 2,
    });
  });

  it("illisible ⇒ reponse_illisible", () => {
    expect(lireReponseSpecialiste("bonjour", "geo", IDS)).toEqual({
      ok: false,
      motif: "reponse_illisible",
    });
    expect(lireReponseSpecialiste('{"sections": 3}', "seo", IDS).ok).toBe(false);
    expect(lireReponseSpecialiste('{"page": {"codes": ["img_nettete"]}}', "image", []).ok).toBe(
      true,
    );
  });

  it("arbitre : plan borné à 4 sections et 3 codes, codes inconnus comptés", () => {
    const sections = IDS.slice(0, 6);
    const r = lireReponseArbitre(
      JSON.stringify({
        decision: "reprise",
        code: null,
        precision: "",
        reprise: [
          ...sections.map((s) => ({
            section: s,
            codes: ["jargon", "ton", "repetition", "pronom_flou"],
          })),
          { section: "inconnue", codes: ["jargon"] },
          { section: sections[0], codes: ["jargon"] },
        ],
      }),
      sections,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.reponse.reprise).toHaveLength(4);
    expect(r.reponse.reprise[0]?.codes).toEqual(["jargon", "ton", "repetition"]);
  });

  it("arbitre : code hors liste ⇒ null et compté ; précision coupée à 300 ; décision inconnue ⇒ illisible", () => {
    const r = lireReponseArbitre(
      JSON.stringify({
        decision: "durcit",
        code: "arb_xx",
        precision: "a ".repeat(400),
        reprise: [],
      }),
      IDS,
    );
    expect(r.ok && r.reponse.code).toBeNull();
    expect(r.ok && r.reponse.precision.length).toBeLessThanOrEqual(300);
    expect(r.ok && r.codesInconnus).toBe(1);
    expect(lireReponseArbitre('{"decision":"publie"}', IDS).ok).toBe(false);
  });

  it("une précision qui recopie plus de 12 mots de suite de la page est vidée", () => {
    const page =
      "Je forme les artisans du bâtiment de la région lyonnaise aux outils numériques depuis trois ans et je continue.";
    const copie =
      "Je forme les artisans du bâtiment de la région lyonnaise aux outils numériques depuis trois ans";
    expect(recopieTropLaPage(copie, [page])).toBe(true);
    expect(
      recopieTropLaPage("Je forme les artisans du bâtiment de la région lyonnaise", [page]),
    ).toBe(false);
    const r = lireReponseArbitre(
      JSON.stringify({ decision: "durcit", code: "arb_ton", precision: copie, reprise: [] }),
      IDS,
      [page],
    );
    expect(r.ok && r.reponse.precision).toBe("");
  });

  it("l'arbitre « confirme » alors que le code a dit a_refaire est ignoré", () => {
    const confirme = { decision: "confirme", code: null, precision: "", reprise: [] } as const;
    expect(
      decisionPermise(
        { ...confirme, reprise: [] },
        { verdictDuCode: "a_refaire", demande: "jugement" },
      ),
    ).toBeNull();
    expect(
      decisionPermise(
        { ...confirme, reprise: [] },
        { verdictDuCode: "a_juger", demande: "jugement" },
      ),
    ).not.toBeNull();
    const durcit = { decision: "durcit", code: null, precision: "", reprise: [] } as const;
    expect(
      decisionPermise(
        { ...durcit, reprise: [] },
        { verdictDuCode: "a_juger", demande: "jugement" },
      ),
    ).toBeNull();
    const plan: ReponseArbitre = {
      decision: "reprise",
      code: null,
      precision: "",
      reprise: [{ section: "presentation", codes: ["ton"] }],
    };
    expect(
      decisionPermise(plan, { verdictDuCode: "a_juger", demande: "plan_reprise" }),
    ).not.toBeNull();
    expect(decisionPermise(plan, { verdictDuCode: "a_juger", demande: "jugement" })).toBeNull();
    expect(
      decisionPermise(
        { ...confirme, reprise: [] },
        { verdictDuCode: "a_juger", demande: "plan_reprise" },
      ),
    ).toBeNull();
  });
});

describe("schémas de sortie structurée", () => {
  it("fermés : additionalProperties false partout, codes en énumération", () => {
    const s = JSON.stringify(schemaSpecialiste("seo", ["presentation", "chemin_ia"]));
    expect(s).not.toContain('"additionalProperties":true');
    expect(s).toContain('"seo_sujet_flou"');
    expect(s).not.toContain('"geo_pronom_flou"');
    expect(JSON.stringify(schemaImage())).toContain('"img_lumiere"');
    const a = schemaArbitre(["presentation"]) as { properties: { decision: { enum: string[] } } };
    expect(a.properties.decision.enum).toEqual(["confirme", "durcit", "reprise"]);
    expect(JSON.stringify(a)).toContain('"arb_autre"');
  });
});

describe("libellés pour Will (src/server/equipe/examen/libelles.ts)", () => {
  it("une phrase par code de chaque liste, et seulement elles", () => {
    const attendus = new Set([...TOUS_LES_CODES.map((c) => c.code), ...CODES_GARDE]);
    expect(new Set(CODES_RAISONS)).toEqual(attendus);
  });

  it("phrases de la conception, mot pour mot", () => {
    expect(phraseDeRaison("seo_sujet_flou", "Présentation")).toBe(
      "Présentation : la première phrase ne dit pas clairement de quoi parle la section.",
    );
    expect(phraseDeRaison("seo_paragraphe_long", "Présentation")).toBe(
      "Présentation : un paragraphe dépasse 40 mots (charte).",
    );
    expect(phraseDeRaison("geo_debut_sans_reponse", "Pourquoi Axion-IA.com")).toBe(
      "Pourquoi Axion-IA.com : la réponse à la question n'arrive pas dès la première phrase.",
    );
    expect(phraseDeRaison("geo_contradiction")).toBe(
      "Deux sections se contredisent : à vérifier avec la personne.",
    );
    expect(phraseDeRaison("img_nettete")).toBe("La photo est floue ou trop petite.");
    expect(phraseDeRaison("img_plusieurs_personnes")).toBe("La photo montre plusieurs personnes.");
    expect(phraseDeRaison("seo_titre_long")).toBe(
      "Le titre de la page dépasse 60 caractères (à corriger dans le code du site, pas dans la page).",
    );
    expect(phraseDeRaison("consentement_image")).toBe(
      "Le consentement à l'image n'est pas enregistré.",
    );
    expect(phraseDeRaison("photo_a_valider")).toBe(
      "La photo n'est pas encore validée : « Valider et mettre en ligne » la valide en même temps.",
    );
    expect(phraseDeRaison("refus_page")).toBe("La personne a dit ne pas souhaiter de page.");
    expect(phraseDeRaison("retrait_effacement")).toBe("Un retrait ou un effacement est demandé.");
    expect(phraseDeRaison("siren")).toBe("Un numéro SIREN ou SIRET apparaît dans la page.");
    expect(phraseDeRaison("coordonnee")).toBe(
      "Une coordonnée apparaît dans la page : e-mail ou téléphone (sur un ancien examen, ce peut être un lien, LinkedIn, Instagram ou Facebook).",
    );
    expect(phraseDeRaison("mot_interdit")).toBe(
      "Un mot interdit par la charte apparaît dans la page.",
    );
    expect(phraseDeRaison("accord_publication")).toBe(
      "L'accord de publication v2 n'est pas enregistré.",
    );
    expect(phraseDeRaison("seo_paragraphe_long")).toBe(
      "Une section : un paragraphe dépasse 40 mots (charte).",
    );
    expect(phraseDeRaison("code_inconnu")).toBeNull();
    expect(estCodeRaison("siren")).toBe(true);
  });

  it("chaque phrase passe formulesInterdites et la garde A10, sans accolade restante", () => {
    for (const code of CODES_RAISONS) {
      const p = phraseDeRaison(code, "Présentation") as string;
      expect(p, code).not.toMatch(/[{}]/);
      expect(formulesInterdites(p), code).toEqual([]);
      // La « garde A10 » (profil public) interdit « à corriger » aux collaborateurs ; la console de Will
      // (profil privé) l'emploie pour les défauts du gabarit, comme la conception l'écrit.
      const publics = motsInterdits(p, "public").filter((m) => !/corriger/i.test(m));
      expect(publics, code).toEqual([]);
      expect(motsInterdits(p, "prive"), code).toEqual([]);
    }
  });

  it("aucune phrase ne contient « IA » au sens « écrit par »", () => {
    for (const code of CODES_RAISONS) {
      const p = phraseDeRaison(code, "Présentation") as string;
      expect(p, code).not.toMatch(
        /\bIA\b|intelligence artificielle|g[ée]n[ée]r[ée]e? par|r[ée]dig[ée]e? par/i,
      );
    }
  });
});
