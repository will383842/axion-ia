import { describe, expect, it, vi } from "vitest";
import { CRITERES } from "../registre";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import { appliquerPointFinal, DRAPEAU_POINT_FINAL } from "../point-final";
import {
  CRITERES_TEXTE,
  echecsTexte,
  evaluerTexteABlanc,
  messageRetenue,
  preparerSortiePourPorte,
} from "../a-blanc";
import { evaluerPorte } from "../porte";
import { contenuDepuisSortie, contexteDepuisEnv } from "../observation";
import type { ContextePorte } from "../types";
import { LIENS_SAINS, mots } from "./fixtures";

const MAINTENANT = new Date("2026-12-21T10:00:00Z");
const META_DESC =
  "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.";
const REPONSE = mots(48);
const LIENS_INTERNES =
  '<p>Pour aller plus loin : <a href="/fr/contact">le Diagnostic IA</a>, <a href="/fr/blog/a">un guide</a>, <a href="/fr/blog/b">un autre guide</a>.</p>';
const SOURCES =
  '<h2>Sources</h2><ul><li><a href="https://www.insee.fr/fr/statistiques/1">Insee</a></li><li><a href="https://www.economie.gouv.fr/dge">DGE</a></li></ul>';

const APPORT_A =
  "<p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>";
const APPORT_C = `<p>${mots(20)} Le code du travail impose à l'employeur de consulter le CSE avant d'introduire un outil de ce type dans l'organisation du travail.</p>`;

function corps(premier: string, apports: string): string {
  return [
    premier,
    `<h2>Ce que dit la règle</h2><p>${mots(110)}</p>`,
    `<h2>Ce que ça change pour vous</h2><p>${mots(110)}</p>${apports}`,
    `<h2>Les étapes à suivre</h2><p>${mots(110)}</p>`,
    LIENS_INTERNES,
    SOURCES,
  ].join("\n");
}

function sortie(surcharge: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "Ce que change la règle européenne pour les PME",
    metaTitle: "IA en PME : ce que change la règle européenne",
    metaDescription: META_DESC,
    directAnswer: REPONSE,
    bodyHtml: corps(`<p>${mots(30)}</p>`, APPORT_A + APPORT_C),
    ...surcharge,
  };
}

// C46 : la longueur du metaTitle n'est plus bloquante (notée) ; le résidu Markdown l'est toujours.
const fautive = (): Record<string, unknown> =>
  sortie({
    metaTitle: "IA générative : ce que change la nouvelle règle européenne", // 58 car.
    bodyHtml: corps("<p>En bref</p><p>Un mot **important** resté tel quel.</p>", ""),
  });

const base = {
  contentType: "blog_from_rss",
  entreeJob: null,
  catalogue: [],
  reglages: REGLAGES_PAR_DEFAUT,
  maintenant: MAINTENANT,
  env: {},
};

const ids = (e: { echecs: { id: string }[] }) => e.echecs.map((x) => x.id);

