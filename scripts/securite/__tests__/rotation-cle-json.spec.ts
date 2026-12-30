// Rotation de la clé : chiffrés rangés dans un JSON. Valeurs et clés FICTIVES ; aucune base.
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { COLONNES_JSON, type ColonneJsonChiffree } from "@/lib/pii-colonnes-chiffrees";
import { cleQuiDechiffre, decryptPii, encryptPii } from "@/lib/pii-crypto";

import { cheminDeclare, controleJson, rotationJson, trouverFeuilles } from "../rotation-cle-json";

import { fauxClientSql, type TableJson } from "./faux-client-json";

const ANCIENNE = randomBytes(32).toString("hex");
const NOUVELLE = randomBytes(32).toString("hex");
const AUTRE = randomBytes(32).toString("hex");

function sousCle(courante: string, lecture?: string): void {
  process.env.PII_ENCRYPTION_KEY = courante;
  if (lecture) process.env.PII_ENCRYPTION_KEYS_LECTURE = lecture;
  else delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
}

function chiffre(cle: string, clair: string): string {
  sousCle(cle);
  const c = encryptPii(clair);
  sousCle(NOUVELLE, ANCIENNE);
  return c;
}

beforeEach(() => sousCle(NOUVELLE, ANCIENNE));
afterEach(() => {
  delete process.env.PII_ENCRYPTION_KEY;
  delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
});

const SUBMISSION = COLONNES_JSON.find((c) => c.modele === "submission")!;
const soumissions = (lignes: Array<Record<string, unknown>>): Record<string, TableJson> => ({
  submissions: { cle: "id", colonne: "details", lignes },
});

describe("registre COLONNES_JSON", () => {
  it("les six colonnes, `setting` en premier (canari)", () => {
    expect(COLONNES_JSON.map((c) => `${c.modele}.${c.champ}`)).toEqual([
      "setting.value",
      "questionnaire.reponses",
      "rapportAvantAudit.propositionsFiche",
      "submission.details",
      "activityLog.changes",
      "teamMemberEvent.details",
    ]);
    expect(COLONNES_JSON[0]!.cle).toEqual({ champ: "key", colonne: "key", type: "texte" });
  });
});

describe("trouverFeuilles", () => {
  it("JSON imbriqué et tableaux : chaque chiffré avec son chemin", () => {
    const a = chiffre(ANCIENNE, "a fictif");
    const b = chiffre(ANCIENNE, "b fictif");
    const r = trouverFeuilles({ identite: { prenom: a }, retoursVsl: [{}, { telephone: b }] });
    expect(r.feuilles).toEqual([
      { chemin: ["identite", "prenom"], valeur: a },
      { chemin: ["retoursVsl", "1", "telephone"], valeur: b },
    ]);
    expect(r.suspectes).toEqual([]);
  });

  it("texte tapé par un visiteur, chiffré enfoui dans une phrase : suspects, jamais des feuilles", () => {
    const a = chiffre(ANCIENNE, "a fictif");
    const r = trouverFeuilles({
      message: "enc:v1:bonjour",
      note: `voici ${a} voilà`,
      n: 1,
      z: null,
    });
    expect(r.feuilles).toEqual([]);
    expect(r.suspectes).toEqual([["message"], ["note"]]);
  });

  it("chiffré à la racine : chemin vide ; document sans chiffré : rien", () => {
    const a = chiffre(ANCIENNE, "a fictif");
    expect(trouverFeuilles(a).feuilles).toEqual([{ chemin: [], valeur: a }]);
    expect(trouverFeuilles(null)).toEqual({ feuilles: [], suspectes: [] });
    expect(trouverFeuilles({ a: [1, true, "x"] })).toEqual({ feuilles: [], suspectes: [] });
  });

  it("chemins déclarés, `[]` = un indice", () => {
    expect(cheminDeclare(SUBMISSION, ["retoursVsl", "12", "telephone"])).toBe(true);
    expect(cheminDeclare(SUBMISSION, ["identite", "prenom"])).toBe(true);
    expect(cheminDeclare(SUBMISSION, ["retoursVsl", "x", "telephone"])).toBe(false);
    expect(cheminDeclare(SUBMISSION, ["identite"])).toBe(false);
  });
});

