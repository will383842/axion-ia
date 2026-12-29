// Qui part au CRM, et par quel fichier — garde statique (lot V2-24, révisée le 28/12/2026,
// ADR 0051 § m : contrats envoyés et signés, éteint par défaut).
//
// Décision du propriétaire : la contresignature part au CRM automatiquement, sans IBAN ni
// commission.
//
// Ce que la garde tient : une liste FERMÉE d'émetteurs (la photo, `crm-sync/reseau-apporteur.ts` ;
// les déclarations d'entreprise, `crm-sync/reseau-declaration.ts` ; les indicateurs,
// `crm-sync/reseau-indicateurs.ts` ; les démentis, `crm-sync/reseau-dementi.ts` ; les compléments,
// `crm-sync/reseau-complement.ts`). La photo n'est
// importée que par le premier, la signature par les quatre ; chacun ne lit que les contresignés, et
// rien d'autre du
// tunnel apporteur ne s'y branche. La garde B2 (`le-dossier-apporteur-ne-part-pas-au-crm`) reste entière.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const EMETTEUR = "src/server/crm-sync/reseau-apporteur.ts";
const DECLARATION = "src/server/crm-sync/reseau-declaration.ts";
const INDICATEURS = "src/server/crm-sync/reseau-indicateurs.ts";
const DEMENTI = "src/server/crm-sync/reseau-dementi.ts";
const ABSTENTION = "src/server/crm-sync/reseau-abstention.ts";
const HISTORIQUE = "src/server/crm-sync/reseau-historique.ts";
const COMPLEMENT = "src/server/crm-sync/reseau-complement.ts";
// Contacts transmis (10-E2) : la copie figée par le geste, pour un apporteur contresigné seulement
// (filtre dans `carnet/transmission`, éprouvé sur PostgreSQL).
const TRANSMISSION = "src/server/crm-sync/reseau-transmission.ts";
const CORPS_DEMENTI = "src/server/crm-sync/corps-dementi.ts";
const CONTENU = "src/server/crm-sync/instantane-declaration.ts";
const CONFIG = "src/server/crm-sync/config.ts";
const PHOTO = "src/server/crm-sync/instantane-apporteur.ts";
const SIGNATURE = "src/server/crm-sync/reseau-signature.ts";

const AVANT_CONTRAT = "src/server/crm-sync/reseau-avant-contrat.ts";
const ETAPE = "src/server/crm-sync/instantane-etape.ts";
const ACTIFS = "src/server/crm-sync/apporteurs-actifs-connus.ts";
const CANDIDAT = "src/server/crm-sync/reseau-candidat.ts";
// Comptage de la console (SITE D) : lit avec les fonctions de l'envoi, n'écrit ni n'envoie rien.
const BILAN = "src/server/crm-sync/bilan-etapes.ts";
const REMPLACEMENT = "src/server/crm-sync/reseau-remplacement.ts";
const WORKER = "src/server/queue/workers/crm-sync-worker.ts";

/** Toute spécification de module : `from`, `import "…"`, `import("…")`, `require("…")`. */
const importe = (nom: string) =>
  new RegExp(
    `(?:\\bfrom\\s*|\\bimport\\s*\\(?\\s*|\\brequire\\s*\\(\\s*)["'\`][^"'\`]*${nom}["'\`]`,
  );

const AVANT_CONTRAT_IMPORTE = importe("reseau-avant-contrat(?:\\.[jt]s)?");
const ETAPE_IMPORTEE = importe("instantane-etape(?:\\.[jt]s)?");
const ACTIFS_IMPORTE = importe("apporteurs-actifs-connus(?:\\.[jt]s)?");
const CANDIDAT_IMPORTE = importe("reseau-candidat(?:\\.[jt]s)?");
/** Ce qu'un corps élargi ne porte jamais. */
const JAMAIS_DANS_UNE_ETAPE =
  /\b\w*(?:telephone|adresse|siren|siret|iban|montant|commission|besoin|note|offre)\w*\s*:/i;
