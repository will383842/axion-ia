// @vitest-environment node
/**
 * Fusion de fiches et espace client (ADR 0086, lot L2).
 *   1. Garde : toute table `espace_client_*` est traitée par la fusion ET par « Défaire », avant le
 *      déplacement des personnes. Une table ajoutée et oubliée fait échouer la PR.
 *   2. Comportement, sur la base en mémoire. Les clés et la cascade sont prouvées sur Postgres :
 *      `tests/integration/emails-manuels/espace-client-et-fusion.spec.ts`.
 *   3. Seuls les services d'accès (lot L4) créent un membre, un lien ou une session.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { defaireFusion } from "../defaire-fusion";
import { fusionnerFiches } from "../fusionner";
import { dossierEnMemoire } from "./_dossier-en-memoire";
import { ADMIN, MOTIF, sceneFusion } from "./_scene-fusion";

const RACINE = process.cwd();
const lire = (f: string): string => readFileSync(path.join(RACINE, f), "utf8");
const DOSSIER = "src/features/dossier-client/";
const COUPE = lire(`${DOSSIER}couper-acces-espace-client.ts`);

// ── 1. La garde ──────────────────────────────────────────────────────────────

/** Les accesseurs Prisma des tables `espace_client_*` du schéma, par nom de table. */
function tablesDuSchema(schema: string): Map<string, string> {
  return new Map(
    [...schema.matchAll(/^model (\w+) \{[\s\S]*?^\}/gm)].flatMap((m) => {
      const table = /@@map\("(espace_client_\w+)"\)/.exec(m[0])?.[1];
      const nom = m[1] as string;
      return table ? [[table, nom.charAt(0).toLowerCase() + nom.slice(1)] as const] : [];
    }),
  );
}

function tablesDesMigrations(): string[] {
  const dossier = path.join(RACINE, "prisma/migrations");
  return readdirSync(dossier, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => [
      ...lire(`prisma/migrations/${d.name}/migration.sql`).matchAll(
        /CREATE TABLE\s+(?:IF NOT EXISTS\s+)?"?(espace_client_\w+)"?/gi,
      ),
    ])
    .map((m) => m[1] as string);
}

const arbreDe = (source: string) =>
  ts.createSourceFile("x.ts", source, ts.ScriptTarget.Latest, true);

function appels(racine: ts.Node): ts.CallExpression[] {
  const trouves: ts.CallExpression[] = [];
  const voir = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) trouves.push(n);
    ts.forEachChild(n, voir);
  };
  voir(racine);
  return trouves;
}

/** Les modèles mis à jour (`tx.<modele>.updateMany`) par une fonction et celles qu'elle appelle. */
function modelesTraites(source: string, fonction: string): Set<string> {
  const fonctions = new Map(
    arbreDe(source)
      .statements.filter(ts.isFunctionDeclaration)
      .map((f) => [f.name?.text ?? "", f]),
  );
  const traites = new Set<string>();
  const vues = new Set<string>();
  const suivre = (nom: string): void => {
    const f = fonctions.get(nom);
    if (!f || vues.has(nom)) return;
    vues.add(nom);
    for (const a of appels(f)) {
      if (ts.isIdentifier(a.expression)) suivre(a.expression.text);
      const m = /^tx\.(\w+)\.updateMany$/.exec(a.expression.getText());
      if (m) traites.add(m[1] as string);
    }
  };
  suivre(fonction);
  return traites;
}

/** `await fonction(tx, …)` précède-t-il tout déplacement de personnes ? */
function coupeAvantDeDeplacer(source: string, fonction: string): boolean {
  const tous = appels(arbreDe(source));
  const coupe = tous.find(
    (a) =>
      a.expression.getText() === fonction &&
      a.arguments[0]?.getText() === "tx" &&
      ts.isAwaitExpression(a.parent),
  );
  const deplace = tous.filter((a) => a.expression.getText() === "tx.clientContact.updateMany");
  return (
    coupe !== undefined &&
    deplace.length > 0 &&
    deplace.every((d) => coupe.getStart() < d.getStart())
  );
}

const PORTES = [
  ["fusionner.ts", "couperAccesAvantFusion"],
  ["defaire-fusion.ts", "couperAccesAvantDefusion"],
] as const;

const oubliees = (schema: string, coupe: string, fonction: string): string[] => {
  const traites = modelesTraites(coupe, fonction);
  return [...tablesDuSchema(schema)].filter(([, modele]) => !traites.has(modele)).map(([t]) => t);
};

