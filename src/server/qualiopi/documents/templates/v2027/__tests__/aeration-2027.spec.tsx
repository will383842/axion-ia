// @vitest-environment node

/**
 * REFONTE-480 — l'aération des attestations et du certificat ne coûte AUCUNE page : chaque cas long
 * garde au plus le nombre de pages du réglage serré d'avant (relevé avant la modification), et le
 * slogan d'en-tête n'est jamais coupé, numéro long ou bandeau compris. Lu sur le PDF rendu.
 */
import React from "react";
import { describe, expect, it } from "vitest";
import { getDocumentProxy } from "unpdf";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { lignesEnPlus, niveauAir } from "../page-2027";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { AttestationPdf2027 } from "../attestation";
import { AttestationPartiellePdf2027 } from "../attestation-partielle";
import { CertificatRealisationPdf2027 } from "../certificat-realisation";

/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures de rendu, formes libres */
const ID: any = {
  raisonSociale: "Axion-IA SAS",
  nda: "84691234567",
  qualiopi: "FR-2024-001",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 75001 Paris",
  adresseExercice: "x",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://www.axion-ia.fr",
};
const QR =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const L = (n: number) =>
  "Maîtriser les usages de l'intelligence artificielle au quotidien et ses limites "
    .repeat(9)
    .slice(0, n);
const nom = (n: number) => "Jean-Baptiste de la Rochefoucauld-Montmorency ".repeat(4).slice(0, n);

const att = (o: any, k: number) => ({
  numero: "AXI-ATT-2026-001",
  dateEmission: "06/06/2026",
  identite: ID,
  dirigeant: "Alice Dupont",
  beneficiaire: {
    nom: o.n ? nom(o.n) : "Martin",
    prenom: "Jean",
    entreprise: o.n ? nom(o.n) : "Acme SAS",
    fonction: "Directeur",
  },
  formation: {
    intitule: o.i ? L(o.i) : "IA appliquée",
    objectifs: o.o ? L(o.o) : "Maîtriser l'IA générative",
    dureeHeures: 14,
    dateDebut: "01/06/2026",
    dateFin: "02/06/2026",
    modalite: "presentiel",
    formateur: "Bob",
  },
  resultats: {
    heuresSuivies: 13.5,
    heuresTotales: 14,
    evaluationObtenue: "Validée — score 88 %",
    competencesAcquises: o.c ? L(o.c) : "Prompt engineering",
    competencesPartiellesValidees: o.c ? L(o.c) : "Modules 1-3",
    competencesReserves: "Partiellement acquis : automatisation",
  },
  qrToken: "jeton-de-test",
  qrDataUrl: QR,
  ...(k ? { estCopie: true } : {}),
});
const cert = (o: any) => ({
  numero: "AXI-CERT-2026-001",
  dateEmission: "06/06/2026",
  identite: ID,
  dirigeant: "Alice Dupont",
  entreprise: {
    raisonSociale: o.n ? nom(o.n) : "Acme SAS",
    siret: "98765432100011",
    adresse: o.a ? L(o.a) : "2 rue Neuve, 69001 Lyon",
  },
  stagiaire: { nom: o.n ? nom(o.n) : "Leroy", prenom: "Pierre", fonction: "Responsable RH" },
  intituleAction: o.i ? L(o.i) : "IA appliquée",
  dateDebut: "01/06/2026",
  dateFin: "02/06/2026",
  dureeHeures: 7.5,
  natureAction: "action_formation",
  modalite: "hybride",
  qrToken: "jeton-de-test",
  qrDataUrl: QR,
});

const EXT = (nomP: string, v: any) => {
  const d: any = nomP === "cert" ? cert(v) : att(v, v.z === "copie" ? 1 : 0);
  if (v.z === "copie") d.estCopie = true;
  if (v.z === "essai") d.numero = "AXI-ESSAI-2026-001";
  if (v.h === 0 && nomP !== "cert") d.resultats = { ...d.resultats, heuresSuivies: 0 };
  return d;
};
const PIECES: any = {
  att: AttestationPdf2027,
  part: AttestationPartiellePdf2027,
  cert: CertificatRealisationPdf2027,
};