const DEUX_MODULES = importe("(?:instantane-apporteur|reseau-signature)(?:\\.[jt]s)?");
const CHEMIN = /reseau-apporteur-synchro/;
const CHEMIN_DECLARATION = /reseau-apporteur-declaration/;
const CHEMIN_INDICATEURS = /reseau-apporteur-indicateurs/;
const CHEMIN_DEMENTI = /reseau-apporteur-dementi/;
/** Les colonnes de suivi d'un démenti que l'émetteur peut écrire ; jamais celles de la saisie. */
const SUIVI_DEMENTI = new Set([
  "emisLe",
  "dernierEssaiLe",
  "essais",
  "dernierCode",
  "resultat",
  "acquitteLe",
  "refuseLe",
]);
/** Corps des objets littéraux ouverts par `ouverture`, accolades appariées. */
function blocs(code: string, ouverture: RegExp): string[] {
  return [...code.matchAll(ouverture)].map((m) => {
    const debut = m.index + m[0].length;
    let fin = debut;
    for (let profondeur = 1; profondeur > 0 && fin < code.length; fin += 1) {
      if (code[fin] === "{") profondeur += 1;
      else if (code[fin] === "}") profondeur -= 1;
    }
    return code.slice(debut, fin - 1);
  });
}
/**
 * Clés écrites par l'émetteur des démentis : les `data` de ses `updateMany`, ce qu'il passe à
 * `noter`, et les objets étalés dedans. Un étalement de variable rend `...` : illisible, donc refusé.
 */
