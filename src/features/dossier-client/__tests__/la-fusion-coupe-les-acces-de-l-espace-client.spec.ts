// @vitest-environment node
/**
 * Fusion de fiches et espace client (ADR 0086, lot L2).
 *   1. Garde : toute table `espace_client_*` est traitée par la fusion ET par « Défaire », avant le
 *      déplacement des personnes. Une table ajoutée et oubliée fait échouer la PR.
 *   2. Comportement, sur la base en mémoire. Les clés et la cascade sont prouvées sur Postgres :
 *      `tests/integration/emails-manuels/espace-client-et-fusion.spec.ts`.
 *      Exceptions nommées, en ajout seul : le journal, qui ne se met pas à jour mais s'écrit (lot L6), et
 *      les restitutions figées, qui restent à la fiche où elles ont été publiées (lot L8).
 *   3. Seuls les services d'accès (lot L4) créent un accès ; une liste fermée de fichiers nomme ces tables.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { couperAccesAvantDefusion } from "../couper-acces-espace-client";
import { defaireFusion } from "../defaire-fusion";
import { fusionnerFiches } from "../fusionner";
import { dossierEnMemoire, fiche } from "./_dossier-en-memoire";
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

/**
 * Les seules tables que la fusion ne met PAS à jour : au journal, elle ajoute des lignes (`tracerAcces`) ;
 * les restitutions sont figées et se lisent par toutes les fiches du périmètre. Chacune n'est admise que si
 * un déclencheur refuse vraiment de la réécrire.
 */
const AJOUT_SEUL = ["espace_client_journal", "espace_client_restitutions"];
const refuseDeReecrire = (sql: string, table: string): boolean =>
  new RegExp(
    `CREATE TRIGGER "\\w+"\\s+BEFORE UPDATE OR DELETE\\s+ON "${table}"\\s+FOR EACH ROW`,
  ).test(sql.replace(/--.*$/gm, ""));
const TOUTES_LES_MIGRATIONS = readdirSync(path.join(RACINE, "prisma/migrations"), {
  withFileTypes: true,
})
  .filter((x) => x.isDirectory())
  .map((x) => lire(`prisma/migrations/${x.name}/migration.sql`))
  .join("\n");

