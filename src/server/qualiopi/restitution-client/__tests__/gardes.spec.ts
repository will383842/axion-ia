// @vitest-environment node
/**
 * Restitutions figées (ADR 0086, lot L8), gardes lues dans le code :
 *   1. un seul écrivain, `publier.ts`, et un seul appelant, la tâche de nuit ; aucune page, aucune action ;
 *   2. personne ne corrige ni ne supprime une ligne ;
 *   3. la date d'information n'est jamais antérieure à celle inscrite dans l'ADR, et la tâche ne la contourne pas ;
 *   4. les lignes de TOUTES les entreprises ne sont lues que par la moyenne publique, jamais par un écran ;
 *   5. les bornes du code sont celles de la base.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  BORNES_PRESENCE_PCT,
  BORNES_SATISFACTION_DIXIEMES,
  SEUIL_AGREGAT,
} from "@/server/qualiopi/espace-client/agregats";
import { INFORMATION_STAGIAIRES_DEPUIS } from "@/server/qualiopi/espace-client/information-stagiaires";

import { RESTITUTION_DEPUIS } from "../publier";

const RACINE = process.cwd();
const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");
/** Le code sans ses commentaires. */
const code = (f: string) =>
  lire(f)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

const DOSSIER = "src/server/qualiopi/restitution-client";
const PUBLIER = `${DOSSIER}/publier.ts`;
const LECTURE = "src/server/espace-client/lecture/restitutions.ts";
const TACHE = "src/server/queue/workers/qualiopi-formation-crons-worker.ts";

const NOMME = /espace_?client_?restitution/i;
const ECRIT =
  /espaceClientRestitutions?\s*\.\s*(?:create|upsert)|insert\s+into\s+(?:"?public"?\.)?"?espace_client_restitutions/i;
const REECRIT =
  /espaceClientRestitutions?\s*\.\s*(?:update|delete|upsert)|(?:update|delete\s+from|truncate(?:\s+table)?|alter\s+table)\s+(?:"?public"?\.)?"?espace_client_restitutions/i;
