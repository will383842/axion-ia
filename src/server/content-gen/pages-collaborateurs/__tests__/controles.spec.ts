import { describe, expect, it } from "vitest";
import { controlerSection, retenirSections, type CodeConstat } from "../controles";

const O =
  "Je suis conseillère dans le bâtiment depuis longtemps. Je présente Axion-IA.com aux dirigeants de ma région.";
const opts = { max: 800, villePropre: "Lyon" };
const c = (id: string, a: string, o = O, p = opts) => controlerSection(id, o, a, p);

describe("controlerSection : un cas par constat", () => {
  const cas: Array<[CodeConstat, () => CodeConstat[]]> = [
    ["vide", () => c("presentation", "   ")],
    ["trop_long", () => c("presentation", O + " " + O)],
    ["trop_court", () => c("presentation", "Je suis conseillère.")],
    ["chiffre_nouveau", () => c("presentation", O.replace("longtemps", "12 ans"))],
    ["prix", () => c("presentation", O + " Le prix est ouvert.")],
    ["coordonnee", () => c("presentation", O + " Écrivez à a@b.fr")],
    ["mot_interdit", () => c("presentation", O.replace("conseillère", "commerciale"))],
    ["tutoiement", () => c("presentation", O + " Tu sais que tes projets, tu les réussis.")],
    ["mention_ia", () => c("presentation", O + " Texte générée par IA.")],
    ["balise", () => c("presentation", O + " <b>x</b>")],
    ["question_interdite", () => c("terrain_phrase", "x")],
    ["section_inconnue", () => c("apport", "x")],
  ];
  for (const [code, f] of cas) {
    it(`${code}`, () => expect(f()).toContain(code));
  }

  it("« réseau » dans le texte de la personne conservé : pas de constat mot_interdit", () => {
    const o = O.replace("ma région", "mon réseau");
    expect(controlerSection("presentation", o, o, opts)).not.toContain("mot_interdit");
  });
  it("« 490 € » ⇒ prix", () => expect(c("presentation", O + " 490 €")).toContain("prix"));
  it("« générée par IA » ⇒ mention_ia", () =>
    expect(c("presentation", O + " Page générée par IA")).toContain("mention_ia"));
  it("Grenoble (siège) sur la fiche d'une autre ville : permis", () => {
    expect(c("presentation", O.replace("ma région", "Grenoble"))).not.toContain("mot_interdit");
  });
  it("Grenoble sur une fiche de Grenoble : permis", () => {
    expect(
      c("presentation", O.replace("ma région", "Grenoble"), O, {
        max: 800,
        villePropre: "Grenoble",
      }),
    ).not.toContain("mot_interdit");
  });
  it("un texte fidèle passe", () => {
    expect(
      c(
        "presentation",
        O.replace("longtemps", "depuis des années").replace("depuis depuis", "depuis"),
      ),
    ).toEqual([]);
  });
  it("origine courte : pas de trop_court", () => {
    expect(
      controlerSection("intitule", "Conseillère à Lyon", "Conseillère", {
        max: 120,
        villePropre: "Lyon",
      }),
    ).not.toContain("trop_court");
  });
});

