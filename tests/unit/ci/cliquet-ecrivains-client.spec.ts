// @vitest-environment node
// @req REQ-INT-007
// @req REQ-INT-015
// @req REQ-DM-021
/**
 * Le témoin à deux faces de `scripts/gates/cliquet-ecrivains.ts` pour `client.cree` et
 * `client.mis_a_jour` (INT-T03).
 *
 * La règle : toute CRÉATION de fiche, et toute mise à jour qui pose un champ transmis (ou des
 * données illisibles), appelle `emettreFaitClient` sur le client même qui écrit, dans le travail
 * d'une `$transaction`. Une mise à jour lue qui ne pose aucun champ transmis est classée, et
 * imprimée — jamais tue.
 *
 * Face ROUGE : des sources synthétiques, puis le VRAI fichier `clients.ts` auquel on ajoute un
 * écrivain : le cliquet rend le code 1 et nomme le fichier et la ligne (identité, pas compte).
 * Face VERTE : le dépôt réel, chaque écrivain nommé, et le code 0.
 */
import path from "node:path";

import type ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import {
  confronterEcrivains,
  lireLeDepot,
  rendu,
  type Bilan,
} from "../../../scripts/gates/cliquet-ecrivains";

// Deux essais confrontent le dépôt entier (tel quel, puis avec UN fichier muté) : l'arbre d'un fichier au
// contenu inchangé est gardé et rendu tel quel, le cliquet ne le modifie pas. La clé porte le contenu : le
// fichier muté est analysé à nouveau. Les propriétés de `typescript` sont en lecture seule, d'où la copie.
vi.mock("typescript", async (original) => {
  const reel = (await original<{ default: typeof ts }>()).default;
  const arbres = new Map<string, Map<string, ts.SourceFile>>();
  const createSourceFile: typeof ts.createSourceFile = (fichier, texte, ...reste) => {
    const cle = `${fichier}\0${JSON.stringify(reste)}`;
    let parContenu = arbres.get(cle);
    if (parContenu === undefined) arbres.set(cle, (parContenu = new Map()));
    let sf = parContenu.get(String(texte));
    if (sf === undefined) {
      sf = reel.createSourceFile(fichier, texte, ...reste);
      parContenu.set(String(texte), sf);
    }
    return sf;
  };
  return { default: { ...reel, createSourceFile } };
});

const RACINE = path.resolve(__dirname, "../../..");
const FICHIER = "src/server/qualiopi/crm/nouveau-chemin.ts";
const EVENEMENT = "client.cree|client.mis_a_jour";

const du = (b: Bilan) => ({
  fautes: b.fautes.filter((f) => f.evenement === EVENEMENT),
  ecrivains: b.ecrivains.filter((e) => e.evenement === EVENEMENT),
  horsChampsTransmis: b.horsChampsTransmis,
});
const un = (lignes: string[]) => du(confronterEcrivains(new Map([[FICHIER, lignes.join("\n")]])));
const regles = (f: { regle: string; ligne: number }) => `${f.ligne}:${f.regle}`;

