// Seul l'apporteur CONTRESIGNÉ part au CRM — garde statique (lot V2-24).
//
// Décision du propriétaire : la contresignature part au CRM automatiquement, sans IBAN ni
// commission.
//
// Ce que la garde tient : un SEUL module envoie (`crm-sync/reseau-apporteur.ts`), lui seul importe
// la photo et la signature, il ne lit que les contresignés, et rien d'autre du tunnel apporteur ne
// s'y branche. La garde B2 (`le-dossier-apporteur-ne-part-pas-au-crm`) reste entière.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const EMETTEUR = "src/server/crm-sync/reseau-apporteur.ts";
const CONFIG = "src/server/crm-sync/config.ts";
const PHOTO = "src/server/crm-sync/instantane-apporteur.ts";
const SIGNATURE = "src/server/crm-sync/reseau-signature.ts";

/** Toute spécification de module : `from`, `import "…"`, `import("…")`, `require("…")`. */
const importe = (nom: string) =>
  new RegExp(
    `(?:\\bfrom\\s*|\\bimport\\s*\\(?\\s*|\\brequire\\s*\\(\\s*)["'\`][^"'\`]*${nom}["'\`]`,
  );

const DEUX_MODULES = importe("(?:instantane-apporteur|reseau-signature)(?:\\.[jt]s)?");
const CHEMIN = /reseau-apporteur-synchro/;
const SIGNE_NON_NUL = /signeParSocieteAt\s*:\s*\{\s*not\s*:\s*null\s*\}/;
const CLE_NON_NULLE = /contratSigneCle\s*:\s*\{\s*not\s*:\s*null\s*\}/;
/** La clé ne sert qu'à filtrer : jamais sélectionnée. */
const CLE_LUE = /contratSigneCle\s*:\s*true/;
const INTERDITS = [
  importe("commercial-application[^\"'`]*"),
  importe("(?:/enqueue|/emit|outbox[^\"'`]*|crm-sync)"),
  importe("partners(?:-sync)?/config"),
];
const OUTBOX = /\bcrmSyncOutbox\b/;
const MARQUE_LUE = /effacementDemandeLe\s*:\s*\{\s*not\s*:\s*null\s*\}/;
const CHANGEMENT_CONFIRME = /statut\s*:\s*"confirmee"/;
/** L'émetteur n'écrit que son suivi : aucune autre écriture, aucune suppression. */
const ECRITURES_INTERDITES = [
  /\b(?:emailOpposition|apporteurReseau|apporteurChangementEmail|apporteurResiliation)\s*\.\s*(?:create|update|upsert|delete)\w*/,
  /\.\s*delete(?:Many)?\s*\(/,
];
const EMPREINTE_ADRESSE = /emailHash/i;
/** La SEULE lecture des oppositions, forme entière : colonnes et filtres fermés. */
const LECTURE_DES_OPPOSITIONS =
  /\.emailOpposition\.findMany\(\{\s*where: \{\s*emailHash: \{ in: adresses\.map\(\(\[e\]\) => e\) \},\s*effacementDemandeLe: \{ not: null \},\s*\},\s*select: \{ emailHash: true \},\s*\}\)/;
/** Ce qui touche encore aux oppositions une fois la forme admise retirée (une seule fois). */
const oppositionsHorsForme = (code: string) =>
  code.replace(LECTURE_DES_OPPOSITIONS, ";").match(/\bemailOpposition\b/g) ?? [];
const CRM = importe("server/crm-sync(?:/[^\"'`]*)?");

function sources(dossier: string): string[] {
  const trouves: string[] = [];
  const parcourir = (courant: string) => {
    for (const nom of readdirSync(courant)) {
      const chemin = path.join(courant, nom);
      if (statSync(chemin).isDirectory()) {
        if (nom !== "__tests__") parcourir(chemin);
      } else if (/\.[cm]?[jt]sx?$/.test(nom) && !/\.(spec|test)\./.test(nom)) {
        trouves.push(path.relative(RACINE, chemin).split(path.sep).join("/"));
      }
    }
  };
  parcourir(path.join(RACINE, dossier));
  return trouves;
}

const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");

describe("seul l'apporteur contresigné part au CRM", () => {
  const tous = [...sources("src"), ...sources("scripts")];

  it("la garde regarde bien quelque chose", () => {
    for (const f of [EMETTEUR, CONFIG, PHOTO, SIGNATURE]) expect(tous).toContain(f);
    expect(sources("src/features/apporteurs-reseau").length).toBeGreaterThan(20);
  });

  it("chaque motif reconnaît la faute (témoins)", () => {
    expect(DEUX_MODULES.test(`import { a } from "./instantane-apporteur";`)).toBe(true);
    expect(DEUX_MODULES.test(`await import("@/server/crm-sync/reseau-signature")`)).toBe(true);
    expect(DEUX_MODULES.test(`import { a } from "./instantane-dossier";`)).toBe(false);
    expect(CHEMIN.test("/api/internal/partners/v1/reseau-apporteur-synchro")).toBe(true);
    expect(SIGNE_NON_NUL.test("signeParSocieteAt: { not: null },")).toBe(true);
    expect(SIGNE_NON_NUL.test("signeParSocieteAt: true,")).toBe(false);
    expect(CLE_NON_NULLE.test("contratSigneCle: { not: null },")).toBe(true);
    expect(CLE_NON_NULLE.test("statut: { in: [] },")).toBe(false);
    expect(CLE_LUE.test("contratSigneCle: true")).toBe(true);
    expect(INTERDITS[0]!.test(`from "@/features/commercial-application/actions"`)).toBe(true);
    expect(INTERDITS[1]!.test(`from "./enqueue"`)).toBe(true);
    expect(INTERDITS[1]!.test(`from "@/server/crm-sync"`)).toBe(true);
    expect(INTERDITS[1]!.test(`from "@/server/partners-sync/outbox"`)).toBe(true);
    expect(INTERDITS[2]!.test(`from "@/server/partners-sync/config"`)).toBe(true);
    expect(OUTBOX.test("prisma.crmSyncOutbox.create()")).toBe(true);
    expect(CRM.test(`import { x } from "@/server/crm-sync/reseau-apporteur";`)).toBe(true);
    expect(CRM.test(`require("../../server/crm-sync")`)).toBe(true);
  });

  it("seul l'émetteur importe la photo et la signature", () => {
    expect(tous.filter((f) => DEUX_MODULES.test(lire(f)))).toEqual([EMETTEUR]);
  });

  it("seules la configuration et la signature connaissent le chemin", () => {
    // L’émetteur le tient de la configuration ; la signature (V2-23) le déclare.
    expect(tous.filter((f) => CHEMIN.test(lire(f))).sort()).toEqual([CONFIG, SIGNATURE].sort());
  });

  it("l'émetteur ne lit que les contresignés, et jamais la clé du contrat", () => {
    const code = lire(EMETTEUR);
    expect(code).toMatch(SIGNE_NON_NUL);
    expect(code).toMatch(CLE_NON_NULLE);
    expect(code).not.toMatch(CLE_LUE);
    for (const motif of [...INTERDITS, OUTBOX]) expect(code).not.toMatch(motif);
  });

  it("la demande d'effacement est lue, jamais écrite ; son empreinte reste hors de la photo", () => {
    const code = lire(EMETTEUR);
    expect(code).toMatch(MARQUE_LUE);
    expect(code).toMatch(CHANGEMENT_CONFIRME);
    for (const motif of ECRITURES_INTERDITES) expect(code).not.toMatch(motif);
    expect(lire(PHOTO)).not.toMatch(EMPREINTE_ADRESSE);
    // Témoins.
    expect(MARQUE_LUE.test("effacementDemandeLe: { not: null },")).toBe(true);
    expect(MARQUE_LUE.test("emailHash: { in: ids },")).toBe(false);
    expect(CHANGEMENT_CONFIRME.test(`statut: "confirmee",`)).toBe(true);
    expect(CHANGEMENT_CONFIRME.test(`statut: "a_confirmer",`)).toBe(false);
    expect(ECRITURES_INTERDITES[0]!.test("prisma.emailOpposition.updateMany({})")).toBe(true);
    expect(ECRITURES_INTERDITES[1]!.test("prisma.apporteurReseau.delete({})")).toBe(true);
    expect(EMPREINTE_ADRESSE.test("emailHash: true")).toBe(true);
  });

  it("les oppositions ne sont lues que sous une forme exacte", () => {
    const code = lire(EMETTEUR);
    expect(code).toMatch(LECTURE_DES_OPPOSITIONS);
    expect(oppositionsHorsForme(code)).toEqual([]);
    // Témoins : lue deux fois, colonne de plus, autre verbe, filtre retiré.
    const forme =
      "prisma.emailOpposition.findMany({ where: { emailHash: { in: adresses.map(([e]) => e) }, effacementDemandeLe: { not: null }, }, select: { emailHash: true }, })";
    expect(oppositionsHorsForme(forme)).toEqual([]);
    for (const faute of [
      `${forme};${forme}`,
      forme.replace("select: { emailHash: true }", "select: { emailHash: true, motif: true }"),
      forme.replace("findMany", "findFirst"),
      forme.replace(" effacementDemandeLe: { not: null },", ""),
    ])
      expect(oppositionsHorsForme(faute), faute).not.toEqual([]);
  });

  it("aucun fichier de features/apporteurs-reseau n'importe crm-sync", () => {
    expect(sources("src/features/apporteurs-reseau").filter((f) => CRM.test(lire(f)))).toEqual([]);
  });
});