describe("evaluerTexteABlanc", () => {
  it("C50 : une actu sans apport, à résidu Markdown et au premier <p> de 2 mots : seul le FOND (B11 Markdown) retient ; B07 et B11c sont notés", () => {
    const s = fautive();
    expect((s.metaTitle as string).length).toBeGreaterThan(49);
    const r = evaluerTexteABlanc({
      ...base,
      sortie: preparerSortiePourPorte("blog_from_rss", s, null, []).jugee,
    });
    expect(ids(r)).toEqual(["B11"]);
    expect(r.notesForme?.join(" ")).toMatch(/B07/);
    expect(r.notesForme?.join(" ")).toMatch(/B11c/);
    expect(r.echecs.find((e) => e.id === "B11")!.raison).toMatch(/Markdown/);
    expect(r.inexploitable).toBe(false);
  });

  it("C46 : un metaTitle trop long, seul défaut, ne rend aucun échec", () => {
    const r = evaluerTexteABlanc({
      ...base,
      sortie: preparerSortiePourPorte(
        "blog_from_rss",
        sortie({ metaTitle: "IA générative : ce que change la nouvelle règle européenne" }),
        null,
        [],
      ).jugee,
    });
    expect(r.echecs).toEqual([]);
  });

  it("une actu conforme ne rend aucun échec", () => {
    const s = sortie();
    expect((s.metaTitle as string).length).toBeGreaterThanOrEqual(40);
    expect((s.metaTitle as string).length).toBeLessThanOrEqual(49);
    const r = evaluerTexteABlanc({
      ...base,
      sortie: preparerSortiePourPorte("blog_from_rss", s, null, []).jugee,
    });
    expect(r.echecs).toEqual([]);
  });

  it("n'écrit rien et ne mute pas la sortie reçue", () => {
    const s = fautive();
    const avant = structuredClone(s);
    evaluerTexteABlanc({ ...base, sortie: s });
    preparerSortiePourPorte("blog_from_rss", s, null, []);
    expect(s).toEqual(avant);
  });

  it("sortie inexploitable : aucun échec, drapeau levé", () => {
    expect(evaluerTexteABlanc({ ...base, sortie: { title: "x" } })).toEqual({
      echecs: [],
      inexploitable: true,
    });
  });

  it("réglages invalides : un seul échec REGLAGES", () => {
    const r = evaluerTexteABlanc({
      ...base,
      sortie: sortie(),
      reglages: { ...REGLAGES_PAR_DEFAUT, h2Min: Number.NaN },
    });
    expect(r.echecs).toHaveLength(1);
    expect(r.echecs[0]?.id).toBe("REGLAGES");
  });

  it("un apport D présent : B07 n'est jamais retenu à blanc", () => {
    const s = fautive();
    s.apportsMarques = [{ type: "D", html: "<p>Donnée propre agrégée.</p>" }];
    const r = evaluerTexteABlanc({ ...base, sortie: s });
    expect(ids(r)).not.toContain("B07");
    expect(ids(r)).toContain("B11");
  });
});

describe("concordance avec le point final du worker", () => {
  const cas: Array<[string, Record<string, unknown>]> = [
    ["conforme", sortie()],
    ["fautive", fautive()],
    ["sans apport seulement", sortie({ bodyHtml: corps(`<p>${mots(30)}</p>`, "") })],
    [
      "metaTitle seul",
      sortie({ metaTitle: "IA générative : ce que change la nouvelle règle européenne" }),
    ],
    ["accroche courte seule", sortie({ bodyHtml: corps("<p>En bref</p>", APPORT_A + APPORT_C) })],
  ];
  for (const [nom, s] of cas) {
    it(`retenir si et seulement si un critère texte échoue (${nom})`, async () => {
      const { jugee } = preparerSortiePourPorte("blog_from_rss", s, null, []);
      const aBlanc = evaluerTexteABlanc({ ...base, sortie: s });
      const ecrireVerdict = vi.fn(async () => undefined);
      const issue = await appliquerPointFinal(
        {
          jobId: "j1",
          contentType: "blog_from_rss",
          sortie: { ...jugee, factCheckClaudePasse: true },
          validePar: "u1",
        },
        {
          lireConfig: vi.fn(async () => null),
          ecrireVerdict,
          maintenant: () => MAINTENANT,
          journal: vi.fn(),
          enrichirContexte: async (b) => ({
            ...b,
            etatLiens: LIENS_SAINS,
            pageProprietaire: { etat: "ok", valeur: null },
            voisinsSemantiques: { etat: "ok", valeur: [] },
            intention: {
              etat: "ok",
              valeur: {
                requeteNormalisee: "regle europeenne pme",
                etat: "libre",
                pageProprietaire: null,
                reserveePourCeContenu: false,
              },
            },
          }),
        },
        { [DRAPEAU_POINT_FINAL]: "true" },
      );
      expect(issue.action === "retenir").toBe(aBlanc.echecs.length > 0);
    });
  }
});

