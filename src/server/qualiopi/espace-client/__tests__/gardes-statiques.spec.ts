/**
 * Gardes de l'espace client, lues dans l'arbre syntaxique (un commentaire ne compte pas) :
 *   1. jamais le client de la session sans dire intra ou inter ;
 *   2. jamais la règle du payeur de la facturation inter ;
 *   3. un seul importateur de Prisma, et une liste fermée d'imports extérieurs ;
 *   4. aucun champ de santé, d'évaluation ou de motif de sortie ;
 *   5. dans tout `src` : aucune conversion vers `PerimetreClient` hors du module de périmètre ;
 *   6. dans tout `src` : les pièces nominatives ne se lisent que par `clausesPiecesPour`.
 * Un alias (import, constante, déstructuration, clé calculée, alias de type) ne les contourne pas.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  contournements,
  DOSSIER_DANS_SRC,
  fautes,
  MODULE_PERIMETRE,
  MODULE_PIECES,
  PIECES_NOMINATIVES,
  REGLE_DU_PAYEUR,
} from "./gardes-statiques.spec-util";

const DOSSIER = path.resolve(__dirname, "..");
const SRC = path.resolve(DOSSIER, "../../..");

const fichiers = readdirSync(DOSSIER, { recursive: true, encoding: "utf8" }).filter(
  (f) => /\.tsx?$/.test(f) && !f.includes("__tests__"),
);

const ESSAI = '"@/server/qualiopi/essai/perimetre"';
const PERIMETRE = `"@/${DOSSIER_DANS_SRC}perimetre-espace-client"`;

describe("gardes de l'espace client", () => {
  it("le dossier est bien lu", () => {
    expect(fichiers).toContain(MODULE_PERIMETRE);
  });

  it.each(fichiers)("%s", (f) => {
    expect(fautes(f, readFileSync(path.join(DOSSIER, f), "utf8"))).toEqual([]);
  });

  it.each([
    ["const w = { session: { clientId: x } };", "client de session seul"],
    ["const w = { session: { is: { clientId: { in: x } } } };", "client de session seul"],
    ["const w = { session: { OR: [{ clientId }] } };", "client de session seul"],
    ["const c = i.session.clientId;", "client de session lu hors du périmètre"],
    [`import { ${REGLE_DU_PAYEUR} as r } from "x";`, "règle du payeur"],
    [`import * as f from "@/server/qualiopi/financements/x";`, "import global de la facturation"],
    [`export * from "@/server/qualiopi/financements/x";`, "import global de la facturation"],
    [`import { prisma } from "@/lib/prisma";`, "import de Prisma"],
    [`const m = await import("@/lib/prisma");`, "import dynamique"],
    ["const s = { select: { sortieMotif: true } };", "champ interdit sortieMotif"],
    // Par alias.
    ["const f = { clientId }; const w = { session: f };", "client de session seul"],
    ["const session = { clientId }; const w = { session };", "client de session seul"],
    ['const k = "session"; const w = { [k]: { clientId } };', "client de session seul"],
    ['const w = { ["ses" + "sion"]: { clientId } };', "client de session seul"],
    ["const f = { clientId }; const w = { session: { ...f } };", "client de session seul"],
    ["const w = { session: a ? { clientId } : { id } };", "client de session seul"],
    ["w.session = { clientId };", "client de session seul"],
    ["const w = { session: { clientId, interEntreprises: undefined } };", "client de session seul"],
    ["const w = { session: filtreVenuDAilleurs };", "filtre de session illisible"],
    // Le filtre d'essai n'est reconnu que sous son nom et depuis son module.
    ["const w = { session: HORS_ESSAI };", "filtre de session illisible"],
    [
      `import { HORS_ESSAI } from "@/ailleurs"; const w = { session: HORS_ESSAI };`,
      "filtre de session illisible",
    ],
    [
      `import { AUTRE as HORS_ESSAI } from ${ESSAI}; const w = { session: HORS_ESSAI };`,
      "filtre de session illisible",
    ],
    [
      `import { HORS_ESSAI } from ${ESSAI}; const w = { session: { ...HORS_ESSAI, clientId } };`,
      "client de session seul",
    ],
    ["const w = { [cle]: { clientId } };", "clé calculée illisible"],
    ["const s = i.session; const c = s.clientId;", "client de session lu hors du périmètre"],
    ["const { session: s } = i; const c = s.clientId;", "client de session lu hors du périmètre"],
    ["const { session: { clientId } } = i;", "client de session lu hors du périmètre"],
    ["const { clientId: c } = i.session;", "client de session lu hors du périmètre"],
    ['const c = i["session"]!["clientId"];', "client de session lu hors du périmètre"],
    [`const r = f["${REGLE_DU_PAYEUR}"];`, "règle du payeur"],
    ['const s = { ["sortie" + "Motif"]: true };', "champ interdit sortieMotif"],
    [`import { base } from "@/server/base";`, "import hors liste @/server/base"],
    [`const p = require("@/lib/prisma");`, "import dynamique"],
    ["const p = globalThis.prisma;", "accès global"],
  ])("mord sur : %s", (source, faute) => {
    expect(fautes("autre.ts", source)).toContain(faute);
  });

  it("laisse passer la forme juste", () => {
    const juste = "const w = { session: { interEntreprises: false, clientId } };";
    expect(fautes("autre.ts", juste)).toEqual([]);
  });

  it("laisse passer le filtre d'essai du socle", () => {
    const source = `import { HORS_ESSAI } from ${ESSAI}; const w = { session: HORS_ESSAI };`;
    expect(fautes(MODULE_PERIMETRE, source)).toEqual([]);
  });

  it("aucun fichier de src ne contourne le module de périmètre", () => {
    const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) =>
      /\.tsx?$/.test(f),
    );
    expect(sources).toContain(DOSSIER_DANS_SRC + MODULE_PERIMETRE);
    expect(sources).toContain(DOSSIER_DANS_SRC + MODULE_PIECES);
    const enFaute = sources.flatMap((f) =>
      contournements(f, readFileSync(path.join(SRC, f), "utf8")).map((faute) => `${f} : ${faute}`),
    );
    expect(enFaute).toEqual([]);
  }, 60_000);

  it.each([
    ["const p = { fiches: [] } as unknown as PerimetreClient;", "périmètre fabriqué"],
    ["const p = x as PerimetreClient | null;", "périmètre fabriqué"],
    ["const p = <PerimetreClient>x;", "périmètre fabriqué"],
    ["const p = x as module.PerimetreClient;", "périmètre fabriqué"],
    [
      `const w = ${PIECES_NOMINATIVES}(p, types, inscriptions);`,
      "pièces nominatives lues hors de clausesPiecesPour",
    ],
    // Par alias.
    [
      `import type { PerimetreClient as P } from ${PERIMETRE}; const p = x as P;`,
      "périmètre fabriqué",
    ],
    ["type Q = Readonly<PerimetreClient>; const p = x as Q;", "périmètre fabriqué"],
    ["interface Q extends PerimetreClient {} const p = x as Q;", "périmètre fabriqué"],
    ["const p: PerimetreClient = x as any;", "périmètre fabriqué"],
    ["const est = (x: unknown): x is PerimetreClient => true;", "périmètre fabriqué"],
    ["const p = convertir<PerimetreClient>(x);", "périmètre fabriqué"],
    [
      `import { devisVisiblesPar as d } from ${PERIMETRE}; const p = x as Parameters<typeof d>[0];`,
      "périmètre fabriqué",
    ],
    [`import { devisVisiblesPar as d } from ${PERIMETRE}; d(x as never);`, "périmètre fabriqué"],
    ["export type Q = PerimetreClient;", "type du périmètre réexporté"],
    [`export type { PerimetreClient as Q } from ${PERIMETRE};`, "type du périmètre réexporté"],
    [
      `import { ${PIECES_NOMINATIVES} as d } from ${PERIMETRE};`,
      "pièces nominatives lues hors de clausesPiecesPour",
    ],
    [
      'const n = "documentsNominatifs"; const f = m[`${n}VisiblesPar`]; // espace-client',
      "pièces nominatives lues hors de clausesPiecesPour",
    ],
    [`import * as p from ${PERIMETRE}; p[nom](x);`, "import global du périmètre"],
    [`export * from ${PERIMETRE};`, "import global du périmètre"],
    [`const p = await import(${PERIMETRE});`, "import global du périmètre"],
  ])("mord hors du module sur : %s", (source, faute) => {
    expect(contournements("server/autre.ts", source)).toEqual([faute]);
  });

  it.each([
    ["server/qualiopi/portail/x.ts", "../espace-client/perimetre-espace-client"],
    ["server/qualiopi/portail/vues/x.ts", "../../espace-client/perimetre-espace-client"],
    ["server/qualiopi/x.ts", "./espace-client/perimetre-espace-client"],
    ["server/autre.ts", "@/server/qualiopi/crm/../espace-client/perimetre-espace-client"],
  ])("suit l'import depuis un dossier voisin : %s, %s", (fichier, cible) => {
    expect(contournements(fichier, `import * as p from "${cible}"; p[nom](x);`)).toEqual([
      "import global du périmètre",
    ]);
    expect(
      contournements(fichier, `import { devisVisiblesPar as d } from "${cible}"; d(x as never);`),
    ).toEqual(["périmètre fabriqué"]);
  });

  it.each([
    ["features/portail/x.ts", "../espace-client/vues"],
    ["server/qualiopi/portail/x.ts", "../espace-client-essai/vues"],
  ])("contre-témoin, un autre dossier du même nom ne compte pas : %s, %s", (fichier, cible) => {
    expect(contournements(fichier, `import * as p from "${cible}"; p[nom](x);`)).toEqual([]);
  });

  describe("pieces-visibles.ts n'est exempté que sur deux lignes", () => {
    const FICHIER = DOSSIER_DANS_SRC + MODULE_PIECES;
    const vrai = readFileSync(path.join(SRC, FICHIER), "utf8");
    const HORS_PORTE = "pièces nominatives lues hors de clausesPiecesPour";

    it("le fichier réel passe, et c'est bien lui qui appelle la lecture nominative", () => {
      expect(vrai).toContain(PIECES_NOMINATIVES);
      expect(contournements(FICHIER, vrai)).toEqual([]);
    });

    it.each([
      `export const autre = (p, t, i) => ${PIECES_NOMINATIVES}(p, t, i);`,
      `export function autre(p, t, i) { return ${PIECES_NOMINATIVES}(p, t, i); }`,
      `export const autre = ${PIECES_NOMINATIVES};`,
      `export { ${PIECES_NOMINATIVES} };`,
      `import { ${PIECES_NOMINATIVES} as d } from "./perimetre-espace-client";`,
    ])("une autre mention y rougit : %s", (ajout) => {
      expect(contournements(FICHIER, `${vrai}\n${ajout}`)).toEqual([HORS_PORTE]);
    });

    it("dans la porte, seul l'appel direct passe", () => {
      const mute = vrai.replace(
        "  const conventions = typesDocumentVisibles",
        `  const lire = ${PIECES_NOMINATIVES};\n  const conventions = typesDocumentVisibles`,
      );
      expect(mute).not.toBe(vrai);
      expect(contournements(FICHIER, mute)).toEqual([HORS_PORTE]);
    });
  });

  it("l'unicité (session, stagiaire) dont dépendent les pièces nominatives est au schéma", () => {
    const schema = readFileSync(path.resolve(DOSSIER, "../../../../prisma/schema.prisma"), "utf8");
    const modele = /^model Enrollment \{[\s\S]*?^\}/m.exec(schema)?.[0] ?? "";
    expect(modele).toMatch(/@@unique\(\[sessionId, traineeId\]/);
  });
});