describe("garde : aucune table espace_client_* n'est oubliée par la fusion", () => {
  const schema = lire("prisma/schema.prisma");

  it("le schéma et les migrations portent les mêmes tables", () => {
    expect([...tablesDuSchema(schema).keys()].sort()).toEqual(tablesDesMigrations().sort());
    expect(tablesDuSchema(schema).size).toBeGreaterThanOrEqual(3);
  });

  it.each(PORTES)("%s traite toutes les tables, avant de déplacer les personnes", (f, fonction) => {
    expect(oubliees(schema, COUPE, fonction)).toEqual([]);
    expect(coupeAvantDeDeplacer(lire(DOSSIER + f), fonction)).toBe(true);
  });

  it.each(PORTES)("contre-témoins : %s", (f, fonction) => {
    const neuve = `${schema}\nmodel EspaceClientNeuf {\n  id String @id\n  @@map("espace_client_neufs")\n}\n`;
    expect(oubliees(neuve, COUPE, fonction)).toEqual(["espace_client_neufs"]);
    const sansLiens = COUPE.replace("await tx.espaceClientLien.updateMany", "void ");
    expect(oubliees(schema, sansLiens, fonction)).toEqual(["espace_client_liens"]);

    const source = lire(DOSSIER + f);
    const commente = source.replace(`await ${fonction}(`, `// await ${fonction}(\n void (`);
    expect(commente).not.toBe(source);
    expect(coupeAvantDeDeplacer(commente, fonction)).toBe(false);
    const apres = `${commente}\nasync function plusTard(tx) { await ${fonction}(tx, e); }`;
    expect(coupeAvantDeDeplacer(apres, fonction)).toBe(false);
  });
});

// ── 2. Le comportement ───────────────────────────────────────────────────────

/** Un identifiant stable, distinct de ceux de la scène. */
const id = (n: number): string => `00000000-0000-4000-9000-0000000000${n}`;

const HIER = new Date("2026-12-01T09:00:00Z");

function sceneAvecMembres() {
  const s = sceneFusion();
  const contactReste = id(70);
  const membre = (n: number, clientId: string, contactId: string, plus = {}) => ({
    id: id(n),
    clientId,
    contactId,
    role: "responsable",
    retireLe: null,
    retireMotif: null,
    ...plus,
  });
  const acces = (n: number, membreId: string) => ({ id: id(n), membreId, revokedAt: null });
  const base = dossierEnMemoire({
    ...s.base.tables,
    clientContact: [
      ...(s.base.tables["clientContact"] ?? []),
      { id: contactReste, clientId: s.absorbanteId, nom: "Alix", statut: "actif" },
    ],
    espaceClientMembre: [
      membre(71, s.absorbeeId, s.contactId),
      membre(72, s.absorbeeId, s.contactId, { retireLe: HIER, retireMotif: "dormant" }),
      membre(73, s.absorbanteId, contactReste),
    ],
    espaceClientLien: [acces(81, id(71)), acces(82, id(72)), acces(83, id(73))],
    espaceClientSession: [acces(91, id(71)), acces(92, id(72)), acces(93, id(73))],
  });
  const ligne = (table: string, n: number) => base.tables[table]?.find((l) => l["id"] === id(n));
  const fusionner = () =>
    fusionnerFiches(base.client as never, {
      absorbeeId: s.absorbeeId,
      absorbanteId: s.absorbanteId,
      motif: MOTIF,
      reporterSiren: false,
      parAdminId: ADMIN,
    });
  const defaire = (fusionId: string) =>
    defaireFusion(base.client as never, { fusionId, motif: MOTIF, parAdminId: ADMIN });
  return { ...s, base, membre, acces, ligne, fusionner, defaire };
}

