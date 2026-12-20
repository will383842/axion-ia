import { describe, expect, it } from "vitest";
import {
  decoderEmb,
  detecterMemeSujet,
  encoderEmb,
  ENTITES_GENERIQUES,
  extraireEntites,
  extraireEntitesTitre,
  SEUILS_SUJET_ACTU,
  type SujetActu,
} from "../sujet-actualite";

/** Deux vecteurs unitaires de cosinus exactement `s`. */
function paire(s: number): [number[], number[]] {
  return [
    [1, 0],
    [s, Math.sqrt(1 - s * s)],
  ];
}

function sujet(id: string, titre: string, resume: string, emb: number[] | null): SujetActu {
  return {
    id,
    titreSource: titre,
    entites: extraireEntites(titre, resume),
    entitesTitre: extraireEntitesTitre(titre, resume),
    emb,
    source: "en_file",
  };
}

function cand(titre: string, resume: string, emb: number[] | null) {
  const { id: _id, source: _s, ...reste } = sujet("c", titre, resume, emb);
  return reste;
}

describe("extraireEntites", () => {
  it("garde les suites de mots à majuscule et leur liaison (BMW i Ventures)", () => {
    const e = extraireEntites("Funding round led by BMW i Ventures for Listen Labs", "");
    expect(e).toContain("bmw i ventures");
    expect(e).toContain("listen labs");
  });

  it("garde CamelCase et jetons alphanumériques (GPT-5)", () => {
    const e = extraireEntites("Teams now test AlphaFold and gpt-5 in production", "");
    expect(e).toContain("alphafold");
    expect(e).toContain("gpt-5");
  });

  it("exclut les entités génériques", () => {
    expect(
      extraireEntites("Today OpenAI and Google ship Gemini beside Copilot and AWS", ""),
    ).toEqual([]);
    expect(ENTITES_GENERIQUES.has("openai")).toBe(true);
  });

  it("ignore la majuscule de début de phrase", () => {
    expect(extraireEntites("Quick tips for the team", "")).toEqual([]);
    expect(extraireEntites("Comment bien choisir. Voici nos conseils", "")).toEqual([]);
  });

  it("retient un nom de début de phrase corroboré ailleurs, et retire Inc / 's", () => {
    const e = extraireEntites(
      "Sevii launches autonomous agents",
      "Analysts say Sevii Inc. is early, and Sevii's tool works.",
    );
    expect(e).toContain("sevii");
  });

  it("ignore un mot d'ouverture collé à un nom (Selon Sevii, Annonce de Sevii)", () => {
    expect(extraireEntites("Selon Sevii, les agents protègent", "")).toEqual(["sevii"]);
    expect(extraireEntites("Annonce de Sevii pour les équipes", "")).toEqual(["sevii"]);
  });

  it("ignore les majuscules d'un titre en Title Case", () => {
    expect(extraireEntites("How Small Teams Can Use Better Tools Every Day", "")).toEqual([]);
  });
});

describe("encoder / décoder", () => {
  it("fait l'aller-retour en Float32", () => {
    const v = [0.5, -0.25, 1];
    expect(decoderEmb(encoderEmb(v))).toEqual(v);
    expect(decoderEmb("")).toBeNull();
    expect(decoderEmb(null)).toBeNull();
  });
});

describe("detecterMemeSujet", () => {
  const T1 = "Sevii launches autonomous AI agents for cyber defense";
  const R1 = "The startup said Sevii will ship in January.";
  const T2 = "Sevii unveils autonomous AI agents to defend networks";
  const R2 = "According to the release, Sevii targets security teams.";

  it("même acteur, cosinus 0,80 → meme_acteur", () => {
    const [a, b] = paire(0.8);
    const r = detecterMemeSujet(cand(T2, R2, b), [sujet("j1", T1, R1, a)]);
    expect(r?.regle).toBe("meme_acteur");
    expect(r?.degrade).toBe(false);
    expect(r?.avec.id).toBe("j1");
  });

  it("sans vecteur → secours_lexical dégradé", () => {
    const r = detecterMemeSujet(cand(T2, R2, null), [sujet("j1", T1, R1, null)]);
    expect(r?.regle).toBe("secours_lexical");
    expect(r?.degrade).toBe(true);
  });

  it("angle distinct (Listen Labs vs DXC) → pas doublon sous R1", () => {
    const [a, b] = paire(0.8);
    const x = sujet("j1", "AWS Quick helps Listen Labs analyse customer interviews", "", a);
    const r = detecterMemeSujet(cand("AWS Quick helps DXC modernise legacy systems", "", b), [x]);
    expect(r).toBeNull();
  });

  it("sans entité propre : 0,78 passe, 0,87 écarté", () => {
    const t = "how small teams adopt automation to save time";
    const [a1, b1] = paire(0.78);
    expect(detecterMemeSujet(cand(t, "", b1), [sujet("j", t, "", a1)])).toBeNull();
    const [a2, b2] = paire(0.87);
    expect(detecterMemeSujet(cand(t, "", b2), [sujet("j", t, "", a2)])?.regle).toBe("meme_annonce");
  });

  it("3e actu du même acteur → saturation_acteur ; la 2e passe", () => {
    const mk = (id: string, t: string) => sujet(id, t, "The firm Zentrik confirmed it.", [1, 0]);
    const autre = [0, 1];
    const c = cand("Zentrik opens new office in Lyon", "The firm Zentrik confirmed it.", autre);
    expect(detecterMemeSujet(c, [mk("a", "Zentrik raises funding for growth")])).toBeNull();
    const r = detecterMemeSujet(c, [
      mk("a", "Zentrik raises funding for growth"),
      mk("b", "Zentrik hires a new director of sales"),
    ]);
    expect(r?.regle).toBe("saturation_acteur");
  });

  it("entités génériques seules (OpenAI vs OpenAI, 0,70) → pas doublon", () => {
    const [a, b] = paire(0.7);
    const x = sujet("j", "OpenAI ships a pricing update", "", a);
    expect(detecterMemeSujet(cand("OpenAI adds a new voice mode", "", b), [x])).toBeNull();
  });

  it("FR contre EN, cosinus 0,88 sans mot commun → meme_annonce", () => {
    const [a, b] = paire(0.88);
    const r = detecterMemeSujet(cand("Rachat de la jeune pousse par un géant du logiciel", "", b), [
      sujet("j", "Software giant acquires startup", "", a),
    ]);
    expect(r?.regle).toBe("meme_annonce");
  });

  it("bornes 0,7499 / 0,75 (R2) et 0,8499 / 0,85 (R1)", () => {
    const t1 = "Zentrik launches payroll assistant for small firms";
    const t2 = "Zentrik unveils payroll assistant for small firms";
    const ids = (s: number) => {
      const [a, b] = paire(s);
      const r = "The firm Zentrik confirmed it.";
      return detecterMemeSujet(cand(t2, r, b), [sujet("j", t1, r, a)])?.regle ?? null;
    };
    expect(SEUILS_SUJET_ACTU.COS_MEME_ACTEUR).toBe(0.75);
    expect(ids(0.7499)).toBeNull();
    expect(ids(0.75)).toBe("meme_acteur");
    expect(ids(0.8499)).toBe("meme_acteur");
    expect(ids(0.85)).toBe("meme_annonce");
  });
});
