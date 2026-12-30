/** Diagnostic de la collecte (essai C44) : ce que l'abandon dit quand le dossier est insuffisant. */
import { describe, expect, it } from "vitest";
import { collecterFaits } from "./collecteur-faits";
import {
  CompteurCout,
  PlafondAtteintError,
  extraitBorne,
  type AppelModele,
  type ReponseModele,
} from "./commun";
import { RESUME_COLLECTE_MAX, resumerCollecte } from "./resume-collecte";

const entree = {
  sujet: "s",
  questionsFactuelles: ["q"],
  sujetSensible: false,
  maintenant: new Date("2026-12-25T10:00:00Z"),
};
const fait = (o: Record<string, unknown> = {}) => ({
  enonce: "La remise moyenne est de 12 %.",
  valeur: "12 %",
  extrait: "La remise moyenne est de 12 %.",
  url: "https://a.example/p?jeton=secret",
  editeur: "E",
  datePublication: "2025-09-12",
  confiance: "haute",
  ...o,
});
const reponse = (faits: unknown[], o: Partial<ReponseModele> = {}): ReponseModele => ({
  texte: JSON.stringify({ faits }),
  coutUsd: 0.1,
  sources: [
    {
      url: "https://a.example/p?jeton=secret",
      titre: "",
      texte: "La remise moyenne est de 12 %. Publié en 2025.",
    },
    { url: "https://b.example/vide", titre: "", texte: "" },
    { url: "https://c.example/trouvee", titre: "" },
  ],
  erreursLecture: ["url_not_accessible"],
  ...o,
});
const suite = (...reponses: ReponseModele[]): AppelModele => {
  const file = [...reponses];
  return async () => file.shift()!;
};

describe("dossier insuffisant : diagnostic rendu avec l'abandon", () => {
  it("compte les faits par motif, les pages, les erreurs de lecture, et cite des exemples", async () => {
    const r = await collecterFaits(
      entree,
      suite(
        reponse([
          fait(),
          fait({ extrait: "Une phrase absente de la page." }),
          fait({ url: "https://b.example/vide" }),
          fait({ url: "https://jamais-lue.example/x" }),
        ]),
        reponse([fait({ datePublication: "2020-01-01" })], { erreursLecture: [] }),
      ),
      new CompteurCout(),
    );
    expect(r.verdict).toBe("dossier_insuffisant");
    const d = r.diagnostic ?? "";
    expect(d).toContain("5 fait(s) proposé(s), 1 retenu(s), 4 écarté(s)");
    for (const m of ["extrait_introuvable 1", "page_sans_texte 1", "url_non_lue 1"])
      expect(d).toContain(m);
    expect(d).toContain("source_trop_ancienne : « La remise moyenne est de 12 %. » [a.example/p]");
    expect(d).toContain("(date annoncée 2020-01-01)");
    expect(d).toContain("pages lues avec texte 1, sans texte 1, trouvées mais non lues 1");
    expect(d).toContain("erreurs web_fetch 1 (url_not_accessible 1)");
    expect(d).toContain("relance : faite et lue");
    expect(d).not.toContain("jeton");
  });

  it.each([
    ["illisible", reponse([], { texte: "désolé" }), 0.1, "faite mais illisible"],
    ["non lancée", reponse([]), 0.6, "stoppée par le plafond avant l'appel"],
  ])("relance %s", async (_nom, seconde, premierCout, attendu) => {
    const r = await collecterFaits(
      entree,
      suite(reponse([fait()], { coutUsd: premierCout }), seconde),
      new CompteurCout(),
    );
    expect(r.diagnostic).toContain(attendu);
    // Le dossier de la 1re passe est gardé.
    expect(r.faits).toHaveLength(1);
  });

  it("relance payée puis perdue (arrêt au plafond pendant un tour en pause)", async () => {
    let n = 0;
    const r = await collecterFaits(
      entree,
      async () => {
        if (n++ === 0) return reponse([fait()]);
        throw new PlafondAtteintError("pause", "collecteur", 0.5);
      },
      new CompteurCout(),
    );
    expect(r.diagnostic).toContain("payée puis perdue");
    expect(r.faits).toHaveLength(1);
  });

  it("réponse illisible : le bilan des lectures précède l'extrait brut", async () => {
    const r = await collecterFaits(
      entree,
      // Sans JSON, l'unique relance repart avec les outils : elle est illisible elle aussi.
      suite(reponse([], { texte: "désolé" }), reponse([], { texte: "encore désolé" })),
      new CompteurCout(),
    );
    expect(r.diagnostic).toMatch(/^collecte : 0 fait/);
    expect(r.diagnostic).toContain("relance : faite mais illisible");
    expect(r.diagnostic).toContain("désolé");
  });

  it("dossier complet : bilan court pour le journal, aucun diagnostic d'abandon", async () => {
    const hotes = ["a", "b", "c"];
    const r = await collecterFaits(
      entree,
      suite(
        reponse(
          hotes.map((h) => fait({ url: `https://${h}.example/p` })),
          {
            sources: hotes.map((h) => ({
              url: `https://${h}.example/p`,
              titre: "",
              texte: "La remise moyenne est de 12 %. Publié en 2025.",
            })),
          },
        ),
      ),
      new CompteurCout(),
    );
    expect(r.verdict).toBe("dossier_complet");
    expect(r.bilan).toContain("3 retenu(s)");
    expect(r.bilan).not.toContain("\n");
    expect(r.diagnostic).toBeUndefined();
  });
});