describe("retenirSections", () => {
  it("garde l'origine de la seule section fautive", () => {
    const origine = {
      presentation: O,
      chemin_ia: "Un client artisan a gagné du temps avec un outil d'IA et cela m'a donné envie.",
    };
    const amelioree = {
      presentation: O + " 490 €",
      chemin_ia:
        "Un client artisan a gagné du temps avec un outil d'IA, et cela m'a vraiment donné envie.",
      terrain_phrase: "x",
      inconnue: "y",
    };
    const r = retenirSections(origine, amelioree, { villePropre: "Lyon" });
    expect(r.retenues["presentation"]).toBe(O);
    expect(r.retenues["chemin_ia"]).toBe(amelioree.chemin_ia);
    expect(r.constats["presentation"]).toContain("prix");
    expect(r.constats["terrain_phrase"]).toEqual(["question_interdite"]);
    expect(r.constats["inconnue"]).toEqual(["section_inconnue"]);
    expect(r.retenues).not.toHaveProperty("terrain_phrase");
    expect(r.retenues).not.toHaveProperty("inconnue");
  });
  it("une section oubliée par le modèle garde l'origine", () => {
    const r = retenirSections({ presentation: O }, {}, { villePropre: null });
    expect(r.retenues["presentation"]).toBe(O);
    expect(r.constats["presentation"]).toEqual(["vide"]);
  });
  it("une section vide à l'origine n'est pas retenue", () => {
    expect(
      retenirSections({ presentation: "" }, { presentation: "x" }, { villePropre: null }).retenues,
    ).toEqual({});
  });
});

describe("fidélité (lot 10) : fait daté, chiffré ou nommé absent des réponses", () => {
  const origine = "J'aide les artisans de Lyon à choisir leurs outils.";
  it("fait ajouté ⇒ fait_absent, la section garde l'origine", () => {
    const r = retenirSections(
      { presentation: origine },
      {
        presentation: "J'aide les artisans de Lyon à choisir leurs outils, comme chez Salesforce.",
      },
      { villePropre: "Lyon" },
    );
    expect(r.constats["presentation"]).toContain("fait_absent");
    expect(r.retenues["presentation"]).toBe(origine);
  });
  it("faux positif : un fait donné dans une autre réponse n'est pas bloqué", () => {
    const c = controlerSection(
      "presentation",
      origine,
      "J'aide les artisans de Lyon à choisir leurs outils, avec Notion.",
      { max: 800, villePropre: "Lyon", reponses: [origine, "Je travaille avec Notion."] },
    );
    expect(c).not.toContain("fait_absent");
  });
  it("« écrit par une IA » et « générés par des IA » ⇒ mention_ia", () => {
    for (const t of ["Texte écrit par une IA.", "Des pages générées par des IA."]) {
      expect(
        controlerSection("presentation", origine, `${origine} ${t}`, {
          max: 800,
          villePropre: "Lyon",
        }),
      ).toContain("mention_ia");
    }
  });
});

describe("marque corrigée automatiquement", () => {
  it("« Axion-IA » seul n'est pas bloquant et devient « Axion-IA.com »", () => {
    const o = "J'accompagne les artisans de ma région dans leurs projets d'outils numériques.";
    const a =
      "Avec Axion-IA, j'accompagne les artisans de ma région dans leurs projets d'outils numériques.";
    const { retenues, constats } = retenirSections(
      { pourquoi_axion: o },
      { pourquoi_axion: a },
      { villePropre: null },
    );
    expect(constats.pourquoi_axion ?? []).not.toContain("mot_interdit");
    expect(retenues.pourquoi_axion).toContain("Avec Axion-IA.com, j'accompagne");
  });

  it("l'original retenu quand la section est rejetée est corrigé aussi", () => {
    const o = "Je travaille avec axion-ia depuis peu et j'aime ce que je fais ici chaque jour.";
    const { retenues, constats } = retenirSections(
      { pourquoi_axion: o },
      { pourquoi_axion: "x" },
      { villePropre: null },
    );
    expect(constats.pourquoi_axion?.length).toBeGreaterThan(0);
    expect(retenues.pourquoi_axion).toBe(
      "Je travaille avec Axion-IA.com depuis peu et j'aime ce que je fais ici chaque jour.",
    );
  });
  it("minuscules et Axion-IA-xxx : pas de mot_interdit", () => {
    const o = "J'accompagne les artisans de ma région dans leurs projets d'outils numériques.";
    const a = "Avec axion-ia et AXION-IA-xxx, " + o;
    expect(c("pourquoi_axion", a, o)).not.toContain("mot_interdit");
  });
});
