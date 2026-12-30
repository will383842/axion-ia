// PR-2 (#2464 pt 27) : registre étendu, mode contrôle de la rotation, inventaire. Valeurs et clés FICTIVES ; aucune base.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  CAS_SPECIAUX,
  COLONNES_CHIFFREES,
  COLONNES_JSON,
  colonnesALire,
  colonnesReecrivables,
  type ColonneChiffree,
} from "@/lib/pii-colonnes-chiffrees";
import { chiffrerOctetsPii, cleQuiDechiffre, encryptPii } from "@/lib/pii-crypto";

import {
  inventaireColonnesChiffrees,
  nomsSqlDuRegistre,
  requeteComptage,
  typeDe,
  type ClientInventaire,
  type ModeleDmmf,
} from "../inventaire-colonnes-chiffrees";
import {
  conclusion,
  controlePii,
  rotationPii,
  type ClientRotation,
  type RapportRotation,
} from "../rotation-cle-pii";
import { controleJson, rotationJson } from "../rotation-cle-json";

import { fauxClientSql } from "./faux-client-json";

const ANCIENNE = randomBytes(32).toString("hex");
const NOUVELLE = randomBytes(32).toString("hex");
const AUTRE = randomBytes(32).toString("hex");

function sousCle(courante: string, lecture?: string): void {
  process.env.PII_ENCRYPTION_KEY = courante;
  if (lecture) process.env.PII_ENCRYPTION_KEYS_LECTURE = lecture;
  else delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
}

afterEach(() => {
  delete process.env.PII_ENCRYPTION_KEY;
  delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
  delete process.env.PII_CONTROLE_SEL;
});

