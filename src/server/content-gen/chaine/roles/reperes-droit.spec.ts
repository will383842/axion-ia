import { describe, expect, it } from "vitest";
import { avecReperes, blocsReperes, reperesPour } from "./reperes-droit";
import { verifierFaits } from "./verificateur-faits";
import { CompteurCout, type AppelModele } from "./commun";

const URL_1744 = "https://eur-lex.europa.eu/eli/reg/2026/1744/oj";
const FAUSSE =
  "L'article 4 de l'AI Act impose de former et de garantir le niveau de chaque salarié.";
const CONFORME =
  "Depuis le 27 juillet 2026, l'article 4 de l'AI Act demande de favoriser la maîtrise de l'IA, sans garantir un niveau spécifique.";

async function verifier(phrase: string, verdict: string, extrait: string) {
  let vu = "";
  const appel = (async (demande: { user: string }) => {
    vu = demande.user;
    return {
      texte: JSON.stringify({
        affirmations: [{ affirmation: phrase, section: 0, verdict, sourceUrl: URL_1744, extrait }],
      }),
      coutUsd: 0,
      sources: [],
    };
  }) as unknown as AppelModele;
  const r = await verifierFaits(
    {
      directAnswer: "",
      bodyHtml: `<h2>Former</h2><p>${phrase}</p>`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  return { r, vu };
}

describe("repères de droit et de normes", () => {
  it("sont absents quand le sujet n'en parle pas", () => {
    expect(
      reperesPour(["Réduire les rebuts dans un atelier avec l'IA", "Article 4 du bail"]),
    ).toEqual([]);
    expect(blocsReperes(["La trésorerie d'une PME"])).toEqual([]);
    const e = { faits: [] };
    expect(avecReperes(e, ["Devis en atelier"])).toBe(e);
  });

  it("sont fournis pour l'AI Act et pour l'ISO 9001, avec une adresse officielle", () => {
    const ia = reperesPour(["Former son équipe : ce que dit l’AI Act"]);
    expect(ia.map((f) => f.url)).toEqual([
      URL_1744,
      "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
    ]);
    const iso = blocsReperes(["<p>Votre certificat ISO&nbsp;9001</p>"]).join("\n");
    expect(iso).toContain("publiée en septembre 2026");
    expect(iso).not.toContain("1744");
    expect(avecReperes(avecReperes({ faits: [] }, ["AI Act"]), ["AI Act"]).faits).toHaveLength(2);
  });

  it("une phrase « garantir … impose de former » reçoit le repère et n'est pas confirmée", async () => {
    const { r, vu } = await verifier(FAUSSE, "confirme", FAUSSE);
    expect(vu).toContain("ne contraint pas […] à garantir un niveau spécifique");
    expect(r.verdict).toBe("a_corriger");
  });

  it("la phrase conforme passe, sur le seul repère", async () => {
    const { r } = await verifier(
      CONFORME,
      "confirme",
      "Règlement (UE) 2026/1744, publié au Journal officiel le 24 juillet 2026, en vigueur le 27 juillet 2026. Il remplace l'article 4 de l'AI Act",
    );
    expect(r.verdict).toBe("verifie");
  });
});

describe("relecture du train 11 : déclencheurs et article 50", () => {
  it.each([
    "La formation à l'IA est-elle obligatoire ?",
    "Former ses salariés à l'IA : est-ce une obligation légale ?",
    "Règlement IA",
    "Le règlement sur l’IA",
    "Ce que dit l'article 50 du règlement européen",
    "Les obligations de transparence pour un chatbot",
  ])("repère fourni : %s", (sujet) => {
    expect(reperesPour([sujet]).map((f) => f.url)).toContain(URL_1744);
  });

  it.each([
    "Rédiger ses devis plus vite avec l'IA",
    "Règlement intérieur : former ses salariés aux devis",
  ])("pas de repère : %s", (sujet) => {
    expect(reperesPour([sujet])).toEqual([]);
  });

  it("l'article 50 porte l'exception du contrôle éditorial", () => {
    const extrait = reperesPour(["AI Act"])[1]!.extrait;
    expect(extrait).toContain(
      "« lorsque le contenu généré par l'IA a fait l'objet d'un processus d'examen humain ou de contrôle éditorial et lorsqu'une personne physique ou morale assume la responsabilité éditoriale de la publication »",
    );
  });
});