function colonnesEcrites(code: string): string[] {
  const corps = [
    ...blocs(code, /\bdata\s*:\s*\{/g),
    ...blocs(code, /\bnoter\(\s*[\w.]+\s*,\s*\{/g),
  ];
  // Clés : `nom:` ou nom abrégé, en tête d'objet ou après une virgule.
  return corps.flatMap((c) => [
    ...[...`{${c}}`.matchAll(/[{,]\s*["']?(\w+)["']?\s*(?=[:,}])/g)]
      .map((m) => m[1]!)
      .filter((cle) => cle !== "increment"),
    ...(/\.\.\.\s*[A-Za-z_]/.test(c) ? ["..."] : []),
  ]);
}
const DEMENTI_IMPORTE = importe("corps-dementi(?:\\.[jt]s)?");
const PHOTO_IMPORTEE = importe("instantane-apporteur(?:\\.[jt]s)?");
const CONTENU_IMPORTE = importe("instantane-declaration(?:\\.[jt]s)?");
/** Ce qu'un envoi de déclaration ne lit jamais. */
const JAMAIS_DANS_UNE_DECLARATION = /\b\w*(?:besoin|note|montant|commission|iban)\w*\s*:/i;
const ECRITURE =
  /\.\s*(\w+)\s*\.\s*(?:create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany)\s*\(/g;
/** SQL écrit à la main : ni le motif d'écriture ni celui de lecture ne le voient. */
const SQL_BRUT = /\$(?:queryRaw|executeRaw)/;
const sansCommentaires = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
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
  /\$executeRaw/,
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

describe("qui part au CRM, et par quel fichier", () => {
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

  it("seuls les émetteurs importent la photo et la signature", () => {
    expect(tous.filter((f) => DEUX_MODULES.test(lire(f))).sort()).toEqual([
      EMETTEUR,
      COMPLEMENT,
      DECLARATION,
      DEMENTI,
      INDICATEURS,
      TRANSMISSION,
    ]);
    expect(tous.filter((f) => DEMENTI_IMPORTE.test(lire(f)))).toEqual([DEMENTI]);
    expect(tous.filter((f) => PHOTO_IMPORTEE.test(lire(f)))).toEqual([EMETTEUR]);
    expect(tous.filter((f) => CONTENU_IMPORTE.test(lire(f)))).toEqual([DECLARATION]);
  });

  it("seules la configuration et la signature connaissent le chemin", () => {
    // L’émetteur le tient de la configuration ; la signature (V2-23) le déclare.
    expect(tous.filter((f) => CHEMIN.test(lire(f))).sort()).toEqual([CONFIG, SIGNATURE].sort());
    expect(tous.filter((f) => CHEMIN_DECLARATION.test(lire(f))).sort()).toEqual(
      [CONFIG, SIGNATURE].sort(),
    );
    expect(tous.filter((f) => CHEMIN_INDICATEURS.test(lire(f))).sort()).toEqual(
      [CONFIG, SIGNATURE].sort(),
    );
    expect(tous.filter((f) => CHEMIN_DEMENTI.test(lire(f))).sort()).toEqual(
      [CONFIG, SIGNATURE].sort(),
    );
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

  it("les déclarations : contresignés seuls, jamais besoin, note, montant, commission, IBAN", () => {
    const code = sansCommentaires(lire(DECLARATION));
    expect(code).toMatch(SIGNE_NON_NUL);
    expect(code).toMatch(CLE_NON_NULLE);
    expect(code).not.toMatch(CLE_LUE);
    for (const motif of [...INTERDITS, OUTBOX]) expect(code).not.toMatch(motif);
    for (const f of [DECLARATION, CONTENU])
      expect(sansCommentaires(lire(f)), f).not.toMatch(JAMAIS_DANS_UNE_DECLARATION);
    expect(code).not.toMatch(/\.emailOpposition\b|emailHash/);
    // Elle n'écrit que son suivi.
    const ecrites = [...code.matchAll(ECRITURE)].map((m) => m[1]);
    expect(ecrites.length).toBeGreaterThan(0);
    expect([...new Set(ecrites)]).toEqual(["crmReseauDeclarationSynchro"]);
    expect(code).not.toMatch(SQL_BRUT);
    expect(code).not.toMatch(/\.\s*delete(?:Many)?\s*\(/);
    // Témoins.
    for (const faute of ["besoin: true", "note: l.note", "montantHt: true", "iban: true"])
      expect(JAMAIS_DANS_UNE_DECLARATION.test(faute), faute).toBe(true);
    expect([..."prisma.apporteurReseau.update({})".matchAll(ECRITURE)][0]![1]).toBe(
      "apporteurReseau",
    );
    for (const verbe of ["createManyAndReturn", "updateManyAndReturn"])
      expect(
        [...`prisma.apporteurReseau.${verbe}({})`.matchAll(ECRITURE)].map((m) => m[1]),
        verbe,
      ).toEqual(["apporteurReseau"]);
    for (const faute of [
      "prisma.$queryRaw`SELECT 1`",
      "prisma.$queryRawUnsafe(sql)",
      "prisma.$executeRaw`UPDATE x`",
      "tx.$executeRawUnsafe(sql)",
    ])
      expect(SQL_BRUT.test(faute), faute).toBe(true);
  });

  it("les indicateurs : contresignés seuls, une seule colonne écrite", () => {
    const code = sansCommentaires(lire(INDICATEURS));
    expect(code).toMatch(SIGNE_NON_NUL);
    expect(code).toMatch(CLE_NON_NULLE);
    expect(code).not.toMatch(CLE_LUE);
    for (const motif of [...INTERDITS, OUTBOX]) expect(code).not.toMatch(motif);
    expect(code).not.toMatch(/\.emailOpposition\b|emailHash/);
    expect(code).not.toMatch(SQL_BRUT);
    expect(code).not.toMatch(/\.\s*delete(?:Many)?\s*\(/);
    // Une seule écriture, sous sa forme entière : ni création, ni autre colonne.
    const ecritures = [...code.matchAll(ECRITURE)].map((m) => m[0].replace(/\s+/g, ""));
    expect(ecritures).toEqual([".crmReseauSynchro.updateMany("]);
    expect(code.replace(/\s+/g, "")).toContain(
      "crmReseauSynchro.updateMany({where:{apporteurId:id,empreinteIndicateurs:attendue},data:{empreinteIndicateurs:valeur},});",
    );
  });

  it("les démentis : contresignés seuls, une seule table mise à jour, aucune coordonnée", () => {
    const code = sansCommentaires(lire(DEMENTI));
    expect(code).toMatch(SIGNE_NON_NUL);
    expect(code).toMatch(CLE_NON_NULLE);
    expect(code).not.toMatch(CLE_LUE);
    for (const motif of [...INTERDITS, OUTBOX]) expect(code).not.toMatch(motif);
    for (const f of [DEMENTI, CORPS_DEMENTI])
      expect(sansCommentaires(lire(f)), f).not.toMatch(JAMAIS_DANS_UNE_DECLARATION);
    expect(code).not.toMatch(/\.emailOpposition\b|emailHash|personne[A-Z]\w*|decryptPii/);
    expect(code).not.toMatch(SQL_BRUT);
    expect(code).not.toMatch(/\.\s*delete(?:Many)?\s*\(/);
    // Des mises à jour de son suivi, et rien d'autre : ni création, ni autre table.
    const ecritures = [...code.matchAll(ECRITURE)].map((m) => m[0].replace(/\s+/g, ""));
    expect(ecritures.length).toBeGreaterThan(0);
    expect([...new Set(ecritures)]).toEqual([".crmReseauDementi.updateMany("]);
    // Et seulement les colonnes de suivi : jamais celles de la saisie.
    const colonnes = new Set(colonnesEcrites(code));
    expect([...colonnes].sort()).toEqual([...SUIVI_DEMENTI].sort());
    // Toute écriture passe par un objet littéral (`data` de `noter` compris, une seule fois).
    expect(code.match(/\bdata\b(?!\s*:\s*\{)/g)).toHaveLength(2);
    expect(code.match(/\bnoter\((?!\s*[\w.]+\s*,\s*\{)/g)).toHaveLength(1);
    // Témoins.
    for (const faute of [
      "prisma.x.updateMany({ where: {}, data: { confirmeLe: maintenant } })",
      'noter(pret.id, { resultat: "x", dementiPar: auteur })',
      "noter(id, { ...(expire ? { saisiLe } : {}) })",
      'noter(id, { "confirmeLe": null })',
      "noter(id, { ...saisie })",
    ])
      expect(
        colonnesEcrites(faute).filter((c) => !SUIVI_DEMENTI.has(c)),
        faute,
      ).not.toEqual([]);
  });

  it("« ne pas démarcher » : aucune donnée de personne, aucune écriture en base", () => {
    const code = sansCommentaires(lire(ABSTENTION));
    expect(code).not.toMatch(JAMAIS_DANS_UNE_DECLARATION);
    expect(code).not.toMatch(
      /\.emailOpposition\b|emailHash|personne[A-Z]\w*|decryptPii|denomination/,
    );
    expect(code).not.toMatch(SQL_BRUT);
    expect([...code.matchAll(ECRITURE)]).toEqual([]);
    expect(code).not.toMatch(OUTBOX);
  });

  it("l'historique : contresignés seuls, aucune donnée de personne, la file pour seule écriture", () => {
    const code = sansCommentaires(lire(HISTORIQUE));
    expect(code).toMatch(SIGNE_NON_NUL);
    expect(code).toMatch(CLE_NON_NULLE);
    expect(code).not.toMatch(CLE_LUE);
    expect(code).not.toMatch(JAMAIS_DANS_UNE_DECLARATION);
    expect(code).not.toMatch(
      /\.emailOpposition\b|emailHash|personne[A-Z]\w*|decryptPii|denomination/,
    );
    expect(code).not.toMatch(SQL_BRUT);
    expect([...code.matchAll(ECRITURE)].map((m) => m[0].replace(/\s+/g, ""))).toEqual([
      ".crmSyncOutbox.create(",
    ]);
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

  it("un dossier avant contrat : deux lecteurs fermés, éteints par défaut", () => {
    expect(tous.filter((f) => AVANT_CONTRAT_IMPORTE.test(lire(f))).sort()).toEqual(
      [EMETTEUR, CANDIDAT, BILAN].sort(),
    );
    // Le corps élargi : les émetteurs, le lecteur (le type) et la copie RGPD (la marque de suivi).
    expect(tous.filter((f) => ETAPE_IMPORTEE.test(lire(f))).sort()).toEqual(
      ["src/lib/rgpd-reseau-apporteur.ts", EMETTEUR, AVANT_CONTRAT, CANDIDAT, BILAN].sort(),
    );
    const code = sansCommentaires(lire(AVANT_CONTRAT));
    expect(code).toMatch(/signeParSocieteAt\s*:\s*null/);
    expect(code).toMatch(/\bisCrmSyncReseauEtapesEnabled\(/);
    expect(code).toMatch(/\bidsDossiersEssai\(/);
    expect(code).toMatch(/\.emailOpposition\b/);
    expect(code).not.toMatch(CLE_LUE);
    expect(code).not.toMatch(SQL_BRUT);
    expect([...code.matchAll(ECRITURE)]).toEqual([]);
    expect(code).not.toMatch(OUTBOX);
  });

  it("les prospects : une seule table écrite, référence au hasard, jamais une candidature à un emploi", () => {
    expect(tous.filter((f) => CANDIDAT_IMPORTE.test(lire(f))).sort()).toEqual(
      [BILAN, WORKER].sort(),
    );
    const code = sansCommentaires(lire(CANDIDAT));
    expect(code).toMatch(/\bisCrmSyncReseauCandidatsEnabled\(/);
    expect(code).toMatch(/\bORIGINE_CANDIDATURE_OFFRE\b/);
    expect(code).toMatch(/\bficheDeTestProbable\(/);
    expect(code).not.toMatch(/\bjobApplication\b/);
    expect(code).not.toMatch(OUTBOX);
    expect(code).not.toMatch(SQL_BRUT);
    expect(code).not.toMatch(/\.\s*delete(?:Many)?\s*\(/);
    for (const f of [CANDIDAT, REMPLACEMENT])
      expect(
        [...new Set([...sansCommentaires(lire(f)).matchAll(ECRITURE)].map((m) => m[1]))],
        f,
      ).toEqual(["crmReseauCandidatSynchro"]);
  });

  it("le comptage de la console : aucune écriture, aucun appel, aucun nom lu", () => {
    const code = sansCommentaires(lire(BILAN));
    expect([...code.matchAll(ECRITURE)]).toEqual([]);
    expect(code).not.toMatch(SQL_BRUT);
    expect(code).not.toMatch(OUTBOX);
    expect(code).not.toMatch(/\bfetch\s*\(|\benvoyer\b|\bbalayer\w+/);
    expect(code).not.toMatch(/\b(?:prenom|nom|email|contactName)\b\s*:\s*true/);
    // « À blanc » juge comme si tout était allumé : seul le comptage le demande, jamais l'envoi.
    const emetteur = sansCommentaires(lire(EMETTEUR));
    expect(
      [...emetteur.matchAll(/\bpreparer\((?!\s*maintenant: Date)[^)]*\)/g)].map((m) => m[0]),
    ).toEqual(["preparer(maintenant, config.secret)"]);
    expect(tous.filter((f) => importe("bilan-etapes(?:\\.[jt]s)?").test(lire(f))).sort()).toEqual(
      [
        "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx",
        "src/app/[locale]/(admin)/[adminPrefix]/synchro-crm/_components/TableauEtapes.tsx",
        "src/app/[locale]/(admin)/[adminPrefix]/synchro-crm/page.tsx",
      ].sort(),
    );
  });

  it("le corps élargi : clés fermées, ni coordonnée, ni argent, ni réponse au dossier", () => {
    const code = sansCommentaires(lire(ETAPE));
    expect(code).not.toMatch(JAMAIS_DANS_UNE_ETAPE);
    expect(code).not.toMatch(/emailHash/i);
    for (const faute of ["telephone: x", "adresseLibre: x", "montantHt: 1", "offreTitre: t"])
      expect(JAMAIS_DANS_UNE_ETAPE.test(faute), faute).toBe(true);
  });

  it("les cinq autres envois n'admettent que les apporteurs connus ACTIFS", () => {
    expect(tous.filter((f) => ACTIFS_IMPORTE.test(lire(f))).sort()).toEqual(
      [COMPLEMENT, DECLARATION, DEMENTI, HISTORIQUE, INDICATEURS].sort(),
    );
    expect(tous).toContain(ACTIFS);
  });
});