describe("rotationJson", () => {
  it("essai (défaut) : compte par feuille, n'écrit rien", async () => {
    const lignes = [{ id: "s1", details: { identite: { prenom: chiffre(ANCIENNE, "P") } } }];
    const avant = JSON.stringify(lignes);
    const { client, traces } = fauxClientSql(soumissions(lignes));
    const [r] = await rotationJson({ client, colonnes: [SUBMISSION] });
    expect(r).toMatchObject({ lues: 1, lecture: 1, reecrites: 0, horsChemin: 0 });
    expect(traces.ecritures).toBe(0);
    expect(JSON.stringify(lignes)).toBe(avant);
  });

  it("appliquer : seules les feuilles changent, même clair ; chemin non déclaré réécrit et compté ; idempotent", async () => {
    const lignes = [
      {
        id: "s1",
        details: {
          identite: { prenom: chiffre(ANCIENNE, "Prenom"), nomFamille: chiffre(NOUVELLE, "Nom") },
          autre: { cle: "reste" },
          inconnu: chiffre(ANCIENNE, "Ailleurs"),
        },
      },
    ];
    const dejaCourante = lignes[0]!.details.identite.nomFamille;
    const { client, traces } = fauxClientSql(soumissions(lignes));
    const [r] = await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(r).toMatchObject({ lecture: 2, courante: 1, reecrites: 2, horsChemin: 1, conflits: 0 });
    const d = lignes[0]!.details;
    expect(cleQuiDechiffre(d.identite.prenom)).toBe("courante");
    expect(decryptPii(d.identite.prenom)).toBe("Prenom");
    expect(decryptPii(d.inconnu)).toBe("Ailleurs");
    expect(d.identite.nomFamille).toBe(dejaCourante);
    expect(d.autre).toEqual({ cle: "reste" });
    const n = traces.ecritures;
    const [r2] = await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(r2).toMatchObject({ lecture: 0, courante: 3, reecrites: 0 });
    expect(traces.ecritures).toBe(n);
  });

  it("illisible, v2 sans donnée liée, suspecte, racine : gardées à l'octet près ; journal sans valeur ni nom de clé non déclaré", async () => {
    const etrangere = chiffre(AUTRE, "Secret Etranger");
    const v2 = `enc:v2:${"a".repeat(24)}:bb:${"c".repeat(32)}`;
    const lignes = [
      {
        id: "s1",
        details: {
          identite: { prenom: etrangere },
          "jean.dupont@exemple.invalid": { x: etrangere },
          v2,
          message: "enc:v1:bonjour",
        },
      },
      { id: "s2", details: chiffre(ANCIENNE, "Racine") as unknown },
    ];
    const avant = JSON.stringify(lignes);
    const { client, traces } = fauxClientSql(soumissions(lignes));
    const journal: string[] = [];
    const [r] = await rotationJson({
      client,
      colonnes: [SUBMISSION],
      mode: "appliquer",
      journal: (l) => journal.push(l),
    });
    expect(r).toMatchObject({
      illisibles: 3,
      suspectes: 1,
      nonTraitables: 1,
      reecrites: 0,
      horsChemin: 3,
    });
    expect(r!.idsIllisibles).toContain("s1 identite.prenom");
    expect(r!.idsIllisibles).toContain("s1 hors chemin (profondeur 2)");
    expect(traces.ecritures).toBe(0);
    expect(JSON.stringify(lignes)).toBe(avant);
    const sortie = journal.join("\n") + JSON.stringify(r);
    for (const interdit of [
      "Secret",
      "jean.dupont",
      "bonjour",
      "enc:v",
      "Racine",
      ANCIENNE,
      NOUVELLE,
    ])
      expect(sortie).not.toContain(interdit);
  });

  it("concurrence : valeur changée entre lecture et écriture : reprise, rien d'écrasé", async () => {
    const lignes = [{ id: "s1", details: { identite: { prenom: chiffre(ANCIENNE, "Avant") } } }];
    let une = true;
    const { client } = fauxClientSql(soumissions(lignes), {
      avantEcriture: () => {
        if (!une) return;
        une = false;
        lignes[0]!.details.identite.prenom = chiffre(ANCIENNE, "Apres");
      },
    });
    const [r] = await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(r).toMatchObject({ reprises: 1, conflits: 0 });
    expect(r!.lecture).toBe(r!.reecrites + 1); // l'ancienne valeur a disparu : un nouveau passage la solde
    expect(decryptPii(lignes[0]!.details.identite.prenom)).toBe("Apres");
    expect(cleQuiDechiffre(lignes[0]!.details.identite.prenom)).toBe("courante");
  });

  it("concurrence : liste décalée : chaque valeur est retrouvée, aucune comptée deux fois", async () => {
    const a = chiffre(ANCIENNE, "0600000001");
    const b = chiffre(ANCIENNE, "0600000002");
    const lignes = [{ id: "s1", details: { retoursVsl: [{ telephone: a }, { telephone: b }] } }];
    let une = true;
    const { client } = fauxClientSql(soumissions(lignes), {
      avantEcriture: () => {
        if (!une) return;
        une = false;
        lignes[0]!.details.retoursVsl.shift();
      },
    });
    const [r] = await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(r).toMatchObject({ lecture: 2, reecrites: 1, reprises: 1, conflits: 0 });
    expect(lignes[0]!.details.retoursVsl).toHaveLength(1);
    expect(decryptPii(lignes[0]!.details.retoursVsl[0]!.telephone)).toBe("0600000002");
  });

  it("concurrence : ligne effacée : rien n'est recréé ; valeur sans cesse changée : conflit listé", async () => {
    const lignes = [{ id: "s1", details: { identite: { prenom: chiffre(ANCIENNE, "P") } } }];
    const t = soumissions(lignes);
    const efface = fauxClientSql(t, { avantEcriture: () => void lignes.splice(0) });
    await rotationJson({ client: efface.client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(lignes).toHaveLength(0);
    expect(efface.traces.ecritures).toBe(0);

    lignes.push({ id: "s2", details: { identite: { prenom: chiffre(ANCIENNE, "P") } } });
    let n = 0;
    const change = fauxClientSql(t, {
      avantEcriture: () => {
        lignes[0]!.details.identite.prenom = chiffre(ANCIENNE, `P${++n}`);
      },
    });
    const [r] = await rotationJson({
      client: change.client,
      colonnes: [SUBMISSION],
      mode: "appliquer",
    });
    expect(r).toMatchObject({ conflits: 1, reecrites: 0 });
    expect(r!.idsConflits).toEqual(["s2 identite.prenom"]);
  });

  it("ancien chiffré remis par l'application : le second passage le reprend", async () => {
    const ancien = chiffre(ANCIENNE, "P");
    const lignes = [{ id: "s1", details: { identite: { prenom: ancien } } }];
    const { client } = fauxClientSql(soumissions(lignes));
    await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    lignes[0]!.details.identite.prenom = ancien;
    const [r] = await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(r).toMatchObject({ lecture: 1, reecrites: 1 });
  });

  it("lots de 200 avec curseur ; premier lot sans curseur ; arrêt puis reprise", async () => {
    const lignes = Array.from({ length: 450 }, (_, i) => ({
      id: `s${String(i).padStart(4, "0")}`,
      details: { identite: { prenom: chiffre(ANCIENNE, `P${i}`) } },
    }));
    let n = 0;
    const casse = fauxClientSql(soumissions(lignes), {
      avantEcriture: () => {
        if (++n === 230) throw new Error("arrêt");
      },
    });
    await expect(
      rotationJson({ client: casse.client, colonnes: [SUBMISSION], mode: "appliquer" }),
    ).rejects.toThrow("arrêt");
    const { client, traces } = fauxClientSql(soumissions(lignes));
    const [r] = await rotationJson({ client, colonnes: [SUBMISSION], mode: "appliquer" });
    expect(r).toMatchObject({ lues: 450, courante: 229, lecture: 221, reecrites: 221 });
    const lots = traces.requetes.filter((q) => q.includes("LIMIT"));
    expect(lots[0]).not.toContain("$1");
    expect(lots[1]).toContain('"id" > $1::uuid');
  });

  it("clé texte pour `settings`, identifiants entre guillemets, aucune valeur dans le SQL ; --table filtre", async () => {
    const tables = {
      settings: {
        cle: "key",
        colonne: "value",
        lignes: [{ key: "visio.temoin-cle", value: { chiffre: chiffre(ANCIENNE, "temoin") } }],
      },
    };
    const { client, traces } = fauxClientSql(tables);
    const r = await rotationJson({ client, mode: "appliquer", table: "setting" });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ reecrites: 1 });
    const maj = traces.requetes.find((q) => q.startsWith("UPDATE"))!;
    expect(maj).toBe(
      'UPDATE "settings" SET "value" = jsonb_set("value", $1::text[], to_jsonb($2::text), false) ' +
        'WHERE "key" = $3::text AND "value" #>> $1::text[] = $4',
    );
    for (const q of traces.requetes) expect(q).not.toContain("temoin");
  });
});

describe("controleJson", () => {
  it("lecture seule ; empreinte identique avant et après ; change si un clair change", async () => {
    const lignes = [
      {
        id: "s1",
        details: { identite: { prenom: chiffre(ANCIENNE, "Prenom Fictif") }, message: "enc:v1:x" },
      },
    ];
    const col: ColonneJsonChiffree = SUBMISSION;
    const { client, traces } = fauxClientSql(soumissions(lignes));
    const journal: string[] = [];
    const [avant] = await controleJson({
      client,
      colonnes: [col],
      journal: (l) => journal.push(l),
    });
    expect(traces.ecritures).toBe(0);
    expect(avant).toMatchObject({ lues: 1, valeurs: 1, illisibles: 0 });
    expect(journal.join("\n")).not.toContain("Fictif");
    await rotationJson({ client, colonnes: [col], mode: "appliquer" });
    const [apres] = await controleJson({ client, colonnes: [col] });
    expect(apres).toEqual(avant);
    lignes[0]!.details.identite.prenom = chiffre(NOUVELLE, "Autre");
    const [change] = await controleJson({ client, colonnes: [col] });
    expect(change!.empreinte).not.toBe(avant!.empreinte);
  });
});
