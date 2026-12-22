/**
 * Schéma JSON d'une sortie de rôle, TIRÉ du schéma zod (C34) : un seul schéma source.
 *
 * Il part dans `output_config.format` de l'API Anthropic (sorties structurées, décodage contraint) :
 * le modèle ne peut plus écrire un mot hors d'une liste fermée, oublier un champ obligatoire ni
 * donner un type faux. Ce que le schéma JSON ne sait pas dire (longueurs, bornes, tolérances de
 * forme, règles croisées) reste vérifié APRÈS COUP par zod : la lecture et la correction unique de
 * `commun.ts` sont inchangées et gardées comme filet.
 *
 * Module pur (aucune entrée-sortie). Le projet est en zod 3 : on lit la définition interne des
 * schémas (`_def`), sans nouvelle dépendance.
 *
 * Limites de l'API (docs « Structured outputs schema rules ») respectées ici :
 *  - `additionalProperties: false` sur TOUT objet ; toute clé est listée ;
 *  - ni `minLength`/`maxLength`, ni `minimum`/`maximum`, ni `minItems` > 1, ni `maxItems`, ni
 *    `pattern`, ni `oneOf`, ni schéma récursif : ces bornes ne sont simplement pas émises ;
 *  - au plus 24 paramètres optionnels et 16 paramètres à union (`anyOf`) par requête : un champ
 *    « nullish » est émis optionnel tant que le budget d'optionnels le permet, puis en « requis,
 *    nullable » (le modèle écrit `null`, que zod accepte déjà) ; au-delà, l'erreur est franche.
 */

import type { ZodTypeAny } from "zod";

export type SchemaJson = Record<string, unknown>;

/** Limites de l'API (par requête). */
export const MAX_OPTIONNELS = 24;
export const MAX_UNIONS = 16;

/** Mots-clés refusés par l'API (400) : aucun ne doit figurer dans un schéma envoyé. */
export const MOTS_CLES_NON_SUPPORTES: ReadonlyArray<string> = [
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "maxItems",
  "uniqueItems",
  "minProperties",
  "maxProperties",
  "pattern",
  "oneOf",
  "not",
  "patternProperties",
  "propertyNames",
  "$ref",
  "$defs",
];

interface Def {
  typeName?: string;
  [cle: string]: unknown;
}
const def = (s: ZodTypeAny): Def => (s as unknown as { _def: Def })._def;

interface Analyse {
  schema: SchemaJson;
  /** Champ facultatif (`optional`, `nullish`, `default`). */
  facultatif: boolean;
  /** Champ qui accepte `null` côté zod. */
  nullable: boolean;
}

const NUL: SchemaJson = { type: "null" };

/** Schéma qui accepte aussi `null` quand le champ zod est nullable (jamais deux `null`). */
function avecNull(a: Analyse): SchemaJson {
  if (!a.nullable) return a.schema;
  return accepteNull(a.schema);
}

function accepteNull(schema: SchemaJson): SchemaJson {
  const options = Array.isArray(schema["anyOf"]) ? (schema["anyOf"] as SchemaJson[]) : null;
  if (schema["type"] === "null" || options?.some((o) => o["type"] === "null")) return schema;
  const t = schema["type"];
  if (typeof t === "string" && ["string", "number", "integer", "boolean"].includes(t)) {
    // Scalaire : `type: [t, "null"]` (liste fermée : `null` ajouté à l'enum), sans union de plus au budget.
    return {
      ...schema,
      type: [t, "null"],
      ...(Array.isArray(schema["enum"]) ? { enum: [...(schema["enum"] as unknown[]), null] } : {}),
    };
  }
  if (Array.isArray(t) && t.includes("null")) return schema;
  return { anyOf: [schema, NUL] };
}

function fusionnerLitteraux(options: SchemaJson[]): SchemaJson[] {
  // Les littéraux / listes fermées de texte d'une union se regroupent en une seule liste.
  const textes: string[] = [];
  const autres: SchemaJson[] = [];
  for (const o of options) {
    if (o["type"] === "string" && Array.isArray(o["enum"])) textes.push(...(o["enum"] as string[]));
    else autres.push(o);
  }
  return textes.length > 0 ? [...autres, { type: "string", enum: [...new Set(textes)] }] : autres;
}