describe("C49 : l'approbation humaine ne bloque jamais sur la forme légère de B11", () => {
  const META_37 = "IA en PME : la règle européenne exp.x"; // 37 car.
  const META_53 = "IA en PME : ce que change la règle européenne en 2027"; // 53 car.
  const deps = () => ({
    lireConfig: vi.fn(async () => null),
    ecrireVerdict: vi.fn(async () => undefined),
    maintenant: () => MAINTENANT,
    journal: vi.fn(),
    enrichirContexte: async (b: ContextePorte) => ({
      ...b,
      etatLiens: LIENS_SAINS,
      pageProprietaire: { etat: "ok" as const, valeur: null },
      voisinsSemantiques: { etat: "ok" as const, valeur: [] },
      intention: {
        etat: "ok" as const,
        valeur: {
          requeteNormalisee: "regle europeenne pme",
          etat: "libre" as const,
          pageProprietaire: null,
          reserveePourCeContenu: false,
        },
      },
    }),
  });
  const juger = (s: Record<string, unknown>) =>
    appliquerPointFinal(
      {
        jobId: "j1",
        contentType: "blog_from_rss",
        sortie: {
          ...preparerSortiePourPorte("blog_from_rss", s, null, []).jugee,
          factCheckClaudePasse: true,
        },
        validePar: "u1",
      },
      deps(),
      { [DRAPEAU_POINT_FINAL]: "true" },
    );

  for (const [n, meta] of [
    [37, META_37],
    [53, META_53],
  ] as const) {
    it(`metaTitle de ${n} caractères, tout le reste bon : approuvé (à blanc ET point final)`, async () => {
      expect(meta.length).toBe(n);
      const s = sortie({ metaTitle: meta });
      const aBlanc = evaluerTexteABlanc({
        ...base,
        sortie: preparerSortiePourPorte("blog_from_rss", s, null, []).jugee,
      });
      expect(aBlanc.echecs).toEqual([]);
      expect((await juger(s)).action).toBe("publier");
    });
  }

  it("fond fautif (aucune source externe) : refusé, motif « Retenue par la porte qualité » lisible", async () => {
    const s = sortie({
      metaTitle: META_53,
      bodyHtml: corps(`<p>${mots(30)}</p>`, APPORT_A + APPORT_C).replace(SOURCES, ""),
    });
    const r = evaluerTexteABlanc({
      ...base,
      sortie: preparerSortiePourPorte("blog_from_rss", s, null, []).jugee,
    });
    expect(ids(r)).toContain("B11");
    expect(messageRetenue(r.echecs)).toMatch(/^Retenue par la porte qualité : /);
    expect((await juger(s)).action).toBe("retenir");
  });
});

describe("echecsTexte et messageRetenue", () => {
  it("CRITERES_TEXTE ne contient que des critères du registre", () => {
    const connus = new Set(CRITERES.map((c) => c.id));
    for (const id of CRITERES_TEXTE) expect(connus.has(id)).toBe(true);
    for (const id of ["B05", "B06", "B13"]) expect(CRITERES_TEXTE.has(id)).toBe(false);
  });

  it("echecsTexte ignore les critères de base et les non évalués", () => {
    const s = fautive();
    const contenu = contenuDepuisSortie("blog_from_rss", s, MAINTENANT)!;
    const v = evaluerPorte(contenu, contexteDepuisEnv(REGLAGES_PAR_DEFAUT, MAINTENANT, {}));
    const e = echecsTexte(v).map((x) => x.id);
    expect(e.every((id) => CRITERES_TEXTE.has(id))).toBe(true);
  });

  it("messageRetenue : français simple, borné à 600 caractères", () => {
    const m = messageRetenue([
      { id: "B07", raison: "Aucun apport original." },
      { id: "B11", raison: "x ".repeat(400) },
    ]);
    expect(m.startsWith("Retenue par la porte qualité : B07, B11. B07 (apport original)")).toBe(
      true,
    );
    expect(m.length).toBeLessThanOrEqual(600 + 120);
    expect(m).toContain("Demander des modifications");
  });
});