describe("la fusion coupe les accès de la fiche absorbée", () => {
  it("membres retirés et motivés, liens et sessions révoqués, rien d'effacé", async () => {
    const s = sceneAvecMembres();
    await s.fusionner();
    expect(s.ligne("espaceClientMembre", 71)).toMatchObject({
      retireLe: expect.any(Date),
      retireMotif: "fusion",
    });
    // Un retrait ancien garde sa date et son motif, mais plus rien ne lui survit.
    expect(s.ligne("espaceClientMembre", 72)).toMatchObject({
      retireLe: HIER,
      retireMotif: "dormant",
    });
    for (const n of [81, 82]) {
      expect(s.ligne("espaceClientLien", n)?.["revokedAt"]).toEqual(expect.any(Date));
      expect(s.ligne("espaceClientSession", n + 10)?.["revokedAt"]).toEqual(expect.any(Date));
    }
    expect(s.base.tables["espaceClientMembre"]).toHaveLength(3);
  });

  it("la fiche qui reste garde ses accès", async () => {
    const s = sceneAvecMembres();
    await s.fusionner();
    expect(s.ligne("espaceClientMembre", 73)).toMatchObject({ retireLe: null });
    expect(s.ligne("espaceClientLien", 83)).toMatchObject({ revokedAt: null });
    expect(s.ligne("espaceClientSession", 93)).toMatchObject({ revokedAt: null });
  });

  it("une fusion refusée ne coupe rien", async () => {
    const s = sceneAvecMembres();
    s.base.tables["projetDevis"] = [{ projetId: s.projetId, devisId: id(60) }];
    await expect(s.fusionner()).rejects.toThrow(/reliée à un devis/);
    expect(s.ligne("espaceClientMembre", 71)).toMatchObject({ retireLe: null });
    expect(s.ligne("espaceClientSession", 91)).toMatchObject({ revokedAt: null });
  });
});

describe("« Défaire » coupe les accès et n'en rend aucun", () => {
  it("la personne rendue perd l'accès reçu depuis ; l'ancien ne revient pas", async () => {
    const s = sceneAvecMembres();
    const { fusionId } = await s.fusionner();
    // Invitée de nouveau, sur la fiche restée, après la fusion.
    s.base.tables["espaceClientMembre"]?.push(s.membre(74, s.absorbanteId, s.contactId));
    s.base.tables["espaceClientLien"]?.push(s.acces(84, id(74)));
    s.base.tables["espaceClientSession"]?.push(s.acces(94, id(74)));
    await s.defaire(fusionId);
    expect(s.ligne("espaceClientMembre", 71)).toMatchObject({ retireMotif: "fusion" });
    expect(s.ligne("espaceClientMembre", 74)).toMatchObject({
      retireLe: expect.any(Date),
      retireMotif: "fusion",
    });
    expect(s.ligne("espaceClientLien", 84)?.["revokedAt"]).toEqual(expect.any(Date));
    expect(s.ligne("espaceClientSession", 94)?.["revokedAt"]).toEqual(expect.any(Date));
  });

  it("les membres de la fiche restée le demeurent, leurs sessions se ferment", async () => {
    const s = sceneAvecMembres();
    const { fusionId } = await s.fusionner();
    await s.defaire(fusionId);
    expect(s.ligne("espaceClientMembre", 73)).toMatchObject({ retireLe: null });
    expect(s.ligne("espaceClientLien", 83)).toMatchObject({ revokedAt: null });
    expect(s.ligne("espaceClientSession", 93)?.["revokedAt"]).toEqual(expect.any(Date));
  });
});

// ── 3. Les seuls créateurs d'accès ───────────────────────────────────────────

const CREE_UN_ACCES =
  /\.\s*espaceClient(?:Membre|Lien|Session)\s*\.\s*(?:create|upsert)|\bespaceClientMembres\s*:\s*\{\s*(?:create|connect|upsert)|insert\s+into\s+(?:"?public"?\.)?"?espace_client_/i;

describe("un accès ne se crée que dans les services de l'espace client", () => {
  it("membre, lien, session : un seul créateur chacun, l'effacement et l'export sont branchés", () => {
    const createurs = ["src", "scripts"].flatMap((racine) =>
      readdirSync(path.join(RACINE, racine), { recursive: true, encoding: "utf8" })
        .filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__") && !/\.spec\./.test(f))
        .map((f) => path.posix.join(racine, f.split(path.sep).join("/")))
        .filter((f) => CREE_UN_ACCES.test(lire(f))),
    );
    const SERVICES = "src/server/espace-client/acces/";
    expect(createurs.sort()).toEqual(
      ["entrer.ts", "inviter.ts", "liens.ts"].map((f) => SERVICES + f),
    );
    for (const modele of ["espaceClientMembre", "espaceClientLien", "espaceClientSession"]) {
      expect(lire("src/lib/rgpd-erase.ts")).toContain(`.${modele}.updateMany(`);
      expect(lire("src/lib/rgpd-dossier-client.ts")).toContain(`.${modele}.findMany(`);
    }
  }, 60_000);

  it.each([
    "await tx.espaceClientMembre.create({ data })",
    "prisma\n  .espaceClientLien\n  .createMany({ data })",
    "data: { espaceClientMembres: { create: { role } } }",
    'INSERT INTO "espace_client_sessions" ("id")',
  ])("contre-témoin : %s", (code) => {
    expect(CREE_UN_ACCES.test(code)).toBe(true);
  });
});
