// Petit validateur JSON Schema, réservé aux tests du contrat de l'annuaire : `ajv`
// n'est pas une dépendance directe du dépôt. Il couvre les seuls mots-clés employés
// par le contrat et LÈVE sur tout autre mot-clé : une règle nouvelle du CRM ne peut
// pas être ignorée en silence.

export type Schema = { [motCle: string]: unknown };
export type Definitions = Record<string, Schema>;

const PREFIXE_REF = "#/$defs/";

const MOTS_CLES = new Set([
  // Annotations : sans effet sur la validation.
  "title",
  "description",
  "default",
  // Règles appliquées ci-dessous.
  "$ref",
  "type",
  "const",
  "enum",
  "pattern",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "items",
  "maxItems",
  "properties",
  "required",
  "additionalProperties",
]);

const TYPES = new Set(["object", "array", "string", "integer", "boolean", "null"]);

export function definitionCitee(ref: string, defs: Definitions): Schema {
  const nom = ref.startsWith(PREFIXE_REF) ? ref.slice(PREFIXE_REF.length) : "";
  if (!Object.hasOwn(defs, nom)) throw new Error(`définition absente : ${ref}`);
  return defs[nom]!;
}

/** Parcourt tout un schéma, y compris les branches qu'aucun exemple n'atteint. */
export function controlerSchema(schema: Schema, defs: Definitions, chemin: string): void {
  for (const motCle of Object.keys(schema)) {
    if (!MOTS_CLES.has(motCle)) throw new Error(`mot-clé inconnu : ${motCle} (${chemin})`);
  }
  if (schema.$ref !== undefined) definitionCitee(schema.$ref as string, defs);
  if (schema.type !== undefined) {
    for (const t of [schema.type].flat()) {
      if (!TYPES.has(t as string)) throw new Error(`type inconnu : ${String(t)} (${chemin})`);
    }
  }
  if (schema.additionalProperties !== undefined && schema.additionalProperties !== false) {
    throw new Error(`additionalProperties autre que false non couvert (${chemin})`);
  }
  if (schema.items !== undefined) {
    controlerSchema(schema.items as Schema, defs, `${chemin}/items`);
  }
  for (const [nom, sous] of Object.entries((schema.properties ?? {}) as Definitions)) {
    controlerSchema(sous, defs, `${chemin}/${nom}`);
  }
}

function estDuType(valeur: unknown, type: string): boolean {
  if (type === "null") return valeur === null;
  if (type === "array") return Array.isArray(valeur);
  if (type === "integer") return Number.isInteger(valeur);
  if (type === "object") {
    return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
  }
  return typeof valeur === type;
}

/** Rend la liste des écarts ; vide = la valeur passe le schéma. */
export function valider(
  valeur: unknown,
  schema: Schema,
  defs: Definitions,
  chemin = "$",
): string[] {
  const erreurs: string[] = [];
  const refuser = (regle: string) => erreurs.push(`${chemin} : ${regle}`);

  if (schema.$ref !== undefined) {
    const cible = definitionCitee(schema.$ref as string, defs);
    erreurs.push(...valider(valeur, cible, defs, chemin));
  }
  if (schema.type !== undefined) {
    const types = [schema.type].flat() as string[];
    if (!types.some((t) => estDuType(valeur, t))) refuser("type");
  }
  if (schema.const !== undefined && valeur !== schema.const) refuser("const");
  if (schema.enum !== undefined && !(schema.enum as unknown[]).includes(valeur)) refuser("enum");

  if (typeof valeur === "string") {
    // JSON Schema compte des points de code, pas des unités UTF-16.
    const longueur = [...valeur].length;
    if (schema.pattern !== undefined && !new RegExp(schema.pattern as string, "u").test(valeur)) {
      refuser("pattern");
    }
    if (schema.minLength !== undefined && longueur < (schema.minLength as number)) {
      refuser("minLength");
    }
    if (schema.maxLength !== undefined && longueur > (schema.maxLength as number)) {
      refuser("maxLength");
    }
  }

  if (typeof valeur === "number") {
    if (schema.minimum !== undefined && valeur < (schema.minimum as number)) refuser("minimum");
    if (schema.maximum !== undefined && valeur > (schema.maximum as number)) refuser("maximum");
  }

  if (Array.isArray(valeur)) {
    if (schema.maxItems !== undefined && valeur.length > (schema.maxItems as number)) {
      refuser("maxItems");
    }
    if (schema.items !== undefined) {
      valeur.forEach((v, i) => {
        erreurs.push(...valider(v, schema.items as Schema, defs, `${chemin}[${i}]`));
      });
    }
  }

  if (estDuType(valeur, "object")) {
    const objet = valeur as Record<string, unknown>;
    const proprietes = (schema.properties ?? {}) as Definitions;
    for (const nom of (schema.required ?? []) as string[]) {
      if (!Object.hasOwn(objet, nom)) refuser(`champ requis absent : ${nom}`);
    }
    for (const [nom, v] of Object.entries(objet)) {
      if (Object.hasOwn(proprietes, nom)) {
        erreurs.push(...valider(v, proprietes[nom]!, defs, `${chemin}.${nom}`));
      } else if (schema.additionalProperties === false) {
        refuser(`champ en trop : ${nom}`);
      }
    }
  }

  return erreurs;
}
