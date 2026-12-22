import { describe, expect, it, vi } from "vitest";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import {
  appliquerPointFinal,
  DRAPEAU_POINT_FINAL,
  type LigneVerdictPointFinal,
} from "../point-final";
import { evaluerTexteABlanc, preparerSortiePourPorte } from "../a-blanc";
import { evaluerPorte } from "../porte";
import { contenuDepuisSortie, contexteDepuisEnv } from "../observation";
import {
  CRITERES_FORME_DEROGEABLES,
  CLE_DEROGATION_FORME,
  analyserFormeSeule,
  demanderDerogationForme,
  type AnalyseForme,
} from "../derogation-forme";
import type { ContextePorte } from "../types";
import { contexteValide, LIENS_SAINS, mots } from "./fixtures";

const NOW = new Date("2026-12-21T10:00:00Z");
const ON = { [DRAPEAU_POINT_FINAL]: "true" };
const MOTIF =
  "Relu à la main : une mise en forme reste à reprendre mais le texte est fidèle, publication assumée.";
const META =
  "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.";
const LIENS =
  '<p>Pour aller plus loin : <a href="/fr/contact">le Diagnostic IA</a>, <a href="/fr/blog/a">un guide</a>, <a href="/fr/blog/b">un autre guide</a>.</p>';
const SOURCES =
  '<h2>Sources</h2><ul><li><a href="https://www.insee.fr/fr/statistiques/1">Insee</a></li><li><a href="https://www.economie.gouv.fr/dge">DGE</a></li></ul>';
const APPORTS =
  "<p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>" +
  `<p>${mots(20)} Le code du travail impose à l'employeur de consulter le CSE avant d'introduire un outil de ce type dans l'organisation du travail.</p>`;

function corps(premier: string, sources = SOURCES): string {
  return [
    premier,
    `<h2>Ce que dit la règle</h2><p>${mots(110)}</p>`,
    `<h2>Ce que ça change pour vous</h2><p>${mots(110)}</p>${APPORTS}`,
    `<h2>Les étapes à suivre</h2><p>${mots(110)}</p>`,
    LIENS,
    sources,
  ].join("\n");
}
function sortie(surcharge: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "Ce que change la règle européenne pour les PME",
    metaTitle: "IA en PME : ce que change la règle européenne",
    metaDescription: META,
    directAnswer: mots(48),
    bodyHtml: corps(`<p>${mots(30)}</p>`),
    factCheckClaudePasse: true,
    ...surcharge,
  };
}
// Résidu Markdown dans le corps : cause de forme ENCORE bloquante (C46 : une longueur de titre
// de page est désormais légère, notée sans bloquer, donc ne sert plus d'exemple de forme seule).
const RESIDU_MD = "<p>Un mot **important** resté tel quel.</p>";
// Forme seule : résidu Markdown (B11, cause de forme bloquante).
const FORME = () => sortie({ bodyHtml: corps(`<p>${mots(30)}</p>${RESIDU_MD}`) });
// Forme + fond : résidu Markdown ET plus aucune source externe.
const FORME_ET_FOND = () => sortie({ bodyHtml: corps(`<p>${mots(30)}</p>${RESIDU_MD}`, "") });

const base = {
  contentType: "blog_from_rss",
  entreeJob: null,
  catalogue: [],
  reglages: REGLAGES_PAR_DEFAUT,
  maintenant: NOW,
  env: {},
};
const aBlanc = (s: Record<string, unknown>) =>
  evaluerTexteABlanc({
    ...base,
    sortie: preparerSortiePourPorte("blog_from_rss", s, null, []).jugee,
  });

describe("liste fermée", () => {
  it("B07, B11 et B11c, rien d'autre", () => {
    expect([...CRITERES_FORME_DEROGEABLES]).toEqual(["B07", "B11", "B11c"]);
  });
});

describe("analyse : forme seule ou non", () => {
  it("résidu Markdown : B11 de forme seule", () => {
    const r = aBlanc(FORME());
    expect(r.echecs.map((e) => e.id)).toEqual(["B11"]);
    expect(r.forme).toMatchObject({ seule: true, criteres: ["B11"] });
  });

  it("sans apport, accroche courte et résidu Markdown : B07, B11, B11c, forme seule", () => {
    const r = aBlanc(
      sortie({
        bodyHtml: corps(`<p>En bref</p>${RESIDU_MD}`).replace(APPORTS, ""),
      }),
    );
    expect(r.forme).toMatchObject({ seule: true, criteres: ["B07", "B11", "B11c"] });
  });

  it("forme + fond (plus de source externe) : pas de forme seule, B11 nommé", () => {
    const r = aBlanc(FORME_ET_FOND());
    expect(r.forme).toMatchObject({ seule: false });
    const f = r.forme as Extract<AnalyseForme, { seule: false }>;
    expect(f.bloquants.map((b) => b.id)).toEqual(["B11"]);
    expect(f.bloquants[0]!.raison).toMatch(/Sources externes/);
  });

  it("forme + autre critère (prix inventé, B03) : pas de forme seule", () => {
    const r = aBlanc(
      sortie({
        metaTitle: "IA générative : ce que change la nouvelle règle européenne",
        bodyHtml: corps(`<p>${mots(30)}</p>`).replace(
          "Les étapes à suivre</h2>",
          "Les étapes à suivre</h2><p>Notre offre Journée IA coûte 12 345 € HT par personne.</p>",
        ),
      }),
    );
    expect(r.echecs.map((e) => e.id)).toContain("B03");
    expect(r.forme).toMatchObject({ seule: false });
  });

  it("texte conforme : aucune analyse", () => {
    expect(aBlanc(sortie()).forme).toBeUndefined();
  });
});