it("le résumé est borné et montre chaque motif avant d'en répéter un", () => {
  const ecartes = [
    ...Array.from({ length: 40 }, () => ({ enonce: "x".repeat(900), raison: "date_absente" })),
    { enonce: "y", raison: "date_future", url: `https://a.example/${"z".repeat(900)}` },
  ];
  const { detail } = resumerCollecte({ retenus: 0, ecartes, reponses: [], relance: "lue" });
  expect(detail.length).toBeLessThanOrEqual(RESUME_COLLECTE_MAX);
  expect(detail).toContain("- date_future");
  expect(detail.split("\n").filter((l) => l.startsWith("- "))).toHaveLength(6);
});

describe("coupe par caractère entier (relecture 3)", () => {
  const FAMILLE = "👨‍👩‍👧";
  it("aucune coupe ne casse un emoji, simple ou composé", () => {
    for (let n = 100; n <= 125; n++) {
      const ecartes = ["😀", FAMILLE].map((e) => ({
        enonce: "x".repeat(n) + e + "fin".repeat(20),
        raison: "date_absente",
      }));
      const { detail } = resumerCollecte({ retenus: 0, ecartes, reponses: [], relance: "lue" });
      expect(detail.isWellFormed()).toBe(true);
      expect(detail.replaceAll(FAMILLE, "")).not.toMatch(/\u200d/);
    }
  });

  it("extrait brut : borne tenue, texte bien formé, sans caractère nul", () => {
    for (let max = 0; max < 24; max++) {
      const t = extraitBorne(`ab${FAMILLE}cd😀${FAMILLE}`, max);
      expect(t.length).toBeLessThanOrEqual(max);
      expect(t.isWellFormed()).toBe(true);
      expect(t).not.toMatch(/\u200d$/);
    }
    expect(extraitBorne("a\ud83d b\u0000c")).toBe("a\ufffd b\ufffdc");
  });
});

it("relance payée mais encore illisible : annoncée comme telle (relecture 7)", async () => {
  const mauvais = { texte: '{"faits": "non"}' };
  const r = await collecterFaits(
    entree,
    suite(reponse([], mauvais), reponse([], mauvais)),
    new CompteurCout(),
  );
  expect(r.verdict).toBe("dossier_insuffisant");
  expect(r.diagnostic).toContain("relance : faite mais illisible");
});
