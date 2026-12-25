/**
 * C34 (correctif) : un rôle à outils web ET à schéma fait DEUX appels, car les citations (toujours
 * actives avec web_search, produites par web_fetch) rendent l'API 400 avec `output_config.format`.
 *  - appel 1 : outils, SANS format ; appel 2 : format, SANS outil ;
 *  - appel 1 déjà valide : UN seul appel ;
 *  - toute source gardée vient de l'appel 1 (garantie par le code) ; coût = somme des deux appels.
 * Aucun réseau : l'appel de l'API, la réservation et le solde sont injectés.
 */
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FactCheckClaudeError, type ReponseMessages } from "../../clients/claude-search";
import { computeCost } from "../../providers/anthropic";
import {
  creerAppelModeleChaine,
  fraisFixesOutilsUsd,
  type DependancesAppelChaine,
} from "../branchement/appel-modele-io";
import {
  appelerRole,
  CompteurCout,
  lireJsonAvecUneCorrection,
  estimerCoutMax,
  estimerCoutMaxRole,
  estimerCoutSecondAppel,
  listeFermee,
  type OutilWeb,
  MODELES_ROLES,
  type RoleChaine,
} from "./commun";
import { schemaJsonDe } from "./schema-json";
import { normaliserEnums, normaliserUrl } from "./sortie-structuree";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;

const CONFIANCES = ["haute", "moyenne", "basse"] as const;
const schemaZod = z
  .object({
    faits: z.array(
      z
        .object({ enonce: z.string(), url: z.string(), confiance: listeFermee(CONFIANCES) })
        .strict(),
    ),
  })
  .strict();
const schemaJson = schemaJsonDe(schemaZod);