/** Pièce, variante, nombre de pages au plus (celui du réglage serré d'avant, ou moins). */
const CAS: ReadonlyArray<readonly [string, object, number]> = [
  ["att", {}, 1],
  ["att", { o: 150 }, 1],
  ["att", { o: 250 }, 1],
  ["att", { o: 350 }, 1],
  ["att", { o: 500 }, 1],
  ["att", { i: 120 }, 1],
  ["att", { i: 200 }, 1],
  ["att", { n: 45 }, 1],
  ["att", { n: 90 }, 1],
  ["att", { i: 120, o: 250 }, 1],
  ["att", { i: 120, o: 250, n: 60 }, 1],
  ["att", { c: 250 }, 1],
  ["att", { c: 200, o: 200 }, 1],
  ["att", { o: 700 }, 2],
  ["att", { z: "copie" }, 1],
  ["att", { z: "essai" }, 1],
  ["att", { z: "essai", o: 150 }, 1],
  ["att", { h: 0 }, 1],
  ["att", { h: 0, o: 200 }, 1],
  ["part", {}, 1],
  ["part", { o: 150 }, 1],
  ["part", { o: 250 }, 1],
  ["part", { o: 350 }, 2],
  ["part", { o: 500 }, 2],
  ["part", { i: 120 }, 1],
  ["part", { i: 200 }, 1],
  ["part", { n: 45 }, 1],
  ["part", { n: 90 }, 2],
  ["part", { i: 120, o: 250 }, 2],
  ["part", { i: 120, o: 250, n: 60 }, 2],
  ["part", { c: 250 }, 1],
  ["part", { c: 200, o: 200 }, 2],
  ["part", { o: 700 }, 2],
  ["part", { z: "copie" }, 1],
  ["part", { z: "essai" }, 2],
  ["part", { z: "essai", o: 150 }, 2],
  ["part", { h: 0 }, 2],
  ["part", { h: 0, o: 200 }, 2],
  ["cert", {}, 1],
  ["cert", { i: 100 }, 1],
  ["cert", { i: 200 }, 2],
  ["cert", { i: 300 }, 2],
  ["cert", { n: 45 }, 2],
  ["cert", { n: 90 }, 2],
  ["cert", { a: 100 }, 2],
  ["cert", { n: 60, i: 120 }, 2],
  ["cert", { i: 400 }, 2],
  ["cert", { z: "copie" }, 1],
  ["cert", { z: "essai" }, 2],
];

async function lire(element: React.ReactElement) {
  const { buffer } = await renderPdfToBuffer(element);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const lignes: string[] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const { items } = await (await pdf.getPage(p)).getTextContent();
    let ligne = "";
    for (const item of items) {
      if (!("str" in item)) continue;
      ligne += item.str;
      if (item.hasEOL) {
        lignes.push(ligne);
        ligne = "";
      }
    }
    lignes.push(ligne);
  }
  return { pages: pdf.numPages, lignes };
}

describe("aération : nombre de pages gardé et slogan entier", () => {
  it.each(CAS)(
    "%s %j",
    async (nom, variante, pagesMax) => {
      const C = PIECES[nom];
      const { pages, lignes } = await lire(<C data={EXT(nom, variante)} />);
      expect(pages).toBeLessThanOrEqual(pagesMax);
      // En tête de chaque page, le slogan d'un seul tenant (en capitales à l'impression).
      const slogan = SLOGAN_AXION_COURT.toUpperCase().replace(/\s+/g, "");
      const entiers = lignes.filter((l) => l.replace(/\s+/g, "").toUpperCase().includes(slogan));
      expect(entiers).toHaveLength(pages);
    },
    60_000,
  );

  it("la règle : aéré quand tout tient sur une ligne, serré quand les textes s'allongent", () => {
    expect(lignesEnPlus(["court", undefined, "x".repeat(60)])).toBe(0);
    expect(lignesEnPlus(["x".repeat(61), "x".repeat(200)])).toBe(4);
    expect([0, 3, 7].map((n) => niveauAir(n, [0, 6]))).toEqual([2, 1, 0]);
  });
});
