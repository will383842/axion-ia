/**
 * CLIQUET : un seul fichier change l'employeur d'une inscription ou le caractère inter-entreprises
 * d'une session EXISTANTE. Ailleurs, l'écriture échapperait aux refus de `reaffectation.ts`.
 *
 * Vu : `update`, `updateMany`, `upsert`, le champ simple (`clientId`) ou la relation
 * (`client: { connect | disconnect | … }`), le SQL brut, et les écritures IMBRIQUÉES depuis un autre
 * modèle (client, session, stagiaire…) ; les noms de ces relations sont lus dans `schema.prisma`,
 * donc une relation ajoutée demain est couverte.
 *
 * Limites : un `data` (ou un morceau imbriqué) préparé dans une variable, un nom de modèle calculé
 * (`tx[modele]`), du SQL assemblé par morceaux, et un `connect` qui n'est pas la PREMIÈRE clé de sa relation échappent
 * au test. Déplacer une inscription vers
 * une autre SESSION n'est pas interdit ici : le report d'une session le fait, à employeur égal.
 * La fusion et la défusion de fiches, permises, n'écrivent ni l'un ni l'autre champ : les
 * inscriptions restent sur la fiche absorbée.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const SEUL = "src/server/actions/qualiopi/inter-entreprises.ts";

function fichiers(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap((d) => {
    const chemin = `${dossier}/${d.name}`;
    if (d.isDirectory()) {
      return ["node_modules", "generated", "__tests__"].includes(d.name) ? [] : fichiers(chemin);
    }
    return /\.(ts|tsx|mjs|js)$/.test(d.name) && !/\.(spec|test)\./.test(d.name) ? [chemin] : [];
  });
}

/** Le texte entre le délimiteur ouvrant situé en `debut` et son fermant. */
function blocDe(source: string, debut: number): string {
  const ouvrant = source[debut];
  const fermant = ouvrant === "(" ? ")" : ouvrant === "[" ? "]" : "}";
  let profondeur = 0;
  for (let i = debut; i < source.length; i++) {
    if (source[i] === ouvrant) profondeur++;
    if (source[i] === fermant && --profondeur === 0) return source.slice(debut, i + 1);
  }
  return source.slice(debut);
}