describe("demande de dérogation", () => {
  const analyse: AnalyseForme = { seule: true, criteres: ["B11"], raisons: ["x"] };
  const demande = (surcharge: Record<string, unknown> = {}) =>
    demanderDerogationForme({
      sortie: sortie(),
      role: "editor",
      userId: "u-1",
      email: "a@b.fr",
      motif: MOTIF,
      maintenant: NOW,
      analyse,
      ...surcharge,
    });

  it("cas nominal : marqueur complet (qui, quand, motif, critères, empreinte)", () => {
    const r = demande();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.derogation).toMatchObject({ par: "u-1", motif: MOTIF, criteres: ["B11"] });
      expect((r.sortie as Record<string, unknown>)[CLE_DEROGATION_FORME]).toBeDefined();
    }
  });
  it("motif trop court ou trop long : refus", () => {
    expect(demande({ motif: "ok pour moi" })).toMatchObject({ ok: false, code: "motif" });
    expect(demande({ motif: "x".repeat(1001) })).toMatchObject({ ok: false, code: "motif" });
  });
  it("rôle lecture : refus", () => {
    expect(demande({ role: "reader" })).toMatchObject({ ok: false, code: "role" });
  });
  it("retenue qui n'est pas de forme seule : refus, avec ce qui bloque", () => {
    const r = demande({
      analyse: { seule: false, bloquants: [{ id: "B03", raison: "Un prix ne correspond pas." }] },
    });
    expect(r).toMatchObject({ ok: false, code: "pas_forme" });
    if (!r.ok) expect(r.raison).toMatch(/B03.*prix/s);
  });
  it("faits non vérifiés : refus", () => {
    expect(demande({ sortie: sortie({ factCheckClaudePasse: undefined }) })).toMatchObject({
      ok: false,
      code: "faits",
    });
  });
});

describe("point final du worker : rejeu de la dérogation", () => {
  const sourcesOk = async (b: ContextePorte): Promise<ContextePorte> => ({
    ...b,
    intention: contexteValide().intention,
    voisinsSemantiques: { etat: "ok", valeur: [] },
    pageProprietaire: { etat: "ok", valeur: null },
    etatLiens: LIENS_SAINS,
  });
  const deps = () => ({
    lireConfig: vi.fn(async () => null),
    ecrireVerdict: vi.fn(async (_l: LigneVerdictPointFinal) => undefined),
    maintenant: () => NOW,
    journal: vi.fn(),
    enrichirContexte: sourcesOk,
  });
  /** Pose le marqueur comme l'action : analyse sur le texte, puis `demanderDerogationForme`. */
  async function avecMarqueur(s: Record<string, unknown>, par = "u-1") {
    const contenu = contenuDepuisSortie("blog_from_rss", s, NOW)!;
    const x = await sourcesOk(contexteDepuisEnv(REGLAGES_PAR_DEFAUT, NOW, ON));
    const analyse = analyserFormeSeule(evaluerPorte(contenu, x), contenu, x);
    const r = demanderDerogationForme({
      sortie: s,
      role: "editor",
      userId: par,
      email: "a@b.fr",
      motif: MOTIF,
      maintenant: NOW,
      analyse,
    });
    if (!r.ok) throw new Error(r.raison);
    return r.sortie as Record<string, unknown>;
  }
  const point = (s: unknown, validePar: string | null = "u-1", d = deps()) =>
    appliquerPointFinal({ jobId: "j1", contentType: "blog_from_rss", sortie: s, validePar }, d, ON);

  it("forme seule + marqueur valide : publie, motif et personne au verdict", async () => {
    const d = deps();
    const r = await point(await avecMarqueur(FORME()), "u-1", d);
    expect(r.action).toBe("publier");
    const ligne = d.ecrireVerdict.mock.calls[0]![0] as LigneVerdictPointFinal;
    expect(ligne.decidePar).toBe("u-1");
    expect(ligne.motifDerogation).toMatch(/Publié quand même/);
  });
  it("sans marqueur : retenu", async () => {
    expect((await point(FORME())).action).toBe("retenir");
  });
  it("texte modifié après la dérogation : dérogation annulée, retenu", async () => {
    const s = await avecMarqueur(FORME());
    const change = { ...s, bodyHtml: `${s.bodyHtml as string}<p>Une phrase ajoutée.</p>` };
    expect((await point(change)).action).toBe("retenir");
    const metaChange = { ...s, metaDescription: `${META} Et plus.` };
    expect((await point(metaChange)).action).toBe("retenir");
  });
  it("marqueur posé par une autre personne : retenu", async () => {
    expect((await point(await avecMarqueur(FORME(), "u-2"), "u-1")).action).toBe("retenir");
  });
  it("publication sans humain : le marqueur ne compte pas", async () => {
    expect((await point(await avecMarqueur(FORME()), null)).action).toBe("retenir");
  });
  it("marqueur forgé sur un texte qui a aussi un défaut de fond : analyse rejouée, retenu", async () => {
    const s = FORME_ET_FOND();
    const r = demanderDerogationForme({
      sortie: s,
      role: "editor",
      userId: "u-1",
      email: "a@b.fr",
      motif: MOTIF,
      maintenant: NOW,
      analyse: { seule: true, criteres: ["B11"], raisons: [] },
    });
    if (!r.ok) throw new Error(r.raison);
    expect((await point(r.sortie)).action).toBe("retenir");
  });
  it("faits non vérifiés : retenu malgré le marqueur", async () => {
    const s = await avecMarqueur(FORME());
    expect((await point({ ...s, factCheckClaudePasse: undefined })).action).toBe("retenir");
  });
});