const ENV_OK = { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" };
const USAGE = { input_tokens: 1000, output_tokens: 500 };
const MODELE = MODELES_ROLES["collecteur"];
const COUT_UN_APPEL = computeCost(MODELE, 1000, 500, 0, 0);

const json = (faits: Array<{ enonce: string; url: string; confiance: string }>) =>
  JSON.stringify({ faits });
const recherche = (
  texte: string,
  urls: string[],
  extra: Partial<ReponseMessages> = {},
): ReponseMessages => ({
  content: [
    { type: "text", text: texte },
    { type: "web_search_tool_result", content: urls.map((url) => ({ url, title: "t" })) },
  ],
  stop_reason: "end_turn",
  usage: { ...USAGE, server_tool_use: { web_search_requests: 2 } },
  ...extra,
});
const miseEnForme = (texte: string, extra: Partial<ReponseMessages> = {}): ReponseMessages => ({
  content: [{ type: "text", text: texte }],
  stop_reason: "end_turn",
  usage: USAGE,
  ...extra,
});

function montage(reponses: Array<ReponseMessages | Error>) {
  const reserver = vi.fn(async (..._a: unknown[]) => ({
    model: "m",
    reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
  }));
  const solder = vi.fn(async (..._a: unknown[]) => undefined);
  const file = [...reponses];
  const appeler = vi.fn(async (_corps: Record<string, unknown>) => {
    const r = file.shift();
    if (!r) throw new Error("appel inattendu");
    if (r instanceof Error) throw r;
    return r;
  });
  const appel = creerAppelModeleChaine("job1", "blog_article", {
    reserver: reserver as unknown as NonNullable<DependancesAppelChaine["reserver"]>,
    solder: solder as unknown as NonNullable<DependancesAppelChaine["solder"]>,
    appeler,
    env: ENV_OK,
  });
  return { appel, appeler, reserver, solder };
}
const requete = (role: RoleChaine, extra: Record<string, unknown> = {}) => ({
  system: "Consigne du rôle",
  user: "Question",
  maxTokens: 6000,
  role,
  modele: MODELES_ROLES[role],
  ...extra,
});
const AVEC_OUTILS = {
  outils: ["web_search", "web_fetch"] as OutilWeb[],
  maxRecherches: 5,
  maxLectures: 4,
  schemaJson,
};
const FAIT = { enonce: "Fait A", url: "https://a.gouv.fr/page", confiance: "haute" };

describe("rôle à outils + schéma : deux appels", () => {
  it("1er appel avec outils et sans format, 2e avec format et sans outil ; coût = la somme", async () => {
    const m = montage([
      recherche("Texte de recherche libre {notes}", [FAIT.url]),
      miseEnForme(json([FAIT])),
    ]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(m.appeler).toHaveBeenCalledTimes(2);
    const [c1, c2] = m.appeler.mock.calls.map((c) => c[0] as J);
    expect(c1.tools).toHaveLength(2);
    expect(c1.output_config).toEqual({ effort: "low" });
    expect(c2.tools).toBeUndefined();
    expect(c2.output_config.format).toEqual({ type: "json_schema", schema: schemaJson });
    // Le 2e appel reçoit la consigne EN SYSTÈME (instruction, jamais encadrée comme donnée), puis le
    // texte de l'appel 1 et les URL des sources comme données.
    const user2 = c2.messages[0].content as string;
    expect(JSON.stringify(c2.system)).toContain("Consigne du rôle");
    expect(user2).not.toContain("Consigne du rôle");
    expect(user2).not.toContain("consigne-du-role");
    expect(user2).toContain("Texte de recherche libre");
    expect(user2).toContain(FAIT.url);
    expect(JSON.parse(r.texte).faits).toEqual([FAIT]);
    // Coût : 2 × jetons + 2 recherches (2 × 0,01 $ ; l'appel 2 n'en a aucune).
    expect(r.coutUsd).toBeCloseTo(2 * COUT_UN_APPEL + 0.02, 10);
    expect(m.solder).toHaveBeenCalledTimes(1);
    expect(m.solder.mock.calls[0]?.[1]).toBeCloseTo(2 * COUT_UN_APPEL + 0.02, 10);
    // Les sources rendues sont celles de l'appel 1.
    expect(r.sources?.map((s) => s.url)).toEqual([FAIT.url]);
  });

  it("appel 1 déjà valide : UN seul appel, coût de l'appel 1", async () => {
    const m = montage([recherche(json([FAIT]), [FAIT.url])]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect((m.appeler.mock.calls[0]?.[0] as J).output_config.format).toBeUndefined();
    expect(r.coutUsd).toBeCloseTo(COUT_UN_APPEL + 0.02, 10);
    expect(JSON.parse(r.texte).faits).toEqual([FAIT]);
  });

  it("appel 1 valide mais avec une source inventée : retirée sans second appel", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const inventee = { ...FAIT, enonce: "Fait B", url: "https://invente.fr/x" };
    const m = montage([recherche(json([FAIT, inventee]), [FAIT.url])]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect(JSON.parse(r.texte).faits).toEqual([FAIT]);
    warn.mockRestore();
  });

  it("l'appel 2 invente une URL : elle est retirée, le fait sans source est écarté, journalisé", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const inventee = { enonce: "Fait inventé", url: "https://invente.fr/x", confiance: "haute" };
    const m = montage([
      recherche("texte {notes}", [FAIT.url]),
      miseEnForme(json([FAIT, inventee])),
    ]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(JSON.parse(r.texte).faits).toEqual([FAIT]);
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(/1 source\(s\).*retirée/);
    warn.mockRestore();
  });

  it("l'appel 2 garde une URL de l'appel 1 avec « # » ou « / » final en plus : conservée", async () => {
    const m = montage([
      recherche("texte {notes}", [FAIT.url]),
      miseEnForme(
        json([
          { ...FAIT, url: `${FAIT.url}#chapitre` },
          { ...FAIT, enonce: "Fait C", url: `${FAIT.url}/` },
        ]),
      ),
    ]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(JSON.parse(r.texte).faits).toHaveLength(2);
    expect(normaliserUrl("https://a.fr/p/#x")).toBe("https://a.fr/p");
  });

  it("l'URL d'une citation ou d'une page lue (web_fetch) compte comme renvoyée par l'appel 1", async () => {
    const citee = { ...FAIT, enonce: "Fait cité", url: "https://cite.fr/c" };
    const lue = { ...FAIT, enonce: "Fait lu", url: "https://lue.fr/l" };
    const appel1: ReponseMessages = {
      content: [
        { type: "text", text: "texte {notes}", citations: [{ url: citee.url, title: "c" }] },
        {
          type: "web_fetch_tool_result",
          content: { type: "web_fetch_result", url: lue.url, content: { source: { data: "x" } } },
        },
      ],
      stop_reason: "end_turn",
      usage: USAGE,
    };
    const m = montage([appel1, miseEnForme(json([citee, lue]))]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(JSON.parse(r.texte).faits).toHaveLength(2);
  });

  it("appel 1 hors end_turn : pas de second appel, avertissement, texte rendu tel quel", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    // `pause_turn` est repris (jusqu'à MAX_REPRISES_PAUSE) avant la mise en forme : cas à part.
    for (const arret of ["refusal", "max_tokens"]) {
      const m = montage([recherche('{"faits":', [FAIT.url], { stop_reason: arret })]);
      const r = await m.appel(requete("collecteur", AVEC_OUTILS));
      expect(m.appeler).toHaveBeenCalledTimes(1);
      expect(r.arret).toBe(arret);
      expect(r.texte).toBe('{"faits":');
    }
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(/max_tokens/);
    warn.mockRestore();
  });

  it("le JSON de l'appel 2 n'est lu que si stop_reason vaut end_turn", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const m = montage([
      recherche("texte {notes}", [FAIT.url]),
      miseEnForme(json([{ ...FAIT, url: "https://invente.fr/x" }]), { stop_reason: "max_tokens" }),
    ]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    // Non lu : le texte brut est rendu, zod et la correction unique décident ensuite.
    expect(r.arret).toBe("max_tokens");
    expect(JSON.parse(r.texte).faits[0].url).toBe("https://invente.fr/x");
    warn.mockRestore();
  });
});

describe("rôle sans outil : un seul appel avec format", () => {
  it("un appel, format envoyé, enum ramené à la casse attendue", async () => {
    const m = montage([miseEnForme(json([{ ...FAIT, confiance: "Haute" }]))]);
    const r = await m.appel(requete("editeur", { schemaJson }));
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect((m.appeler.mock.calls[0]?.[0] as J).output_config.format.schema).toEqual(schemaJson);
    expect(JSON.parse(r.texte).faits[0].confiance).toBe("haute");
  });

  it("400 de schéma puis relance sans format qui échoue AUSSI : l'erreur remonte, sans boucle", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const e400 = () =>
      new FactCheckClaudeError("API Anthropic : HTTP 400 : Schema is too complex", "appel", 400);
    const m = montage([e400(), new FactCheckClaudeError("HTTP 500 : panne", "appel", 500)]);
    await expect(m.appel(requete("editeur", { schemaJson }))).rejects.toThrow(/panne/);
    expect(m.appeler).toHaveBeenCalledTimes(2);
    expect((m.appeler.mock.calls[1]?.[0] as J).output_config.format).toBeUndefined();

    const n = montage([e400(), e400()]);
    await expect(n.appel(requete("editeur", { schemaJson }))).rejects.toThrow(/too complex/);
    expect(n.appeler).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe("casse des enum et liste fermée", () => {
  it("normaliserEnums : une seule équivalence de casse est corrigée, le reste est laissé à zod", () => {
    const s = schemaJson;
    expect(normaliserEnums({ faits: [{ confiance: "HAUTE" }] }, s)).toEqual({
      faits: [{ confiance: "haute" }],
    });
    expect(normaliserEnums({ faits: [{ confiance: "tres haute" }] }, s)).toEqual({
      faits: [{ confiance: "tres haute" }],
    });
    expect(normaliserEnums({ faits: [{ enonce: "Haute" }] }, s)).toEqual({
      faits: [{ enonce: "Haute" }],
    });
  });

  it("listeFermee émet un enum (liste fermée), jamais un texte libre", () => {
    const s = schemaJson as J;
    const confiance = s.properties.faits.items.properties.confiance;
    expect(confiance).toEqual({ type: "string", enum: [...CONFIANCES] });
  });
});

describe("coût et réservation des deux appels", () => {
  const req = { system: "s".repeat(3000), user: "u".repeat(3000), maxTokens: 6000 };
  const reqOutils = { ...req, outils: ["web_search", "web_fetch"] as const, schemaJson };

  it("les frais fixes des outils ne sont comptés qu'UNE fois dans le total des deux appels", () => {
    const avecOutils = { ...reqOutils, maxRecherches: 5, maxLectures: 4 };
    const sansFrais = { ...reqOutils, maxRecherches: 0, maxLectures: 0 };
    // Le 2e appel (sans outil) ne dépend pas des outils demandés.
    expect(estimerCoutSecondAppel(MODELE, avecOutils)).toBe(
      estimerCoutSecondAppel(MODELE, sansFrais),
    );
    // Total = appel 1 (frais compris) + appel 2 : l'écart avec « sans outils » = frais fixes × 1.
    const ecart = estimerCoutMaxRole(MODELE, avecOutils) - estimerCoutMaxRole(MODELE, sansFrais);
    expect(ecart).toBeCloseTo(fraisFixesOutilsUsd(MODELE, avecOutils), 10);
    expect(estimerCoutMaxRole(MODELE, avecOutils)).toBeCloseTo(
      estimerCoutMax(MODELE, avecOutils) + estimerCoutSecondAppel(MODELE, avecOutils),
      10,
    );
    // Sans schéma ou sans outil : pas de second appel.
    expect(estimerCoutSecondAppel(MODELE, { ...req, schemaJson })).toBe(0);
    expect(estimerCoutSecondAppel(MODELE, { ...req, outils: ["web_search"] })).toBe(0);
  });

  it("la réservation couvre les deux appels : frais fixes UNE fois + coût maximal du 2e appel", async () => {
    const m = montage([recherche("texte {notes}", [FAIT.url]), miseEnForme(json([FAIT]))]);
    await m.appel(requete("collecteur", { ...req, ...AVEC_OUTILS }));
    const frais = m.reserver.mock.calls[0]?.[3] as number;
    const q = { ...req, ...AVEC_OUTILS };
    expect(frais).toBeCloseTo(
      fraisFixesOutilsUsd(MODELE, q) + estimerCoutSecondAppel(MODELE, q),
      10,
    );
    // Le coût réel reste sous la réservation (jetons réservés au tarif d'écriture du cache × 1,5).
    expect(2 * COUT_UN_APPEL + 0.02).toBeLessThan(
      frais + estimerCoutMax(MODELE, { ...q, maxRecherches: 0, maxLectures: 0 }),
    );
  });

  it("rôle sans outil : réservation sans frais fixes, inchangée", async () => {
    const m = montage([miseEnForme(json([FAIT]))]);
    await m.appel(requete("editeur", { ...req, schemaJson }));
    expect(m.reserver.mock.calls[0]?.[3]).toBe(0);
  });
});

// Garde-fou de forme : la requête réelle d'un rôle à outils porte bien les deux ingrédients.
describe("rôles réels à outils", () => {
  it("collecteur, vérificateur et stratège passent outils ET schéma (donc deux appels)", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["collecteur-faits.ts", "verificateur-faits.ts", "strateg-brief.ts"]) {
      const t = readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
      expect(t, f).toContain('outils: ["web_search", "web_fetch"]');
      expect(t, f).toContain("schemaJson: schemaJsonDe(");
    }
  });
});

describe("C34 relecture : URL autorisées, accolade, coût, consigne en système", () => {
  const FAIT_COLLECTEUR = {
    enonce: "Fait du collecteur",
    url: "https://c.gouv.fr/p",
    confiance: "haute",
  };

  it("urlsAutorisees : une URL absente de l'appel 1 mais fournie par la consigne est conservée", async () => {
    const m = montage([
      recherche("texte {notes}", [FAIT.url]),
      miseEnForme(json([FAIT, FAIT_COLLECTEUR])),
    ]);
    const r = await m.appel(
      requete("verificateur", { ...AVEC_OUTILS, urlsAutorisees: [FAIT_COLLECTEUR.url] }),
    );
    expect(JSON.parse(r.texte).faits).toEqual([FAIT, FAIT_COLLECTEUR]);
    expect(r.retiresUrlNonLue).toBeUndefined();
  });

  it("urlsAutorisees compte aussi quand l'appel 1 est déjà un JSON valide", async () => {
    const m = montage([recherche(json([FAIT, FAIT_COLLECTEUR]), [FAIT.url])]);
    const r = await m.appel(
      requete("verificateur", { ...AVEC_OUTILS, urlsAutorisees: [`${FAIT_COLLECTEUR.url}/`] }),
    );
    expect(JSON.parse(r.texte).faits).toHaveLength(2);
  });

  it("collecteur : un fait à URL non lue est rendu dans retiresUrlNonLue (motif url_non_lue côté rôle)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const inventee = { enonce: "Fait inventé", url: "https://invente.fr/x", confiance: "haute" };
    const m = montage([
      recherche("texte {notes}", [FAIT.url]),
      miseEnForme(json([FAIT, inventee])),
    ]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(JSON.parse(r.texte).faits).toEqual([FAIT]);
    expect(r.retiresUrlNonLue).toEqual([{ enonce: "Fait inventé", url: "https://invente.fr/x" }]);
    warn.mockRestore();
  });

  it.each([
    ["", "texte vide"],
    ["Voici mes notes sans objet.", "texte sans accolade"],
  ])("%s (%s) : pas d'appel 2 payant, texte brut rendu à zod", async (texte1) => {
    const m = montage([recherche(texte1, [FAIT.url])]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect(r.texte).toBe(texte1);
    expect(r.dejaMisEnForme).toBeUndefined();
  });

  it("dejaMisEnForme : vrai quand l'appel 2 a eu lieu", async () => {
    const m = montage([recherche("texte {notes}", [FAIT.url]), miseEnForme(json([FAIT]))]);
    const r = await m.appel(requete("collecteur", AVEC_OUTILS));
    expect(r.dejaMisEnForme).toBe(true);
  });

  it("appel 2 puis échec zod irréparable par le code : au plus 2 appels API au TOTAL, pas de redemande payante", async () => {
    const trop = z
      .object({ faits: z.array(z.object({ enonce: z.string(), n: z.number() }).strict()) })
      .strict();
    const m = montage([
      recherche("texte {notes}", [FAIT.url]),
      miseEnForme(JSON.stringify({ faits: [{ enonce: "x", n: "pas un nombre" }] })),
    ]);
    const appel = m.appel;
    const compteur = new CompteurCout();
    const reponse = await appelerRole(appel, compteur, "collecteur", {
      system: "Consigne du rôle",
      user: "Question",
      maxTokens: 6000,
      ...AVEC_OUTILS,
      schemaJson: schemaJsonDe(trop),
    });
    const lu = await lireJsonAvecUneCorrection(appel, compteur, "collecteur", reponse, trop, 6000);
    expect(lu.ok).toBe(false);
    expect(m.appeler).toHaveBeenCalledTimes(2);
  });
});