/** Les champs de `schema.prisma` qui pointent vers `modele`, avec le nom de leur relation. */
function relationsVers(modele: string): Array<{ champ: string; relation: string | undefined }> {
  const schema = readFileSync(join(RACINE, "prisma/schema.prisma"), "utf8");
  const ligne = new RegExp(`^\\s+(\\w+)\\s+${modele}(?:\\[\\]|\\?)?(?=\\s|$)(.*)$`, "gm");
  return [...schema.matchAll(ligne)].map((m) => ({
    champ: m[1]!,
    relation: /@relation\("(\w+)"/.exec(m[2]!)?.[1],
  }));
}
const noms = (r: ReturnType<typeof relationsVers>) => [...new Set(r.map((x) => x.champ))];
const VERS_INSCRIPTION = relationsVers("Enrollment");
const VERS_SESSION = relationsVers("TrainingSession");
/** Les listes d'inscriptions portées par la fiche client : y (dé)rattacher change l'employeur. */
const INSCRIPTIONS_DU_CLIENT = noms(
  VERS_INSCRIPTION.filter((r) => r.relation === "EnrollmentClient"),
);

const MODELES = [
  {
    appel: /\benrollment\s*\.\s*(update|updateMany|upsert)\s*\(/g,
    champ: "clientId",
    imbrique: noms(VERS_INSCRIPTION),
  },
  {
    appel: /\btrainingSession\s*\.\s*(update|updateMany|upsert)\s*\(/g,
    champ: "interEntreprises",
    imbrique: noms(VERS_SESSION),
  },
];
/** Une valeur donnée au champ ; `champ: true }` seul est une sélection, pas une écriture. */
const ecritLeChamp = (texte: string, champ: string): boolean =>
  new RegExp(`\\b${champ}\\b\\s*(:(?!\\s*true\\b\\s*[,}]\\s*\\})|,|\\})`).test(texte) ||
  // Par la relation : `client` est celle de `clientId`. Modifier la fiche liée (`update`) est permis.
  (champ === "clientId" &&
    /\bclient\s*:\s*\{\s*(connect|disconnect|connectOrCreate|create|upsert)\b/.test(texte));
/** Ce qui est écrit, sans le `where` qui précède : seul ce qui suit `data` ou `update` compte. */
const aPartirDesDonnees = (texte: string): string =>
  texte.slice(Math.max(0, texte.search(/\b(data|update)\b/)));
const SQL =
  /UPDATE\s+"?(enrollments"?[^;`]*\bclient_id|training_sessions"?[^;`]*\binter_entreprises)"?\s*=/i;

function fautes(source: string): number {
  // Les commentaires peuvent citer les champs, et porter des parenthèses isolées.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  let n = SQL.test(code) ? 1 : 0;
  for (const { appel, champ, imbrique } of MODELES) {
    for (const m of code.matchAll(appel)) {
      const args = blocDe(code, m.index + m[0].length - 1);
      if (ecritLeChamp(aPartirDesDonnees(args), champ)) n++;
    }
    // Imbriqué : `enrollments: { update: { where, data: { clientId } } }`, depuis n'importe où.
    for (const m of code.matchAll(new RegExp(`\\b(?:${imbrique.join("|")})\\s*:\\s*\\{`, "g"))) {
      const bloc = blocDe(code, m.index + m[0].length - 1);
      for (const op of bloc.matchAll(/\b(?:update|updateMany|upsert)\s*:\s*[{[]/g)) {
        const ecriture = blocDe(bloc, op.index + op[0].length - 1);
        if (ecritLeChamp(aPartirDesDonnees(ecriture), champ)) n++;
      }
    }
  }
  const rattacher = new RegExp(
    `\\b(?:${INSCRIPTIONS_DU_CLIENT.join("|")})\\s*:\\s*\\{\\s*(connect|disconnect|connectOrCreate|set)\\b`,
    "g",
  );
  n += [...code.matchAll(rattacher)].length;
  return n;
}

describe("un seul chemin réaffecte une place ou une session", () => {
  it("le détecteur voit les écritures, et elles seules", () => {
    expect(fautes("tx.enrollment.update({ where: { id }, data: { clientId: b } })")).toBe(1);
    expect(fautes("tx.enrollment.updateMany({ where: { id }, data: { clientId } })")).toBe(1);
    expect(fautes("p.trainingSession.update({ where: { id }, data: { interEntreprises } })")).toBe(
      1,
    );
    expect(fautes('q(`UPDATE "enrollments" SET client_id = ${b}`)')).toBe(1);
    expect(fautes("tx.enrollment.updateMany({ where: { clientId }, data: { statut } })")).toBe(0);
    expect(fautes("tx.enrollment.create({ data: { clientId } })")).toBe(0);
  });

  it("les relations à surveiller sont bien lues dans le schéma", () => {
    expect(INSCRIPTIONS_DU_CLIENT).toEqual(["enrollmentsFinances"]);
    expect(noms(VERS_INSCRIPTION)).toEqual(expect.arrayContaining(["enrollments", "enrollment"]));
    expect(noms(VERS_SESSION)).toEqual(expect.arrayContaining(["sessions", "session"]));
  });

  it.each([
    "tx.enrollment.update({ where: { id }, data: { client: { connect: { id: b } } } })",
    "tx.enrollment.update({ where: { id }, data: { client: { disconnect: true } } })",
    "tx.enrollment.upsert({ where: { id }, create: c, update: { client: { connect: { id } } } })",
    "tx.client.update({ where: { id }, data: { enrollmentsFinances: { connect: { id: e } } } })",
    "tx.client.update({ where: { id }, data: { enrollmentsFinances: { disconnect: [{ id }] } } })",
    "tx.client.update({ where: { id }, data: { enrollmentsFinances: { set: [] } } })",
    "tx.trainingSession.update({ where: { id }, data: { enrollments: { update: { where: { id }, data: { clientId: b } } } } })",
    "tx.trainingSession.update({ where: { id }, data: { enrollments: { updateMany: [{ where: {}, data: { clientId } }] } } })",
    "tx.trainingSession.update({ where: { id }, data: { enrollments: { update: { where: { id }, data: { client: { connect: { id } } } } } } })",
    "tx.client.update({ where: { id }, data: { sessions: { updateMany: { where: {}, data: { interEntreprises: false } } } } })",
    "tx.enrollment.update({ where: { id }, data: { session: { update: { interEntreprises: false } } } })",
  ])("vu, par la relation ou imbriqué : %s", (code) => {
    expect(fautes(code)).toBeGreaterThan(0);
  });

  it.each([
    "tx.enrollment.update({ where: { id }, data: { statut }, select: { clientId: true } })",
    "tx.enrollment.update({ where: { client: { siren } }, data: { statut } })",
    "tx.enrollment.create({ data: { client: { connect: { id } } } })",
    "tx.trainingSession.update({ where: { id }, data: { client: { connect: { id } } } })",
    "tx.trainingSession.update({ where: { id }, data: { enrollments: { update: { where: { clientId }, data: { statut } } } } })",
    "tx.trainingSession.create({ data: { enrollments: { create: { clientId } } } })",
    "tx.client.findMany({ where: { enrollmentsFinances: { some: { clientId } } } })",
  ])("permis : %s", (code) => {
    expect(fautes(code)).toBe(0);
  });

  it("aucun autre fichier de src, scripts ou prisma", () => {
    const tous = ["src", "scripts", "prisma"].flatMap(fichiers);
    expect(tous).toContain(SEUL);
    const fautifs = tous.filter((f) => fautes(readFileSync(join(RACINE, f), "utf8")) > 0);
    expect(fautifs.map((f) => relative(".", f))).toEqual([SEUL]);
  });

  it("ce fichier passe par les deux refus partagés", () => {
    const code = readFileSync(join(RACINE, SEUL), "utf8");
    expect(code).toMatch(/await refusChangementEmployeur\(/);
    expect(code).toMatch(/await refusRetourIntra\(/);
  });
});
