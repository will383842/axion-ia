/**
 * C34 : le modèle ne peut plus répondre dans un mauvais format. Chaque rôle JSON envoie, dans
 * `output_config.format`, le schéma JSON TIRÉ de son schéma zod (un seul schéma source).
 * Aucun réseau : l'appel du modèle est injecté.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FactCheckClaudeError, type ReponseMessages } from "../../clients/claude-search";
import type { GenerationRequest } from "../../providers/IProvider";
import {
  creerAppelModeleChaine,
  type DependancesAppelChaine,
} from "../branchement/appel-modele-io";
import { schemaSortieChercheur } from "./chercheur-besoins";
import { schemaSortieCollecteur } from "./collecteur-faits";
import { CompteurCout, MODELES_ROLES, type AppelModele, type RoleChaine } from "./commun";
import { schemaSortieEditeur } from "./editeur-forme";
import { schemaSortieExpert } from "./expert-critique";
import { schemaSortieReecriture, schemaSortieRedacteur } from "./redacteur";
import {
  MAX_OPTIONNELS,
  MAX_UNIONS,
  complexiteSchemaJson,
  defautsSchemaJson,
  schemaJsonDe,
} from "./schema-json";
import { schemaSortieStrateg } from "./strateg-brief";
import { reformulerAlt } from "./texte-alternatif";
import { schemaSortieAlt } from "./texte-alternatif";
import { schemaSortieVerificateur } from "./verificateur-faits";

/** Lecture libre d'un schéma JSON dans les tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;

const ROLES_JSON = {
  chercheur: schemaSortieChercheur,
  collecteur: schemaSortieCollecteur,
  redacteur: schemaSortieRedacteur,
  "redacteur (réécriture)": schemaSortieReecriture,
  expert: schemaSortieExpert,
  verificateur: schemaSortieVerificateur,
  editeur: schemaSortieEditeur,
  strateg: schemaSortieStrateg,
  alt: schemaSortieAlt,
} as const;

describe("schéma JSON de chaque rôle : accepté par l'API", () => {
  it.each(Object.entries(ROLES_JSON))("%s", (_nom, schemaZod) => {
    const s = schemaJsonDe(schemaZod);
    expect(s["type"]).toBe("object");
    // additionalProperties:false partout, aucun mot-clé non supporté.
    expect(defautsSchemaJson(s)).toEqual([]);
    const c = complexiteSchemaJson(s);
    expect(c.optionnels).toBeLessThanOrEqual(MAX_OPTIONNELS);
    expect(c.unions).toBeLessThanOrEqual(MAX_UNIONS);
    // Aucune borne de longueur ou de valeur dans le texte du schéma.
    expect(JSON.stringify(s)).not.toMatch(
      /"(minLength|maxLength|minimum|maximum|maxItems|pattern|oneOf)"/,
    );
  });
});

describe("budget d'unions : schémas réels", () => {
  it.each(Object.entries(ROLES_JSON))("%s : moins de 16 unions, type tableau compté", (_n, z0) => {
    expect(complexiteSchemaJson(schemaJsonDe(z0)).unions).toBeLessThan(16);
  });
  it("le comptage voit les type tableau et anyOf", () => {
    const s = { type: "object", properties: { a: { type: ["string", "null"] }, b: { anyOf: [] } } };
    expect(complexiteSchemaJson(s).unions).toBe(2);
  });
});

describe("les listes fermées deviennent impossibles à rater", () => {
  it("chercheur : source, intention et profil sont des enum (un mot français attendu ne sort plus en anglais)", () => {
    const s = schemaJsonDe(schemaSortieChercheur) as J;
    const besoin = s.properties.besoins.items.properties;
    expect(besoin.intention.enum).toEqual(["information", "comparaison", "decision"]);
    expect(besoin.profil.enum).toContain("grand_groupe");
    expect(besoin.source.enum).toContain("search-console");
    expect(s.properties.besoins.items.required).toEqual(
      expect.arrayContaining(["question", "source", "intention", "profil", "force"]),
    );
  });

  it("stratège : verdict, intention, sous-intention et gabarit sont des enum", () => {
    const s = schemaJsonDe(schemaSortieStrateg) as J;
    const p = s.properties;
    expect(p.verdict.enum).toEqual(["brief", "pas_d_angle", "intention_hors_article"]);
    expect(s.required).toContain("verdict");
    const texte = JSON.stringify(s);
    expect(texte).toContain('"comparaison"');
    // intention : enum, éventuellement en union avec null (budget d'optionnels de l'API).
    const intention = p.intention.enum ?? p.intention.anyOf.find((x: J) => x.enum).enum;
    expect(intention).toEqual(
      expect.arrayContaining(["informational", "transactional", "navigational"]),
    );
  });

  it("vérificateur et expert : le verdict est une enum ; la section accepte un entier ou une valeur fermée", () => {
    const v = schemaJsonDe(schemaSortieVerificateur) as J;
    const a = v.properties.affirmations.items.properties;
    expect(a.verdict.enum).toEqual(["confirme", "a_retirer", "a_nuancer"]);
    expect(a.section.anyOf).toEqual(
      expect.arrayContaining([
        { type: "integer" },
        { type: "string", enum: ["directAnswer", "faq", "global"] },
      ]),
    );
    const e = schemaJsonDe(schemaSortieExpert) as J;
    expect(e.properties.verdict.enum.length).toBeGreaterThan(1);
  });
});

describe("conversion zod → schéma JSON", () => {
  it("retire les bornes, ferme les objets, rend facultatifs les champs nullish", () => {
    const zod = z
      .object({
        a: z.string().trim().min(1).max(10),
        n: z.number().int().min(0).max(5),
        l: z.array(z.string()).max(3),
        o: z.string().nullish(),
        r: z.number().nullable(),
        e: z.enum(["x", "y"]),
        u: z.union([z.number().int(), z.literal("g"), z.literal("h")]),
        s: z.object({ k: z.boolean() }),
      })
      .strict();
    expect(schemaJsonDe(zod)).toEqual({
      type: "object",
      properties: {
        a: { type: "string" },
        n: { type: "integer" },
        l: { type: "array", items: { type: "string" } },
        o: { type: "string" },
        r: { type: ["number", "null"] },
        e: { type: "string", enum: ["x", "y"] },
        u: { anyOf: [{ type: "integer" }, { type: "string", enum: ["g", "h"] }] },
        s: {
          type: "object",
          properties: { k: { type: "boolean" } },
          required: ["k"],
          additionalProperties: false,
        },
      },
      required: ["a", "n", "l", "r", "e", "u", "s"],
      additionalProperties: false,
    });
  });

  it("refuse un type qu'il ne sait pas dire, plutôt que d'envoyer un schéma libre", () => {
    expect(() => schemaJsonDe(z.object({ m: z.record(z.string()) }))).toThrow(/non pris en charge/);
  });

  it("au-delà de 24 facultatifs, passe les derniers en « requis, nullable » (jamais d'erreur 400)", () => {
    const champs: Record<string, z.ZodTypeAny> = {};
    for (let i = 0; i < 30; i++) champs[`c${i}`] = z.string().nullish();
    const s = schemaJsonDe(z.object(champs).strict()) as J;
    const c = complexiteSchemaJson(s);
    expect(c.optionnels).toBe(MAX_OPTIONNELS);
    expect(c.unions).toBe(6); // les 6 requis nullables (type tableau compté)
    expect(s.required).toEqual(["c29", "c28", "c27", "c26", "c25", "c24"]);
  });

  it("un champ nullable autorise null partout : nullable().optional(), éléments de tableau, options d'union", () => {
    const zod = z
      .object({
        a: z.string().nullable().optional(),
        e: z.enum(["x", "y"]).nullable(),
        t: z.array(z.string().nullable()),
        o: z.object({ k: z.boolean() }).nullable().optional(),
        u: z.union([z.number().int(), z.string().nullable()]),
        v: z.union([z.number().int().nullable(), z.object({ k: z.boolean() })]),
      })
      .strict();
    const p = (schemaJsonDe(zod) as J).properties as J;
    expect(p.a).toEqual({ type: "string" }); // facultatif : absent suffit, pas d'union de plus
    expect((schemaJsonDe(zod) as J).required).not.toContain("a");
    expect(p.e).toEqual({ type: ["string", "null"], enum: ["x", "y", null] });
    expect((p.t as J).items).toEqual({ type: ["string", "null"] });
    expect((p.o as J).type).toBe("object"); // facultatif : sans null
    expect(JSON.stringify(p.u)).toContain('"null"');
    expect((p.v as J).anyOf).toContainEqual({ type: ["integer", "null"] });
  });
});

describe("tout rôle qui lit du JSON envoie son schéma", () => {
  const dossier = __dirname;
  const sources = readdirSync(dossier)
    .filter((f) => f.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(f) && f !== "commun.ts")
    .map((f) => ({ f, texte: readFileSync(join(dossier, f), "utf8") }));

  it("chaque appelerRole( d'un rôle porte `schemaJson`", () => {
    let appels = 0;
    for (const { f, texte } of sources) {
      for (const m of texte.matchAll(/appelerRole\(appel, compteur, "\w+", \{/g)) {
        appels++;
        const debutLigne = texte.lastIndexOf("\n", m.index) + 1;
        const indent = /^\s*/.exec(texte.slice(debutLigne))?.[0] ?? "";
        const bloc = texte.slice(m.index, texte.indexOf(`\n${indent}});`, m.index));
        expect(bloc, `${f} : un nouveau rôle JSON doit fournir son schéma`).toContain(
          "schemaJson: schemaJsonDe(",
        );
      }
    }
    // 9 rôles, 15 appels (rédacteur ×3 dont la FAQ manquante, stratège ×3 dont la redemande de forme, collecteur ×3 dont la confirmation d'une règle, vérification ciblée) : un compte qui baisse signale un appel perdu de vue.
    expect(appels).toBe(15);
  });

  it("la correction unique renvoie aussi le schéma", () => {
    expect(readFileSync(join(dossier, "commun.ts"), "utf8")).toContain(
      "schemaJson: schemaJsonDe(schema as ZodTypeAny)",
    );
  });

  it("un rôle réel (texte alternatif) émet un schéma conforme à celui de son zod", async () => {
    const vus: unknown[] = [];
    const appel: AppelModele = async (r) => {
      vus.push(r.schemaJson);
      return { texte: '{"alt":"Une équipe devant un tableau"}', coutUsd: 0.001 };
    };
    const r = await reformulerAlt(
      { description: "équipe devant un tableau", titre: "Titre" } as never,
      appel,
      new CompteurCout(),
    );
    expect(r.alt).toBeTruthy();
    expect(vus).toEqual([schemaJsonDe(schemaSortieAlt)]);
  });
});