function analyser(s: ZodTypeAny): Analyse {
  const d = def(s);
  const t = d.typeName;
  switch (t) {
    case "ZodOptional": {
      const i = analyser(d["innerType"] as ZodTypeAny);
      return { ...i, facultatif: true };
    }
    case "ZodNullable": {
      const i = analyser(d["innerType"] as ZodTypeAny);
      return { ...i, nullable: true };
    }
    case "ZodDefault": {
      const i = analyser(d["innerType"] as ZodTypeAny);
      return { ...i, facultatif: true };
    }
    case "ZodCatch":
    case "ZodReadonly":
    case "ZodBranded":
      return analyser((d["innerType"] ?? d["type"]) as ZodTypeAny);
    case "ZodEffects":
      // preprocess / transform / refine : le schéma JSON est celui du schéma interne.
      return analyser(d["schema"] as ZodTypeAny);
    case "ZodPipeline":
      return analyser(d["in"] as ZodTypeAny);
    case "ZodString":
      return { schema: { type: "string" }, facultatif: false, nullable: false };
    case "ZodBoolean":
      return { schema: { type: "boolean" }, facultatif: false, nullable: false };
    case "ZodNumber": {
      const entier = ((d["checks"] as Array<{ kind: string }> | undefined) ?? []).some(
        (c) => c.kind === "int",
      );
      return {
        schema: { type: entier ? "integer" : "number" },
        facultatif: false,
        nullable: false,
      };
    }
    case "ZodLiteral": {
      const v = d["value"];
      const type = typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : "string";
      return { schema: { type, enum: [v] }, facultatif: false, nullable: false };
    }
    case "ZodEnum":
      return {
        schema: { type: "string", enum: [...(d["values"] as string[])] },
        facultatif: false,
        nullable: false,
      };
    case "ZodArray":
      return {
        schema: { type: "array", items: avecNull(analyser(d["type"] as ZodTypeAny)) },
        facultatif: false,
        nullable: false,
      };
    case "ZodUnion": {
      const options = (d["options"] as ZodTypeAny[]).flatMap((o) => {
        const e = avecNull(analyser(o));
        return Array.isArray(e["anyOf"]) ? (e["anyOf"] as SchemaJson[]) : [e];
      });
      const fusion = fusionnerLitteraux(options);
      return {
        schema: fusion.length === 1 ? (fusion[0] as SchemaJson) : { anyOf: fusion },
        facultatif: false,
        nullable: false,
      };
    }
    case "ZodObject":
      return { schema: objet(s), facultatif: false, nullable: false };
    default:
      throw new Error(
        `schemaJsonDe : type zod non pris en charge (${String(t)}) ; ajouter son cas ici, jamais un schéma libre`,
      );
  }
}

function objet(s: ZodTypeAny): SchemaJson {
  const forme = (d: ZodTypeAny) => (def(d)["shape"] as () => Record<string, ZodTypeAny>)();
  const proprietes: Record<string, SchemaJson> = {};
  const requis: string[] = [];
  for (const [cle, champ] of Object.entries(forme(s))) {
    const a = analyser(champ);
    // Champ facultatif : schéma SANS null (un champ absent suffit, zod l'accepte) : chaque `null`
    // ajouté serait une union de plus au budget de 16 de l'API. `null` n'est émis que pour un champ
    // requis nullable (les éléments de tableau et options d'union passent par `avecNull`).
    if (a.facultatif) {
      proprietes[cle] = a.schema;
      continue;
    }
    proprietes[cle] = avecNull(a);
    requis.push(cle);
  }
  return {
    type: "object",
    properties: proprietes,
    ...(requis.length > 0 ? { required: requis } : {}),
    additionalProperties: false,
  };
}