describe("REQ-INT-007 — face ROUGE : un écrivain de Client qui n'émet pas", () => {
  it("REQ-INT-007 : une fiche créée hors émission rougit et nomme fichier:ligne", () => {
    const b = un([
      "export async function creerEnDouce(numero: string) {",
      '  await prisma.client.create({ data: { numero, statut: "prospect" } });',
      "}",
    ]);
    expect(b.fautes).toHaveLength(1);
    expect(b.fautes[0]).toMatchObject({
      regle: "E1",
      fichier: FICHIER,
      ligne: 2,
      fonction: "creerEnDouce",
    });
    expect(b.fautes[0]?.detail).toMatch(/crée une fiche sans appeler emettreFaitClient/);
  });

  it("REQ-INT-015 : un SIREN posé hors émission rougit, quelle que soit la valeur", () => {
    const b = un([
      "async function rattraper(id: string, siren: string) {",
      "  await prisma.$transaction(async (tx) => {",
      "    await tx.client.updateMany({ where: { id }, data: { siren } });",
      "  });",
      "}",
    ]);
    expect(b.fautes.map(regles)).toEqual(["3:E1"]);
  });

  it("REQ-INT-007 : des données illisibles sont PRÉSUMÉES toucher la charge (variable, étalement)", () => {
    const b = un([
      "async function f(id: string, data: D, extra: E) {",
      "  await prisma.client.update({ where: { id }, data });",
      '  await prisma.client.update({ where: { id }, data: { statut: "perdu", ...extra } });',
      "}",
    ]);
    expect(b.fautes.map(regles)).toEqual(["2:E1", "3:E1"]);
  });

  it("REQ-INT-007 : une constante littérale est LUE — un champ transmis dedans rougit", () => {
    const b = un([
      "async function f(id: string, s: string) {",
      "  const copie = { contactNom: null, ...(s ? { raisonSociale: s } : {}) };",
      "  await prisma.client.update({ where: { id }, data: copie });",
      "}",
    ]);
    expect(b.fautes.map(regles)).toEqual(["3:E1"]);
  });

  it("REQ-INT-007 : écriture sur le client global, émission sur tx → E2", () => {
    const b = un([
      "async function f(id: string) {",
      "  await prisma.$transaction(async (tx) => {",
      '    await prisma.client.update({ where: { id }, data: { taille: "PME" } });',
      "    await emettreFaitClient(tx, id, { avant });",
      "  });",
      "}",
    ]);
    expect(b.fautes.map(regles)).toEqual(["3:E2"]);
  });

  it("REQ-INT-007 : écriture et émission hors du travail d'une transaction → E3", () => {
    const b = un([
      "async function f(tx: Tx, id: string) {",
      '  await tx.client.update({ where: { id }, data: { nafCode: "6201Z" } });',
      "  await emettreFaitClient(tx, id, { avant: null });",
      "}",
    ]);
    expect(b.fautes.map(regles)).toEqual(["2:E3"]);
  });

  it("REQ-INT-007 : une écriture SQL brute sur la table clients est indécidable (E0)", () => {
    const b = un([
      "async function f(id: string) {",
      '  await prisma.$executeRaw`UPDATE "clients" SET siren = NULL WHERE id = ${id}`;',
      '  await prisma.$executeRawUnsafe("INSERT INTO clients (id) VALUES ($1)", id);',
      "  await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;",
      "  await prisma.$executeRaw`UPDATE clients_contacts SET nom = NULL`;",
      "}",
    ]);
    expect(b.fautes.map(regles)).toEqual(["2:E0", "3:E0"]);
  });

  it("REQ-INT-007 : un écrivain AJOUTÉ au vrai clients.ts (fichier déjà déclaré) rougit, code 1, fichier:ligne", () => {
    const sources = lireLeDepot(RACINE);
    const fichier = "src/server/actions/qualiopi/clients.ts";
    const vrai = sources.get(fichier);
    if (vrai === undefined) throw new Error(`${fichier} absent du dépôt`);
    const ajout = [
      "",
      "export async function corrigerSirenEnDouce(id: string, siren: string) {",
      "  await prisma.client.update({ where: { id }, data: { siren } });",
      "}",
    ].join("\n");
    const mute = new Map(sources);
    mute.set(fichier, vrai + ajout);
    const ligne = vrai.split("\n").length + 2;

    const b = confronterEcrivains(mute);
    const { code, lignes } = rendu(b);
    expect(code).toBe(1);
    expect(
      du(b)
        .fautes.filter((f) => f.fichier === fichier)
        .map(regles),
    ).toEqual([`${ligne}:E1`]);
    expect(lignes.join("\n")).toContain(`E1  ${fichier}:${ligne} (corrigerSirenEnDouce)`);
  });

  it("REQ-INT-007 : contre-témoin — création et émission sur tx, dans $transaction, passent", () => {
    const b = un([
      "async function f(numero: string) {",
      "  await prisma.$transaction(async (tx) => {",
      "    const c = await tx.client.create({ data: { numero } });",
      "    await emettreFaitClient(tx, c.id, CREATION_CLIENT);",
      "  });",
      "}",
    ]);
    expect(b.fautes).toEqual([]);
    expect(b.ecrivains.map((e) => e.ligne)).toEqual([3]);
  });

  it("REQ-INT-007 : une mise à jour qui ne pose aucun champ transmis est CLASSÉE, imprimée", () => {
    const b = un([
      "async function f(id: string) {",
      '  await prisma.client.update({ where: { id }, data: { statut: "devis_envoye" } });',
      '  await prisma.clientContact.update({ where: { id }, data: { nom: "x" } });',
      "}",
    ]);
    expect(b.fautes).toEqual([]);
    expect(b.ecrivains).toEqual([]);
    expect(b.horsChampsTransmis.map((e) => `${e.fichier}:${e.ligne}`)).toEqual([`${FICHIER}:2`]);
  });
});