// ── Corps de la requête envoyée à l'API ──────────────────────────────────────

const ENV_OK = { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" };
const reponse = (extra: Partial<ReponseMessages> = {}): ReponseMessages => ({
  content: [{ type: "text", text: '{"ok":true}' }],
  stop_reason: "end_turn",
  usage: { input_tokens: 1000, output_tokens: 500 },
  ...extra,
});
function montage() {
  const reserver = vi.fn(async (_req: GenerationRequest) => ({
    model: "m",
    reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
  }));
  const appeler = vi.fn(async (_corps: Record<string, unknown>) => reponse());
  const appel = creerAppelModeleChaine("job1", "blog_article", {
    reserver: reserver as unknown as NonNullable<DependancesAppelChaine["reserver"]>,
    solder: vi.fn(async () => undefined),
    appeler,
    env: ENV_OK,
  });
  return { appel, appeler };
}
const requete = (role: RoleChaine, extra: Record<string, unknown> = {}) => ({
  system: "s",
  user: "u",
  maxTokens: 2000,
  role,
  modele: MODELES_ROLES[role],
  ...extra,
});

describe("corps de la requête : output_config.format", () => {
  it.each(Object.entries(ROLES_JSON))("%s : format json_schema, effort gardé", async (_n, zod) => {
    const schema = schemaJsonDe(zod);
    const m = montage();
    await m.appel(requete("editeur", { schemaJson: schema }));
    const corps = m.appeler.mock.calls[0]?.[0] as J;
    expect(corps["output_config"]).toEqual({
      effort: "low",
      format: { type: "json_schema", schema },
    });
    expect(defautsSchemaJson(corps["output_config"].format.schema)).toEqual([]);
  });

  it("sans schéma : corps inchangé (effort seul)", async () => {
    const m = montage();
    await m.appel(requete("editeur"));
    expect((m.appeler.mock.calls[0]?.[0] as Record<string, unknown>)["output_config"]).toEqual({
      effort: "low",
    });
  });

  it("refus ou coupure : journalisé clairement, la réponse est rendue comme avant", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const arret of ["refusal", "max_tokens"]) {
      const m = montage();
      m.appeler.mockResolvedValueOnce(reponse({ stop_reason: arret }));
      const r = await m.appel(requete("alt", { schemaJson: { type: "object" } }));
      expect(r.arret).toBe(arret);
      expect(r.texte).toBe('{"ok":true}');
    }
    expect(warn.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(/refusal[\s\S]*max_tokens/);
    warn.mockRestore();
  });

  it("400 sur le schéma : une relance sans format ; 400 sur autre chose : l'erreur passe", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const m = montage();
    m.appeler.mockRejectedValueOnce(
      new FactCheckClaudeError("API Anthropic : HTTP 400 : Schema is too complex", "appel", 400),
    );
    await m.appel(requete("strateg", { schemaJson: { type: "object" } }));
    expect(m.appeler).toHaveBeenCalledTimes(2);
    expect((m.appeler.mock.calls[1]?.[0] as J)["output_config"].format).toBeUndefined();

    const n = montage();
    n.appeler.mockRejectedValueOnce(
      new FactCheckClaudeError(
        "API Anthropic : HTTP 400 : credit balance is too low",
        "appel",
        400,
      ),
    );
    await expect(n.appel(requete("strateg", { schemaJson: { type: "object" } }))).rejects.toThrow(
      /credit/,
    );
    expect(n.appeler).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