const MOYENNE = "src/server/qualiopi/indicateurs/moyenne-publique-service.ts";
/** Le chemin du module, pas le nom seul : `partners-sync/grille/export.ts` a une fonction homonyme. */
const CHEMIN_LECTURE =
  /["'](?:@\/server\/espace-client\/lecture|\.\.?(?:\/[\w.-]+)*)\/restitutions(?:\.[jt]s)?["']/;
const REEXPORTE = new RegExp(`export\\s*\\*[^;]*from\\s*${CHEMIN_LECTURE.source}`);
const litToutesLesEntreprises = (texte: string) =>
  REEXPORTE.test(texte) || (CHEMIN_LECTURE.test(texte) && /\blirePublications\b/.test(texte));
const IMPORTE = /restitution-client\/publier|publierRestitutions/;

const sources = ["src", "scripts", "prisma/seeds", "prisma/scripts"].flatMap((racine) =>
  readdirSync(path.join(RACINE, racine), { recursive: true, encoding: "utf8" })
    .map((f) => `${racine}/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.(?:[cm]?[jt]sx?|sql|sh)$/.test(f))
    .filter((f) => !f.includes("__tests__") && !/\.(?:spec|test)\./.test(f)),
);
const qui = (motif: RegExp) => sources.filter((f) => motif.test(code(f))).sort();

describe("un seul écrivain, un seul appelant", () => {
  it("la table n'est nommée que par la publication et la lecture", () => {
    expect(sources.length).toBeGreaterThan(1000);
    expect(qui(NOMME)).toEqual([LECTURE, PUBLIER]);
  });

  it("seul `publier.ts` y ajoute des lignes, en un seul endroit", () => {
    expect(qui(ECRIT)).toEqual([PUBLIER]);
    expect(code(PUBLIER).match(/espaceClientRestitution\.create/g)).toHaveLength(1);
  });

  it("personne ne corrige ni ne supprime une ligne", () => {
    expect(qui(REECRIT)).toEqual([]);
  });

  it("seule la tâche de nuit publie : ni page, ni action, ni route", () => {
    expect(qui(IMPORTE)).toEqual([PUBLIER, TACHE]);
  });

  it.each([
    [ECRIT, "tx.espaceClientRestitution.create({ data })"],
    [ECRIT, 'INSERT INTO "espace_client_restitutions" ("id")'],
    [REECRIT, "prisma.espaceClientRestitution\n  .updateMany({ data })"],
    [REECRIT, "tx.espaceClientRestitution.deleteMany({})"],
    [REECRIT, "tx.espaceClientRestitution.upsert({})"],
    [REECRIT, 'DELETE FROM "espace_client_restitutions"'],
    [NOMME, "const { espaceClientRestitution: t } = prisma;"],
    [IMPORTE, 'await import("@/server/qualiopi/restitution-client/publier")'],
  ])("contre-témoin %s : %s", (motif, exemple) => expect(motif.test(exemple)).toBe(true));
});

describe("les lignes de toutes les entreprises d'une session", () => {
  it("ne sont lues que par la moyenne publique", () => {
    expect(sources.filter((f) => litToutesLesEntreprises(code(f)))).toEqual([MOYENNE]);
  });

  it.each([
    [true, 'import { lirePublications } from "@/server/espace-client/lecture/restitutions";'],
    [true, 'import {\n  lireRestitutions,\n  lirePublications as p,\n} from "./restitutions";'],
    [true, 'const { lirePublications } = await import("../lecture/restitutions");'],
    [true, 'export * from "./restitutions";'],
    [false, 'import { lireRestitutions } from "./restitutions";'],
    [false, 'import { lirePublications } from "@/server/partners-sync/grille/export";'],
  ])("contre-témoin %s : %s", (attendu, exemple) =>
    expect(litToutesLesEntreprises(exemple)).toBe(attendu),
  );
});

describe("les stagiaires sont informés d'abord", () => {
  /** La date inscrite dans l'ADR, `null` tant qu'il n'y en a pas. Une ligne illisible lève. */
  function dateInscrite(adr: string): Date | null {
    const lue = /\*\*Stagiaires informés le : (aucune date|\d{4}-\d{2}-\d{2})\*\*/.exec(adr)?.[1];
    if (lue === undefined) throw new Error("ADR 0086 : la ligne « Stagiaires informés le » manque");
    return lue === "aucune date" ? null : new Date(`${lue}T00:00:00Z`);
  }
  const permise = (depuis: Date | null, informes: Date | null) =>
    depuis === null || (informes !== null && depuis >= informes);

  it("aucune des deux constantes n'est antérieure à la date de l'ADR", () => {
    const informes = dateInscrite(lire("docs/adr/0086-espace-client-entreprise.md"));
    expect(permise(RESTITUTION_DEPUIS, informes)).toBe(true);
    expect(permise(INFORMATION_STAGIAIRES_DEPUIS, informes)).toBe(true);
  });

  it("contre-témoins", () => {
    const le = (jour: string) => dateInscrite(`**Stagiaires informés le : ${jour}**`);
    expect(permise(new Date("2027-02-01"), le("aucune date"))).toBe(false);
    expect(permise(new Date("2027-02-01"), le("2027-02-02"))).toBe(false);
    expect(permise(new Date("2027-02-02"), le("2027-02-02"))).toBe(true);
    expect(() => dateInscrite("rien")).toThrow();
  });

  it("la tâche ne passe que l'instant présent, jamais une autre date plancher", () => {
    expect(code(TACHE).match(/publierRestitutions\(.*(?=;)/g)).toEqual([
      "publierRestitutions({ maintenant: new Date() })",
    ]);
  });
});

it("le seuil et les bornes du code sont ceux des CHECK", () => {
  const sql = lire("prisma/migrations/20261228100000_espace_client_restitutions/migration.sql");
  expect(sql).toContain(`"presence_pct" BETWEEN ${BORNES_PRESENCE_PCT.join(" AND ")}`);
  expect(sql).toContain(
    `"satisfaction_dixiemes" BETWEEN ${BORNES_SATISFACTION_DIXIEMES.join(" AND ")}`,
  );
  expect(sql).toContain(`"presence_effectif" >= ${SEUIL_AGREGAT}`);
  expect(sql).toContain(`"satisfaction_effectif" >= ${SEUIL_AGREGAT}`);
});