describe("REQ-INT-007 — face VERTE : le dépôt réel", () => {
  it(
    "REQ-INT-007 : zéro faute, code 0, chaque écrivain de Client confronté par identité",
    { timeout: 60_000 },
    () => {
      const b = confronterEcrivains(lireLeDepot(RACINE));
      const client = du(b);
      expect(client.fautes).toEqual([]);
      expect(client.ecrivains.map((e) => `${e.fichier} (${e.fonction})`).sort()).toEqual([
        "src/features/dossier-client/defaire-fusion.ts (defaireDansUneTransaction › travail de db.$transaction())",
        "src/features/dossier-client/fusionner.ts (fusionnerDansUneTransaction › travail de db.$transaction())",
        // 25/10/2026 : champs VIDES de la fiche complétés depuis la réponse du dirigeant.
        "src/features/questionnaire-preaudit/completer-fiche.ts (completerFicheDepuisReponse › travail de reessayerSiInterblocage() › travail de prisma.$transaction())",
        // 27/10/2026 : « Compléter la fiche » d'une demande du Tour France IA, à la main, ce qui est VIDE.
        "src/features/tour-de-france/fiche.ts (completerFicheDepuisDemande › travail de reessayerSiInterblocage() › travail de prisma.$transaction())",
        "src/lib/rgpd-erase.ts (eraseClientsForEmail › travail de prisma.$transaction())",
        "src/server/actions/qualiopi/clients.ts (changerTypeClientAction › travail de prisma.$transaction())",
        "src/server/actions/qualiopi/clients.ts (updateClientAction › travail de prisma.$transaction())",
        "src/server/crm-sync/retour-dossier.ts (appliquerRetourDossier › travail de prisma.$transaction())",
        "src/server/qualiopi/crm/porte-client.ts (creerOuRetrouverClient › travail de withNumberRetry() › travail de db.$transaction())",
      ]);
      expect(client.horsChampsTransmis.map((e) => `${e.fichier} (${e.fonction})`)).toEqual([
        // 26/10/2026 : « Facture établie hors console » ne pose que le statut commercial (hors charge Partners).
        "src/features/dossier-client/actions-facture-hors-console.ts (factureHorsConsoleAction › travail de prisma.$transaction())",
        // 04/11/2026 : « un prospect passe en client lorsqu'un devis est signé » ne pose que le statut commercial.
        "src/features/dossier-client/devis-signe-fait-client.ts (faireMonterLesFichesDesDevisSignes › travail de db.$transaction())",
        // 17/11/2026 (B1) : « Remis en main propre » pose le MÊME statut commercial que sendDevisAction
        // (prospect/perdu → devis_envoye, jamais de rétrogradation), hors charge Partners.
        "src/server/actions/qualiopi/devis-remis-main-propre.ts (marquerRemisEnMainPropreAction › travail de prisma.$transaction())",
        // 18/11/2026 (B2, PR 3) : `sendDevisAction` n'écrit plus le statut du client elle-même, elle
        // appelle `marquerDevisEnvoye(tx, …)` (ligne ci-dessous) : l'écrivain a changé de fichier.
        "src/server/qualiopi/crm/contact-facturation.ts (definirContactFacturation)",
        "src/server/qualiopi/crm/contact-facturation.ts (definirContactFacturation)",
        // Lot OPCO A7d : n'écrit que l'effectif et sa provenance, hors charge Partners.
        "src/server/qualiopi/crm/effectif-insee.ts (rafraichirEffectifInsee)",
        // 17/11/2026 (B2) : `marquerDevisEnvoye(tx, …)`, appelée par `sendDevisAction` (PR 3) et l'approbation, reprend le MÊME statut
        // commercial que sendDevisAction (prospect/perdu → devis_envoye), hors charge Partners.
        "src/server/qualiopi/devis/marquer-devis-envoye.ts (marquerDevisEnvoye)",
      ]);
      const { code, lignes } = rendu(b);
      expect(lignes.at(-1)).toMatch(/9 écrivain\(s\) de client\.cree\|client\.mis_a_jour/);
      expect(code).toBe(0);
    },
  );
});