// ─── Registre ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Extrait de `prisma/schema.prisma` : type de chaque champ d'un modèle, et si la clé primaire y est déclarée. */
function lireSchema(): Map<string, { champs: Map<string, string>; idSimple: Set<string> }> {
  const texte = readFileSync(resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
  const modeles = new Map<string, { champs: Map<string, string>; idSimple: Set<string> }>();
  for (const bloc of texte.matchAll(/^model (\w+) \{\n([\s\S]*?)\n\}/gm)) {
    const champs = new Map<string, string>();
    const idSimple = new Set<string>();
    for (const ligne of bloc[2]!.split("\n")) {
      const m = /^ {2}(\w+)\s+([A-Za-z]+)(\?|\[\])?\s*(.*)$/.exec(ligne);
      if (!m) continue;
      champs.set(m[1]!, m[2]!);
      if (/@id\b/.test(m[4] ?? "")) idSimple.add(m[1]!);
    }
    modeles.set(bloc[1]!, { champs, idSimple });
  }
  return modeles;
}

const enMajuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

describe("registre COLONNES_CHIFFREES (PR-2)", () => {
  it("aucun doublon modèle.champ", () => {
    const noms = colonnesALire().map((c) => `${c.modele}.${c.champ}`);
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("couvre chaque famille relevée par l'audit, en plus des 7 tables d'apporteurs", () => {
    const modeles = new Set([...colonnesALire(), ...COLONNES_JSON].map((c) => c.modele));
    for (const attendu of [
      "apporteurReseau",
      "presentationEntreprise",
      "apporteurMessageRecu",
      "pieceApporteurContenu",
      "apporteurChangementIban",
      "apporteurChangementIbanRib",
      "apporteurIbanHistorique",
      "submission",
      "submissionInboundReply",
      "customerReview",
      "jobApplication",
      "jobApplicationReply",
      "jobApplicationInboundReply",
      "podcastRequest",
      "trainer",
      "demandeChangementFormateur",
      "trainee",
      "clientNote",
      "compteRendu",
      "rapportAvantAudit",
      "tourDemande",
      "contactGuideReseau",
      "auditTerrainEvenement",
      "auditTerrainRapport",
      "emailManuel",
      "teamQuestionnaireInvite",
      "adminUser",
      "setting",
    ]) {
      expect(modeles.has(attendu), attendu).toBe(true);
    }
  });

  it("chaque entrée correspond à un modèle, un champ et une clé réels du schéma Prisma", () => {
    const schema = lireSchema();
    for (const c of colonnesALire()) {
      const modele = schema.get(enMajuscule(c.modele));
      expect(modele, `modèle ${c.modele}`).toBeDefined();
      const typeChamp = modele!.champs.get(c.champ);
      expect(typeChamp, `${c.modele}.${c.champ}`).toBeDefined();
      expect(modele!.champs.has(c.cle), `clé ${c.modele}.${c.cle}`).toBe(true);
      if (!c.nonParcourable) {
        expect(modele!.idSimple.has(c.cle), `${c.modele}.${c.cle} @id`).toBe(true);
      }
      if (c.majAt) expect(modele!.champs.get(c.majAt), `${c.modele}.${c.majAt}`).toBe("DateTime");
      if (c.format === "octets") expect(typeChamp).toBe("Bytes");
      else expect(typeChamp).toBe("String");
    }
  });

  it("toute colonne réécrite d'un modèle à `@updatedAt` le remet tel quel (purge RGPD sur l'inactivité)", () => {
    const texte = readFileSync(resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
    for (const c of colonnesReecrivables()) {
      const bloc = new RegExp(`^model ${enMajuscule(c.modele)} \\{\\n([\\s\\S]*?)\\n\\}`, "m").exec(
        texte,
      );
      const auto = /^\s+(\w+)\s+DateTime[^\n]*@updatedAt/m.exec(bloc?.[1] ?? "")?.[1];
      expect(c.majAt, `${c.modele}.${c.champ}`).toBe(auto);
    }
  });

  it("v2 : toute entrée porte son AAD ; v1 et octets n'en ont pas", () => {
    for (const c of colonnesALire()) {
      if (c.format === "v2") expect(c.aad, `${c.modele}.${c.champ}`).toBeTypeOf("function");
      else expect(c.aad, `${c.modele}.${c.champ}`).toBeUndefined();
    }
  });

  it("AAD vérifiées contre le code qui écrit (Trainer au singulier, demande, Tour de France, 2FA)", () => {
    const trouver = (modele: string, champ: string): ColonneChiffree =>
      colonnesALire().find((c) => c.modele === modele && c.champ === champ)!;
    expect(trouver("trainer", "iban").aad!({ id: "T1" })).toBe("trainer:T1:iban");
    expect(trouver("demandeChangementFormateur", "valeur").aad!({ id: "D1" })).toBe(
      "demande:D1:iban",
    );
    for (const champ of ["nom", "email", "telephone"]) {
      expect(trouver("tourDemande", champ).aad!({ id: "peu importe" })).toBe(
        `tour_demandes:${champ}`,
      );
    }
    expect(trouver("adminUser", "twoFactorSecret").aad!({ id: "U1" })).toBe(
      "admin_users:U1:two_factor_secret",
    );
  });

  it("une valeur chiffrée avec l'AAD du code se relit avec celle du registre (v2)", () => {
    sousCle(NOUVELLE);
    const iban = encryptPii("FR0000000000000000000000000", {
      aad: "trainer:T1:iban",
      cleExigee: true,
    });
    const col = colonnesALire().find((c) => c.modele === "trainer")!;
    expect(cleQuiDechiffre(iban, col.aad!({ id: "T1" }))).toBe("courante");
    expect(cleQuiDechiffre(iban, col.aad!({ id: "T2" }))).toBeNull();
  });

  it("les colonnes non réécrivables sont dites et exclues de la réécriture", () => {
    const exclues = colonnesALire().filter((c) => c.nonReecrivable || c.nonParcourable);
    expect(exclues.length).toBeGreaterThan(0);
    const ok = new Set(colonnesReecrivables());
    for (const c of exclues) expect(ok.has(c)).toBe(false);
    // Les JSON ne sont plus des cas spéciaux : ils ont leur propre liste, réécrite feuille par feuille.
    expect(CAS_SPECIAUX.map((c) => c.genre)).toEqual(["cle-double", "r2", "r2"]);
    const json = new Set(COLONNES_JSON.map((c) => `${c.modele}.${c.champ}`));
    for (const c of colonnesALire()) expect(json.has(`${c.modele}.${c.champ}`)).toBe(false);
  });
});

// ─── Faux client en mémoire ────────────────────────────────────────────────────────────────────────────────────────

type Ligne = Record<string, unknown>;

function fauxClient(tables: Record<string, Ligne[]>) {
  const traces = { ecritures: 0, lectures: 0 };
  const client: Record<string, unknown> = {
    $executeRawUnsafe: async () => 0,
    $transaction: async (f: (tx: unknown) => Promise<unknown>) => f(client),
  };
  for (const modele of Object.keys(tables)) {
    client[modele] = {
      findMany: async (a: { where?: Ligne; orderBy: Ligne; take: number }) => {
        traces.lectures += 1;
        const cle = Object.keys(a.orderBy)[0] as string;
        const gt = (a.where?.[cle] as { gt?: string } | undefined)?.gt;
        return [...(tables[modele] ?? [])]
          .filter((l) => gt === undefined || String(l[cle]) > gt)
          .sort((x, y) => String(x[cle]).localeCompare(String(y[cle])))
          .slice(0, a.take);
      },
      findUnique: async (a: { where: Ligne }) => {
        const [k, v] = Object.entries(a.where)[0] as [string, unknown];
        return (tables[modele] ?? []).find((l) => l[k] === v) ?? null;
      },
      updateMany: async (a: { where: Ligne; data: Ligne }) => {
        const trouve = (tables[modele] ?? []).filter((l) =>
          Object.entries(a.where).every(([k, v]) =>
            Buffer.isBuffer(v)
              ? Buffer.isBuffer(l[k]) && (l[k] as Buffer).equals(v)
              : v instanceof Date
                ? l[k] instanceof Date && (l[k] as Date).getTime() === v.getTime()
                : l[k] === v,
          ),
        );
        for (const l of trouve) Object.assign(l, a.data);
        traces.ecritures += trouve.length;
        return { count: trouve.length };
      },
    };
  }
  return { client: client as unknown as ClientRotation, traces };
}

const COL_V1: ColonneChiffree = {
  modele: "clientNote",
  cle: "id",
  champ: "contenuChiffre",
  format: "v1",
};
const COL_V2: ColonneChiffree = {
  modele: "trainer",
  cle: "id",
  champ: "iban",
  format: "v2",
  aad: (l) => `trainer:${l.id}:iban`,
};
const COL_OCT: ColonneChiffree = {
  modele: "trainerDocumentContenu",
  cle: "trainerDocumentId",
  champ: "octets",
  format: "octets",
};
const COL_JSON = COLONNES_JSON.find((c) => c.modele === "rapportAvantAudit")!;
const tableJson = (lignes: Ligne[]) => ({
  rapports_avant_audit: { cle: "id", colonne: "propositions_fiche", lignes },
});
/** La table `rapportAvantAudit` vue par le SQL : la colonne porte son nom SQL. */
const lignesJson = (): Ligne[] => {
  sousCle(ANCIENNE);
  const chiffre = encryptPii("proposition fictive");
  sousCle(NOUVELLE, ANCIENNE);
  return [
    { id: "r1", propositions_fiche: { v: 1, chiffre } },
    { id: "r2", propositions_fiche: null },
  ];
};
const COL_COMPOSEE: ColonneChiffree = {
  modele: "transcriptionSegment",
  cle: "transcriptionId",
  champ: "texte",
  format: "v1",
  nonParcourable: "clé composée : test",
};

const CLAIRS = { n1: "Note fictive un", n2: "Note fictive deux", n3: "Note fictive trois" };

function tablesSousAncienne(): Record<string, Ligne[]> {
  sousCle(ANCIENNE);
  const tables = {
    clientNote: [
      { id: "n3", contenuChiffre: encryptPii(CLAIRS.n3) },
      { id: "n1", contenuChiffre: encryptPii(CLAIRS.n1) },
      { id: "n2", contenuChiffre: encryptPii(CLAIRS.n2) },
    ],
    trainer: [
      {
        id: "t1",
        iban: encryptPii("FR0000000000000000000000000", {
          aad: "trainer:t1:iban",
          cleExigee: true,
        }),
      },
    ],
    trainerDocumentContenu: [
      { trainerDocumentId: "d1", octets: chiffrerOctetsPii(Buffer.from("octets fictifs")) },
    ],
    transcriptionSegment: [
      { transcriptionId: "x1", ordre: 1, texte: encryptPii("parole fictive") },
    ],
  };
  sousCle(NOUVELLE, ANCIENNE);
  return tables;
}

// ─── Mode contrôle ────────────────────────────────────────────────────────────────────────────────────────────────

describe("controlePii (--controle)", () => {
  let tables: Record<string, Ligne[]>;
  beforeEach(() => {
    tables = tablesSousAncienne();
  });
  const COLONNES = [COL_V1, COL_V2, COL_OCT, COL_COMPOSEE];

  it("lecture seule : aucune écriture, et ni clair ni chiffré dans le journal", async () => {
    const { client, traces } = fauxClient(tables);
    const lignes: string[] = [];
    const avant = JSON.stringify(tables);
    const r = await controlePii({ client, colonnes: COLONNES, journal: (l) => lignes.push(l) });
    expect(traces.ecritures).toBe(0);
    expect(JSON.stringify(tables)).toBe(avant);
    const sortie = lignes.join("\n") + JSON.stringify(r);
    for (const clair of Object.values(CLAIRS)) expect(sortie).not.toContain(clair);
    expect(sortie).not.toContain("fictive");
    expect(sortie).not.toContain("fictifs");
    expect(sortie).not.toContain("enc:v");
    expect(sortie).not.toContain("FR000");
  });

  it("compte les valeurs par colonne, signale la clé composée sans l'inventer", async () => {
    const { client } = fauxClient(tables);
    const r = await controlePii({ client, colonnes: COLONNES });
    const par = (champ: string) => r.colonnes.find((c) => c.champ === champ)!;
    expect(par("contenuChiffre")).toMatchObject({ lues: 3, valeurs: 3, illisibles: 0 });
    expect(par("iban")).toMatchObject({ valeurs: 1 });
    expect(par("octets")).toMatchObject({ valeurs: 1 });
    const json = fauxClientSql(tableJson(lignesJson()));
    const [j] = await controleJson({ client: json.client, colonnes: [COL_JSON] });
    expect(j).toMatchObject({ champ: "propositionsFiche", valeurs: 1, illisibles: 0 });
    expect(json.traces.ecritures).toBe(0);
    expect(par("texte")).toMatchObject({ lues: 0, valeurs: 0, empreinte: null });
    expect(par("texte").ignoree).toContain("clé composée");
    expect(r.empreinteGlobale).toMatch(/^[0-9a-f]{64}$/);
  });

  it("empreintes IDENTIQUES avant et après la rotation, alors que les chiffrés ont changé", async () => {
    const { client } = fauxClient(tables);
    const avant = await controlePii({ client, colonnes: COLONNES });
    const chiffreAvant = tables.clientNote!.map((l) => l.contenuChiffre);

    const rot = await rotationPii({
      client,
      colonnes: COLONNES.filter((c) => !c.nonParcourable),
      mode: "appliquer",
    });
    expect(rot.colonnes.find((c) => c.champ === "contenuChiffre")).toMatchObject({ reecrites: 3 });
    // Les chiffrés ont bien bougé (courante) ; les JSON sont vus plus bas (`controleJson`).
    for (const l of tables.clientNote!) {
      expect(cleQuiDechiffre(l.contenuChiffre as string)).toBe("courante");
    }
    expect(tables.clientNote!.map((l) => l.contenuChiffre)).not.toEqual(chiffreAvant);
    const apres = await controlePii({ client, colonnes: COLONNES });
    expect(apres).toEqual(avant);

    const lignes = lignesJson();
    const json = fauxClientSql(tableJson(lignes));
    const jsonAvant = await controleJson({ client: json.client, colonnes: [COL_JSON] });
    await rotationJson({ client: json.client, colonnes: [COL_JSON], mode: "appliquer" });
    expect(json.traces.ecritures).toBe(1);
    expect(await controleJson({ client: json.client, colonnes: [COL_JSON] })).toEqual(jsonAvant);
  });

  it("l'empreinte change si un seul clair change, et ne dépend pas de l'ordre de lecture", async () => {
    const { client } = fauxClient(tables);
    const base = await controlePii({ client, colonnes: [COL_V1] });

    tables.clientNote!.reverse();
    expect(await controlePii({ client, colonnes: [COL_V1] })).toEqual(base);

    sousCle(NOUVELLE, ANCIENNE);
    tables.clientNote![0]!.contenuChiffre = encryptPii("Un autre clair fictif");
    const change = await controlePii({ client, colonnes: [COL_V1] });
    expect(change.colonnes[0]!.empreinte).not.toBe(base.colonnes[0]!.empreinte);
    expect(change.colonnes[0]!.valeurs).toBe(base.colonnes[0]!.valeurs);
  });

  it("une valeur illisible (clé inconnue) est comptée, jamais hachée ni listée", async () => {
    sousCle(AUTRE);
    const etrangere = encryptPii("Clair d'une autre clé");
    sousCle(NOUVELLE, ANCIENNE);
    tables.clientNote!.push({ id: "n4", contenuChiffre: etrangere });
    const { client } = fauxClient(tables);
    const lignes: string[] = [];
    const r = await controlePii({ client, colonnes: [COL_V1], journal: (l) => lignes.push(l) });
    expect(r.colonnes[0]).toMatchObject({ lues: 4, valeurs: 3, illisibles: 1 });
    expect(lignes.join("\n")).not.toContain("n4");
  });

  it("v2 : une AAD qui ne correspond pas à la ligne rend la valeur illisible", async () => {
    tables.trainer![0]!.id = "t-autre";
    const { client } = fauxClient(tables);
    const r = await controlePii({ client, colonnes: [COL_V2] });
    expect(r.colonnes[0]).toMatchObject({ valeurs: 0, illisibles: 1 });
  });

  it("PII_CONTROLE_SEL : empreinte à clé, stable pour un même sel, différente sans sel", async () => {
    const { client } = fauxClient(tables);
    const sans = await controlePii({ client, colonnes: [COL_V1] });
    process.env.PII_CONTROLE_SEL = "sel-fictif";
    const avec1 = await controlePii({ client, colonnes: [COL_V1] });
    const avec2 = await controlePii({ client, colonnes: [COL_V1] });
    expect(avec1).toEqual(avec2);
    expect(avec1.colonnes[0]!.empreinte).not.toBe(sans.colonnes[0]!.empreinte);
  });

  it("--table limite le contrôle à un modèle", async () => {
    const { client } = fauxClient(tables);
    const r = await controlePii({ client, colonnes: COLONNES, table: "trainer" });
    expect(r.colonnes.map((c) => c.modele)).toEqual(["trainer"]);
  });
});

describe("rotationPii : colonnes JSON et clé composée (PR-2)", () => {
  it("JSON : comptée sans écriture en essai, réécrite feuille seule en appliquer", async () => {
    const lignes = lignesJson();
    const avant = JSON.stringify(lignes);
    const { client, traces } = fauxClientSql(tableJson(lignes));
    const [essai] = await rotationJson({ client, colonnes: [COL_JSON] });
    expect(essai).toMatchObject({ lues: 1, lecture: 1, reecrites: 0 });
    expect(traces.ecritures).toBe(0);
    expect(JSON.stringify(lignes)).toBe(avant);
    const [applique] = await rotationJson({ client, colonnes: [COL_JSON], mode: "appliquer" });
    expect(applique).toMatchObject({ lecture: 1, reecrites: 1 });
    const doc = lignes[0]!.propositions_fiche as { v: number; chiffre: string };
    expect(doc.v).toBe(1);
    expect(cleQuiDechiffre(doc.chiffre)).toBe("courante");
  });

  it("clé primaire composée : signalée « ignorée », jamais comptée « 0 à traiter »", async () => {
    const tables = tablesSousAncienne();
    const { client, traces } = fauxClient(tables);
    const lignes: string[] = [];
    const r = await rotationPii({
      client,
      colonnes: [COL_COMPOSEE],
      mode: "appliquer",
      journal: (l) => lignes.push(l),
    });
    expect(r.colonnes[0]).toMatchObject({ lues: 0, lecture: 0 });
    expect(r.colonnes[0]!.ignoree).toContain("composée");
    expect(lignes.join("\n")).toContain("IGNORÉE");
    expect(traces.ecritures).toBe(0);
    expect(traces.lectures).toBe(0);
  });
});

// ─── Inventaire ───────────────────────────────────────────────────────────────────────────────────────────────────

const MODELES: ModeleDmmf[] = [
  {
    name: "ClientNote",
    dbName: "client_notes",
    fields: [
      { name: "id", dbName: null },
      { name: "contenuChiffre", dbName: "contenu_chiffre" },
    ],
  },
  { name: "Setting", dbName: "settings", fields: [{ name: "value", dbName: null }] },
];
const REGISTRE_MINI: ColonneChiffree[] = [
  { modele: "clientNote", cle: "id", champ: "contenuChiffre", format: "v1" },
  { modele: "setting", cle: "key", champ: "value", format: "v1" },
];

describe("inventaire des colonnes chiffrées", () => {
  it("typeDe : texte, citext, json, bytea ; le reste est ignoré", () => {
    expect(typeDe("text", "text")).toBe("texte");
    expect(typeDe("character varying", "varchar")).toBe("texte");
    expect(typeDe("USER-DEFINED", "citext")).toBe("texte");
    expect(typeDe("jsonb", "jsonb")).toBe("json");
    expect(typeDe("json", "json")).toBe("json");
    expect(typeDe("bytea", "bytea")).toBe("octets");
    expect(typeDe("integer", "int4")).toBeNull();
    expect(typeDe("timestamp without time zone", "timestamp")).toBeNull();
  });

  it("requêtes de comptage : des count(*) seulement, jamais la valeur d'une colonne", () => {
    for (const type of ["texte", "json", "octets"] as const) {
      const sql = requeteComptage({ table: 't"x', colonne: "c", type });
      expect(sql.startsWith("SELECT count(*)")).toBe(true);
      expect(sql).not.toMatch(/SELECT\s+"c"/i);
      expect(sql).toContain('"t""x"');
      expect(sql).not.toMatch(/insert|update|delete|alter|drop/i);
    }
    expect(requeteComptage({ table: "t", colonne: "c", type: "octets" })).toContain("41584231");
    expect(requeteComptage({ table: "t", colonne: "c", type: "texte" })).toContain("enc:v2:");
  });

  it("nomsSqlDuRegistre : @@map et @map, et entrée inconnue signalée sans être devinée", () => {
    const { sql, inconnues } = nomsSqlDuRegistre(MODELES, [
      ...REGISTRE_MINI,
      { modele: "fantome", cle: "id", champ: "x", format: "v1" },
      { modele: "clientNote", cle: "id", champ: "nExistePas", format: "v1" },
    ]);
    expect([...sql].sort()).toEqual(["client_notes.contenu_chiffre", "settings.value"]);
    expect(inconnues).toEqual(["fantome.x", "clientNote.nExistePas"]);
  });

  function fauxInventaire(
    colonnes: Array<{
      table_name: string;
      column_name: string;
      data_type: string;
      udt_name: string;
    }>,
    comptes: Record<string, Partial<Record<"lignes" | "v1" | "v2" | "contient" | "axb1", number>>>,
  ) {
    const requetes: string[] = [];
    const client: ClientInventaire = {
      $queryRawUnsafe: (async (sql: string) => {
        requetes.push(sql);
        if (sql.includes("information_schema")) return colonnes;
        const cible = Object.keys(comptes).find((k) => {
          const [t, c] = k.split(".") as [string, string];
          return sql.includes(`FROM "${t}"`) && sql.includes(`"${c}"`);
        });
        const n = (cible ? comptes[cible] : undefined) ?? {};
        return [
          {
            lignes: n.lignes ?? 0,
            v1: n.v1 ?? 0,
            v2: n.v2 ?? 0,
            contient: n.contient ?? 0,
            axb1: n.axb1 ?? 0,
          },
        ];
      }) as ClientInventaire["$queryRawUnsafe"],
    };
    return { client, requetes };
  }

  const COLS = [
    {
      table_name: "client_notes",
      column_name: "contenu_chiffre",
      data_type: "text",
      udt_name: "text",
    },
    { table_name: "client_notes", column_name: "id", data_type: "uuid", udt_name: "uuid" },
    { table_name: "settings", column_name: "value", data_type: "jsonb", udt_name: "jsonb" },
    { table_name: "mystere", column_name: "secret", data_type: "bytea", udt_name: "bytea" },
    { table_name: "mystere", column_name: "note", data_type: "text", udt_name: "text" },
  ];

  it("colonne chiffrée absente du registre : signalée (le script sortira en erreur)", async () => {
    const { client, requetes } = fauxInventaire(COLS, {
      "client_notes.contenu_chiffre": { lignes: 5, v1: 5, contient: 5 },
      "settings.value": { lignes: 3, contient: 1 },
      "mystere.secret": { lignes: 2, axb1: 2 },
    });
    const lignes: string[] = [];
    const r = await inventaireColonnesChiffrees({
      client,
      modeles: MODELES,
      registre: REGISTRE_MINI,
      journal: (l) => lignes.push(l),
    });
    expect(r.absentes).toEqual(["mystere.secret"]);
    expect(r.inconnues).toEqual([]);
    expect(r.comptages.map((c) => `${c.table}.${c.colonne}`)).toEqual([
      "client_notes.contenu_chiffre",
      "settings.value",
      "mystere.secret",
    ]);
    expect(lignes.join("\n")).toContain(
      "mystere.secret [octets] : lignes=2 v1=0 v2=0 contient=0 axb1=2 ABSENTE",
    );
    // Lecture seule : une requête de colonnes + une par colonne texte/JSON/binaire, toutes des SELECT.
    expect(requetes).toHaveLength(1 + 4);
    for (const sql of requetes) expect(sql.startsWith("SELECT")).toBe(true);
  });

  it("tout est au registre : rien d'absent ; registre sans trace : avertissement seulement", async () => {
    const { client } = fauxInventaire(COLS.slice(0, 3), {
      "client_notes.contenu_chiffre": { lignes: 5, v1: 5, contient: 5 },
    });
    const r = await inventaireColonnesChiffrees({
      client,
      modeles: MODELES,
      registre: REGISTRE_MINI,
    });
    expect(r.absentes).toEqual([]);
    expect(r.sansTrace).toEqual(["settings.value"]);
  });

  it("ne rend ni ne journalise jamais de valeur", async () => {
    const { client } = fauxInventaire(COLS, {
      "client_notes.contenu_chiffre": { lignes: 1, v1: 1 },
    });
    const lignes: string[] = [];
    const r = await inventaireColonnesChiffrees({
      client,
      modeles: MODELES,
      registre: REGISTRE_MINI,
      journal: (l) => lignes.push(l),
    });
    expect(lignes.join("\n") + JSON.stringify(r)).not.toMatch(/enc:v[12]:[0-9a-f]/);
  });
});

// ─── Conclusion du journal ────────────────────────────────────────────────────────────────────────────────────────

describe("conclusion : jamais « plus aucune valeur » tant qu'il reste du non couvert", () => {
  const PROPRE: RapportRotation = { mode: "essai", colonnes: [] };
  const RASSURANT = /Plus aucune valeur/;

  it("les cas spéciaux sont annoncés et interdisent de conclure", () => {
    const lignes = conclusion(PROPRE);
    for (const c of CAS_SPECIAUX)
      expect(lignes.join("\n")).toContain(`NON COUVERT [${c.genre}] ${c.nom}`);
    expect(lignes.join("\n")).not.toMatch(RASSURANT);
    expect(lignes.at(-1)).toContain("ne retirez pas l'ancienne clé");
  });

  it("les tables à déclencheur sont des colonnes non réécrites", () => {
    const bloquees = COLONNES_CHIFFREES.filter((c) => c.nonReecrivable).map((c) => c.modele);
    expect([...new Set(bloquees)].sort()).toEqual([
      "auditTerrainEvenement",
      "auditTerrainRapport",
      "enregistrementConsentement",
      "fait",
    ]);
  });

  it("ne conclut que sans cas spécial, sans filtre et sans reste", () => {
    expect(conclusion(PROPRE, []).join()).toMatch(RASSURANT);
    expect(conclusion(PROPRE, [], "fait").join()).not.toMatch(RASSURANT);
  });
});