/** Compte des paramètres optionnels et à union d'un schéma JSON (limites de l'API, par requête). */
export function complexiteSchemaJson(schema: unknown): { optionnels: number; unions: number } {
  let optionnels = 0;
  let unions = 0;
  const visiter = (n: unknown, estChamp: boolean): void => {
    if (Array.isArray(n)) {
      for (const x of n) visiter(x, false);
      return;
    }
    if (n === null || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    if (estChamp && (Array.isArray(o["anyOf"]) || Array.isArray(o["type"]))) unions++;
    if (o["type"] === "object" && o["properties"] && typeof o["properties"] === "object") {
      const requis = new Set((o["required"] as string[] | undefined) ?? []);
      for (const [cle, v] of Object.entries(o["properties"] as Record<string, unknown>)) {
        if (!requis.has(cle)) optionnels++;
        visiter(v, true);
      }
    }
    if (o["items"]) visiter(o["items"], true);
    if (Array.isArray(o["anyOf"])) for (const x of o["anyOf"]) visiter(x, false);
  };
  visiter(schema, false);
  return { optionnels, unions };
}

/**
 * Schéma JSON d'un schéma zod de sortie de rôle. Racine : un objet. Les champs facultatifs au-delà
 * du budget de l'API (24) passent en « requis, nullable » (voir l'en-tête).
 */
export function schemaJsonDe(schemaZod: ZodTypeAny): SchemaJson {
  const racine = analyser(schemaZod).schema;
  if (racine["type"] !== "object") {
    throw new Error("schemaJsonDe : la sortie d'un rôle est un objet JSON");
  }
  const schema = budgeter(racine);
  ZOD_DU_SCHEMA_JSON.set(schema, schemaZod);
  return schema;
}

/** Schéma zod d'origine de chaque schéma JSON émis (clé = l'objet rendu, par identité). */
const ZOD_DU_SCHEMA_JSON = new WeakMap<object, ZodTypeAny>();

/**
 * Schéma zod dont ce schéma JSON est tiré, s'il vient de `schemaJsonDe` (sinon `undefined`).
 * Sert à savoir, sans second appel, si un texte est DÉJÀ valide pour le rôle.
 */
export function schemaZodDe(schemaJson: SchemaJson): ZodTypeAny | undefined {
  return ZOD_DU_SCHEMA_JSON.get(schemaJson);
}

/**
 * Si le schéma dépasse 24 optionnels, fait passer des champs facultatifs (les derniers rencontrés)
 * en « requis, nullable » jusqu'à tenir, sans dépasser 16 unions ; sinon lève.
 */
function budgeter(schema: SchemaJson): SchemaJson {
  let c = complexiteSchemaJson(schema);
  if (c.optionnels <= MAX_OPTIONNELS) {
    if (c.unions > MAX_UNIONS)
      throw new Error(`schemaJsonDe : ${c.unions} unions (> ${MAX_UNIONS})`);
    return schema;
  }
  const copie = structuredClone(schema);
  const candidats: Array<{ objet: Record<string, unknown>; cle: string }> = [];
  const parcourir = (n: unknown): void => {
    if (Array.isArray(n)) return void n.forEach(parcourir);
    if (n === null || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    if (o["type"] === "object" && o["properties"]) {
      const requis = new Set((o["required"] as string[] | undefined) ?? []);
      for (const [cle, v] of Object.entries(o["properties"] as Record<string, unknown>)) {
        if (!requis.has(cle)) candidats.push({ objet: o, cle });
        parcourir(v);
      }
    }
    if (o["items"]) parcourir(o["items"]);
    if (Array.isArray(o["anyOf"])) o["anyOf"].forEach(parcourir);
  };
  parcourir(copie);
  for (const { objet: o, cle } of candidats.reverse()) {
    if (c.optionnels <= MAX_OPTIONNELS) break;
    const props = o["properties"] as Record<string, SchemaJson>;
    props[cle] = accepteNull(props[cle] as SchemaJson);
    o["required"] = [...((o["required"] as string[] | undefined) ?? []), cle];
    c = complexiteSchemaJson(copie);
  }
  if (c.optionnels > MAX_OPTIONNELS || c.unions > MAX_UNIONS) {
    throw new Error(
      `schemaJsonDe : schéma trop complexe pour l'API (${c.optionnels} optionnels > ${MAX_OPTIONNELS} ou ${c.unions} unions > ${MAX_UNIONS})`,
    );
  }
  return copie;
}

/** Chemins des mots-clés refusés par l'API et des objets sans `additionalProperties: false`. */
export function defautsSchemaJson(schema: unknown, chemin = "$"): string[] {
  const defauts: string[] = [];
  if (Array.isArray(schema)) {
    schema.forEach((x, i) => defauts.push(...defautsSchemaJson(x, `${chemin}[${i}]`)));
    return defauts;
  }
  if (schema === null || typeof schema !== "object") return defauts;
  const o = schema as Record<string, unknown>;
  for (const k of MOTS_CLES_NON_SUPPORTES) if (k in o) defauts.push(`${chemin}.${k}`);
  if (typeof o["minItems"] === "number" && o["minItems"] > 1) defauts.push(`${chemin}.minItems`);
  if (o["type"] === "object" && o["additionalProperties"] !== false) {
    defauts.push(`${chemin} : additionalProperties absent ou différent de false`);
  }
  for (const [k, v] of Object.entries(o)) {
    if (k === "properties" && v && typeof v === "object") {
      for (const [p, s] of Object.entries(v))
        defauts.push(...defautsSchemaJson(s, `${chemin}.${p}`));
    } else if (k === "items" || k === "anyOf") {
      defauts.push(...defautsSchemaJson(v, `${chemin}.${k}`));
    }
  }
  return defauts;
}