const oubliees = (schema: string, coupe: string, fonction: string): string[] => {
  const traites = modelesTraites(coupe, fonction);
  return [...tablesDuSchema(schema)]
    .filter(([table, modele]) => !traites.has(modele) && !AJOUT_SEUL.includes(table))
    .map(([t]) => t);
};
/** La fonction, ou celles qu'elle appelle, écrit-elle au journal ? */
const trace = (coupe: string, fonction: string): boolean =>
  modelesTraites(
    coupe.replaceAll("await tracerAcces(", "await tx.trace.updateMany("),
    fonction,
  ).has("trace");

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

  it.each(AJOUT_SEUL)("%s : exception admise, un déclencheur refuse de la réécrire", (table) => {
    expect(tablesDuSchema(schema).has(table)).toBe(true);
    expect(refuseDeReecrire(TOUTES_LES_MIGRATIONS, table)).toBe(true);
    // Contre-témoin : le déclencheur en commentaire.
    const sans = TOUTES_LES_MIGRATIONS.replaceAll(`CREATE TRIGGER "${table}`, "-- $&");
    expect(sans).not.toBe(TOUTES_LES_MIGRATIONS);
    expect(refuseDeReecrire(sans, table)).toBe(false);
  });

  it("contre-témoin : une table que la fusion met à jour n'est pas en ajout seul", () => {
    expect(refuseDeReecrire(TOUTES_LES_MIGRATIONS, "espace_client_liens")).toBe(false);
  });

  it.each(PORTES)("%s écrit au journal", (_f, fonction) => {
    expect(trace(COUPE, fonction)).toBe(true);
    expect(trace(COUPE.replace("await tracerAcces(", "void ("), fonction)).toBe(false);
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
    emailHash: String(n).padStart(64, "0"),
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

describe("« Défaire » au milieu d'une chaîne de fusions (A dans B, puis B dans C)", () => {
  /** La scène, plus une fiche C qui a son propre membre et qui absorbe B. */
  async function chaine() {
    const s = sceneAvecMembres();
    const [c, contactC] = [id(50), id(51)];
    s.base.tables["client"]?.push(fiche({ raisonSociale: "Fiche C", id: c }));
    s.base.tables["clientContact"]?.push({ id: contactC, clientId: c, nom: "C", statut: "actif" });
    s.base.tables["espaceClientMembre"]?.push(s.membre(75, c, contactC));
    s.base.tables["espaceClientSession"]?.push(s.acces(95, id(75)));
    const { fusionId } = await s.fusionner();
    return { ...s, c, fusionId };
  }
  const versC = (s: Awaited<ReturnType<typeof chaine>>) =>
    fusionnerFiches(s.base.client as never, {
      absorbeeId: s.absorbanteId,
      absorbanteId: s.c,
      motif: MOTIF,
      reporterSiren: false,
      parAdminId: ADMIN,
    });

  it("ferme les sessions de la fiche où sont les personnes, sans retirer ses membres", async () => {
    const s = await chaine();
    await versC(s);
    expect(s.ligne("espaceClientSession", 95)).toMatchObject({ revokedAt: null });
    await couperAccesAvantDefusion(s.base.client as never, {
      absorbeeId: s.absorbeeId,
      absorbanteId: s.absorbanteId,
      contactsRendus: [s.contactId],
    });
    expect(s.ligne("espaceClientSession", 95)?.["revokedAt"]).toEqual(expect.any(Date));
    expect(s.ligne("espaceClientMembre", 75)).toMatchObject({ retireLe: null });
  });

  it("même si aucune personne n'est à rendre : la chaîne des fusions suffit", async () => {
    const s = await chaine();
    await versC(s);
    await couperAccesAvantDefusion(s.base.client as never, {
      absorbeeId: s.absorbeeId,
      absorbanteId: s.absorbanteId,
      contactsRendus: [],
    });
    expect(s.ligne("espaceClientSession", 95)?.["revokedAt"]).toEqual(expect.any(Date));
  });
});

describe("un interblocage est rejoué, sans effet double", () => {
  /** Les `n` premières transactions vont au bout, puis Postgres les annule. */
  function annulerLesPremieres(base: { client: Record<string, unknown> }, n: number) {
    const ouvrir = base.client["$transaction"] as (f: (tx: unknown) => unknown) => Promise<unknown>;
    let essais = 0;
    const db = {
      $transaction: (f: (tx: unknown) => Promise<unknown>) =>
        ouvrir(async (tx) => {
          const r = await f(tx);
          essais += 1;
          if (essais <= n) throw Object.assign(new Error("deadlock detected"), { code: "P2034" });
          return r;
        }),
    };
    return { db: db as never, essais: () => essais };
  }

  it("fusion puis « Défaire » : une seule fusion, un seul journal", async () => {
    const s = sceneAvecMembres();
    const e = {
      absorbeeId: s.absorbeeId,
      absorbanteId: s.absorbanteId,
      motif: MOTIF,
      reporterSiren: false,
      parAdminId: ADMIN,
    };
    const un = annulerLesPremieres(s.base, 1);
    const { fusionId } = await fusionnerFiches(un.db, e);
    expect(un.essais()).toBe(2);
    expect(s.base.tables["clientFusion"]).toHaveLength(1);

    const avant = s.base.tables["rencontreRattachementEvenement"]?.length ?? 0;
    const deux = annulerLesPremieres(s.base, 1);
    const rendu = await defaireFusion(deux.db, { fusionId, motif: MOTIF, parAdminId: ADMIN });
    expect(deux.essais()).toBe(2);
    expect(s.base.tables["rencontreRattachementEvenement"]).toHaveLength(avant + rendu.rencontres);
  });

  it("un refus métier n'est jamais rejoué", async () => {
    const s = sceneAvecMembres();
    const { fusionId } = await s.fusionner();
    await s.defaire(fusionId);
    const avant = s.base.transactions;
    await expect(s.defaire(fusionId)).rejects.toThrow(/déjà défaite/);
    expect(s.base.transactions).toBe(avant + 1);
  });
});

// ── 3. Les seuls créateurs d'accès ───────────────────────────────────────────

const CREE_UN_ACCES =
  /\.\s*espaceClient(?:Membre|Lien|Session|Journal)\s*\.\s*(?:create|upsert)|\bespaceClientMembres\s*:\s*\{\s*(?:create|connect|upsert)|insert\s+into\s+(?:"?public"?\.)?"?espace_client_/i;

/** Toute mention d'une des quatre tables : accesseur, type, relation ou nom SQL. */
const NOMME_UN_ACCES = /espace_?client_?(?:membre|lien|session|journal)/i;

/** Les SEULS fichiers qui peuvent nommer ces tables. Un ajout se justifie en relecture. */
const SERVICES = "src/server/espace-client/";
const CREATEURS = ["entrer.ts", "inviter.ts", "journal.ts", "liens.ts"].map(
  (f) => `${SERVICES}acces/${f}`,
);
const FICHIERS_PERMIS = [
  `${DOSSIER}couper-acces-espace-client.ts`,
  "src/lib/rgpd-dossier-client.ts",
  "src/lib/rgpd-erase.ts",
  // L5 : `console.ts` et `rouvrir.ts` lisent les listes de la fiche ; `modifier.ts` change rôle et adresse,
  // crée via `liens.ts`.
  ...[
    "console.ts",
    "demander.ts",
    "membre.ts",
    "modifier.ts",
    // L10 : relit la session et le membre sous verrou ; crée par `inviter.ts` et `liens.ts`.
    "responsable.ts",
    "retirer.ts",
    "rouvrir.ts",
    "session.ts",
  ].map((f) => `${SERVICES}acces/${f}`),
  ...CREATEURS,
  // L7, en LECTURE : « Mon compte » relit l'adresse invitée ; le téléchargement relit le rôle avant de servir.
  `${SERVICES}lecture/compte.ts`,
  // L10, en LECTURE : les personnes de l'espace, pour le Responsable.
  `${SERVICES}lecture/personnes.ts`,
  `${SERVICES}pieces/servir.ts`,
  // Le libellé d'un bloquant : supprimer une fiche ou une personne qui a eu un accès est refusé.
  `${DOSSIER}suppression-manuelle.ts`,
  // Une rencontre ne se montre qu’au membre qui y est invité : relit son accès.
  `${SERVICES}lecture/rencontres.ts`,
  // Le NOM du gabarit d'e-mail « espace-client-lien », pas la table.
  "src/lib/email/templates/espace-client-acces.tsx",
  "src/lib/email/templates/espace-client-noms.ts",
  "src/lib/email/templates/index.tsx",
  "src/server/email/outbox-policy.ts",
  // Le nom du cookie de session, pas la table.
  `${SERVICES}routes.ts`,
].sort();

describe("un accès ne se crée que dans les services de l'espace client", () => {
  const sources = ["src", "scripts"].flatMap((racine) =>
    readdirSync(path.join(RACINE, racine), { recursive: true, encoding: "utf8" })
      .map((f) => `${racine}/${f.replaceAll("\\", "/")}`)
      .filter((f) => /\.(?:[cm]?[jt]sx?|sql|sh|ps1|py)$/.test(f))
      .filter((f) => !f.includes("__tests__") && !/\.(?:spec|test)\./.test(f))
      .filter((f) => NOMME_UN_ACCES.test(lire(f))),
  );

  it("seule la liste fermée nomme les tables d'accès", () => {
    expect(sources.sort()).toEqual(FICHIERS_PERMIS);
  });

  it("un créateur par table, et l'effacement comme l'export sont branchés", () => {
    expect(sources.filter((f) => CREE_UN_ACCES.test(lire(f)))).toEqual(CREATEURS);
    expect(lire("src/lib/rgpd-erase.ts")).toContain("retirerPersonnesEspaceClient(");
    for (const modele of ["espaceClientMembre", "espaceClientLien", "espaceClientSession"]) {
      expect(lire(`${DOSSIER}couper-acces-espace-client.ts`)).toContain(`.${modele}.updateMany(`);
      expect(lire("src/lib/rgpd-dossier-client.ts")).toContain(`.${modele}.findMany(`);
    }
    // L'export ne LIT que les lignes des accès de la personne, sans se fier au seul tri qui suit.
    expect(lire("src/lib/rgpd-dossier-client.ts")).toMatch(
      /\.espaceClientJournal\.findMany\(\{\s*where: desAcces,/,
    );
  });

  it("personne ne réécrit ni ne supprime une ligne du journal : aucune purge", () => {
    const efface =
      /espaceClientJournal\s*\.\s*(?:update|delete|upsert)|(?:update|delete\s+from|truncate(?:\s+table)?)\s+(?:"?public"?\.)?"?espace_client_journal/i;
    expect(sources.filter((f) => efface.test(lire(f)))).toEqual([]);
    expect(efface.test("tx.espaceClientJournal.deleteMany({})")).toBe(true);
    expect(efface.test('DELETE FROM "espace_client_journal"')).toBe(true);
  });

  it.each([
    "const table = prisma.espaceClientMembre;",
    'prisma["espaceClientLien"][geste]({ data })',
    "import type { EspaceClientSession } from './x';",
    "include: { espaceClientMembres: true }",
    'COPY "espace_client_sessions" FROM STDIN',
    "tx.espaceClientJournal.findMany()",
  ])("contre-témoin, une simple mention suffit : %s", (code) => {
    expect(NOMME_UN_ACCES.test(code)).toBe(true);
  });

  it("contre-témoin : le dossier `espace-client` et ses rôles ne sont pas une mention", () => {
    expect(NOMME_UN_ACCES.test("espace-client/acces-membre.ts")).toBe(false);
    expect(NOMME_UN_ACCES.test("ROLES_ESPACE_CLIENT, espace_client.actif")).toBe(false);
  });

  it.each([
    "await tx.espaceClientMembre.create({ data })",
    "prisma\n  .espaceClientLien\n  .createMany({ data })",
    "data: { espaceClientMembres: { create: { role } } }",
    'INSERT INTO "espace_client_sessions" ("id")',
    "tx.espaceClientJournal.createMany({ data })",
  ])("contre-témoin : %s", (code) => {
    expect(CREE_UN_ACCES.test(code)).toBe(true);
  });
});
