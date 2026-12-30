// @vitest-environment node

/**
 * Attestations et certificat au nouveau dessin (v3, REFONTE-483 et 495) : les mêmes mots que la v2,
 * autant de fois, sauf les écarts listés ici ; aucun recouvrement, aucune page vide, aucune carte
 * coupée, même avec des libellés longs.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import QRCode from "qrcode";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { assiduiteSurMinutes, heuresMinutesFr } from "@/server/qualiopi/evaluations/heures-suivies";
import { collectPdfText } from "../../collect-pdf-text";
import type { OrganismeIdentite } from "../../organisme";
import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { gabaritArchiveFormation } from "../archives";
import { AttestationPdf, type AttestationData } from "../attestation";
import { AttestationPartiellePdf } from "../attestation-partielle";
import {
  CertificatRealisationPdf,
  type CertificatRealisationData,
} from "../certificat-realisation";
import { couperEnLignes } from "../../charte/v3/prestige";
import { mm } from "../../charte/v3/typo";
import { CAS_PRESTIGE, JETON, type CasPrestige } from "./prestige-cas.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const COURANTS = {
  attestation: AttestationPdf,
  partielle: AttestationPartiellePdf,
  certificat: CertificatRealisationPdf,
};
const TYPES = {
  attestation: "attestation",
  partielle: "attestation_partielle",
  certificat: "certificat",
} as const;

const element = (C: unknown, data: unknown) =>
  React.createElement(C as React.ComponentType<{ data: unknown }>, { data });

// ============================================================
// Les mêmes mots, autant de fois
// ============================================================

/** Mots avec leur nombre d'apparitions : casse, chiffres et « % » comptent. */
function compte(textes: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const mot of textes.join(" ").match(/[\p{L}\p{N}]+|%/gu) ?? [])
    m.set(mot, (m.get(mot) ?? 0) + 1);
  return m;
}

/** Les trois lignes d'identification du pied, telles qu'imprimées. */
const identification = (i: OrganismeIdentite): string[] => [
  `${i.raisonSociale} — ${i.adresseSiege}`,
  `SIRET ${i.siret}`,
  i.nda ? `NDA ${i.nda}` : "Déclaration d'activité non encore enregistrée (art. L.6351-1 C. trav.)",
  `${i.email} ${i.telephone} ${i.site}`,
];

/** Lettres de l'anneau du cachet, posées une à une. */
const ANNEAU = [..."Axion-IA.com · Formation à l’intelligence artificielle · "].join(" ");

const TITRES: Record<string, (d: AttestationData) => string> = {
  attestation: () => "Attestation de fin de formation",
  partielle: (d) =>
    d.resultats.heuresSuivies === 0
      ? "Attestation de fin de formation — aucune heure suivie"
      : "Attestation partielle de formation",
};

/** Chaque écart VOULU entre la v2 (en service) et la v3. Tout autre écart rougit. */
function ecartsVoulus(cas: CasPrestige): { ajouts: string[]; retraits: string[] } {
  const d = cas.data as AttestationData & CertificatRealisationData;
  // En-tête v2 remplacé par le logo (une image).
  const retraits = [d.identite.raisonSociale];
  // Devise officielle au pied de page.
  const ajouts: string[] = [SLOGAN_AXION_COURT];
  if (d.estSpecimen === true) {
    // La v2 n'imprimait pas ce bandeau ni ce filigrane dans le gabarit.
    ajouts.push(
      "SPÉCIMEN — sans valeur juridique",
      "Identité de l'organisme incomplète : ce document ne peut pas être remis à un client ou un auditeur.",
      "SPÉCIMEN",
    );
  }
  // REFONTE-501 : le jeton et l'adresse sont imprimés en lignes coupées par le gabarit.
  if (d.qrToken && d.identite.site) {
    for (const entier of [
      `Token : ${d.qrToken}`,
      `${d.identite.site}/fr/verifier-attestation/${d.qrToken}`,
    ]) {
      retraits.push(entier);
      ajouts.push(...couperEnLignes(entier));
    }
  }
  if (cas.piece === "certificat") {
    // Le dessin du certificat ne répète pas le titre de la zone de signature.
    retraits.push("Signature et cachet");
    return { ajouts, retraits };
  }
  const suivies = d.resultats.heuresSuivies;
  const titre = TITRES[cas.piece]!(d);
  const assiduite = assiduiteSurMinutes(suivies, d.resultats.heuresTotales);
  const score = /(\d+) ?%/.exec(d.resultats.evaluationObtenue ?? "");
  ajouts.push(
    // Page 2 : pied répété (devise et identification) et en-tête de rappel.
    SLOGAN_AXION_COURT,
    ...identification(d.identite),
    "Le détail de la formation",
    `${d.beneficiaire.prenom} ${d.beneficiaire.nom} ${titre} N° ${d.numero}`,
    // Intitulé en grand sur le diplôme.
    d.formation.intitule,
    // Grands chiffres des tuiles.
    assiduite,
    ...(score ? [`${score[1]} %`] : []),
  );
  // Titre de carte de la maquette : « La formation suivie » (« Formation suivie » en v2).
  if (cas.piece === "attestation") {
    ajouts.push("La formation");
    retraits.push("Formation");
  }
  if (suivies > 0) {
    ajouts.push(
      ANNEAU,
      cas.piece === "attestation"
        ? `${heuresMinutesFr(d.formation.dureeHeures)} de formation`
        : `${heuresMinutesFr(suivies)} suivies`,
    );
  }
  if (d.estSpecimen === true) ajouts.push("SPÉCIMEN"); // filigrane de la page 2
  if (d.estCopie === true) ajouts.push("COPIE"); // filigrane de la page 2
  if (d.numero.includes("-ESSAI-")) ajouts.push("ESSAI"); // filigrane de la page 2
  return { ajouts, retraits };
}

describe("v3 : les mêmes mots que la v2, avec leur nombre d'apparitions", () => {
  for (const cas of CAS_PRESTIGE) {
    it(`${cas.piece} ${cas.nom}`, () => {
      const v2 = collectPdfText(element(gabaritArchiveFormation(TYPES[cas.piece], 2), cas.data));
      const v3 = collectPdfText(element(COURANTS[cas.piece], cas.data));
      const { ajouts, retraits } = ecartsVoulus(cas);
      const attendu = compte([v2, ...ajouts]);
      for (const [mot, n] of compte(retraits)) attendu.set(mot, (attendu.get(mot) ?? 0) - n);
      const obtenu = compte([v3]);
      const ecarts = [...new Set([...attendu.keys(), ...obtenu.keys()])]
        .map((mot) => `${mot} : ${(obtenu.get(mot) ?? 0) - (attendu.get(mot) ?? 0)}`)
        .filter((l) => !l.endsWith(" : 0"));
      expect(obtenu.size).toBeGreaterThan(50);
      expect(ecarts).toEqual([]);
    });
  }
});

// ============================================================
// Mise en page, mesurée sur le PDF rendu
// ============================================================

interface Morceau {
  str: string;
  x: number;
  y: number;
  largeur: number;
  taille: number;
}

/** Textes droits de chaque page (filigranes et anneau du cachet, tournés, exclus). */
async function pagesDe(noeud: React.ReactElement): Promise<Morceau[][]> {
  const buffer = await renderToBuffer(noeud as React.ReactElement<DocumentProps>);
  const sortie = process.env["SORTIE_PDF"];
  if (sortie) {
    mkdirSync(sortie, { recursive: true });
    const d = (noeud.props as { data: { numero: string } }).data;
    writeFileSync(join(sortie, `${d.numero}-${buffer.length}.pdf`), buffer);
  }
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const pages: Morceau[][] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const items: Morceau[] = [];
    for (const item of (await (await pdf.getPage(p)).getTextContent()).items) {
      if ("str" in item && item.str.trim() !== "") {
        const [, b, , d, x, y] = item.transform as number[];
        if (Math.abs(b!) < 0.01)
          items.push({ str: item.str, x: x!, y: y!, largeur: item.width, taille: d! });
      }
    }
    pages.push(items);
  }
  return pages;
}

function recouvrements(pages: Morceau[][]): string[] {
  const fautes: string[] = [];
  pages.forEach((items, p) => {
    items.forEach((a, i) => {
      for (const b of items.slice(i + 1)) {
        const large = Math.min(a.x + a.largeur, b.x + b.largeur) - Math.max(a.x, b.x);
        const haut =
          Math.min(a.y + 0.7 * a.taille, b.y + 0.7 * b.taille) -
          Math.max(a.y - 0.18 * a.taille, b.y - 0.18 * b.taille);
        if (large > 1 && haut > 1) fautes.push(`p. ${p + 1} : « ${a.str} » / « ${b.str} »`);
      }
    });
  });
  return fautes;
}

/** Morceaux qui sortent de la feuille (A4 : 595 × 842 points, paysage pour les attestations). */
function horsPage(pages: Morceau[][], paysage: boolean): string[] {
  const [largeur, hauteur] = paysage ? [mm(297), mm(210)] : [mm(210), mm(297)];
  return pages.flatMap((items, p) =>
    items
      .filter(
        (m) =>
          m.x < 0 ||
          m.x + m.largeur > largeur + 0.5 ||
          m.y - 0.18 * m.taille < 0 ||
          m.y + 0.7 * m.taille > hauteur,
      )
      .map((m) => `p. ${p + 1} : « ${m.str} »`),
  );
}

/** Textes qui touchent le cachet (centre 211 × 152 mm depuis le haut, rayon 27), hors les siens. */
function surLeCachet(page: Morceau[], data: AttestationData): string[] {
  const cx = mm(211);
  const cy = mm(210 - 152);
  const siens = (m: Morceau) => Math.hypot(m.x + m.largeur / 2 - cx, m.y - cy) < mm(27) * 0.6;
  return page
    .filter((m) => {
      const dx = Math.max(m.x - cx, 0, cx - (m.x + m.largeur));
      const dy = Math.max(m.y - 0.18 * m.taille - cy, 0, cy - (m.y + 0.7 * m.taille));
      return data.resultats.heuresSuivies > 0 && Math.hypot(dx, dy) < mm(27) && !siens(m);
    })
    .map((m) => m.str);
}

const sansEspaces = (s: string) => s.replace(/[\s-]/g, "");
const texte = (pages: Morceau[][]) =>
  sansEspaces(
    pages
      .flat()
      .map((m) => m.str)
      .join(""),
  );

const courant = (nom: string, piece: CasPrestige["piece"]) =>
  CAS_PRESTIGE.find((c) => c.piece === piece && c.nom === nom)!.data;

const libelles = (n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `Objectif ${i + 1} : rédiger, contrôler et corriger des demandes à l'IA pour le métier concerné`,
  );

/** `objectifs` objectifs et `competences` compétences d'environ 100 caractères. */
function charge(piece: "attestation" | "partielle", objectifs: number, competences: number) {
  const base = courant(piece === "attestation" ? "courant" : "partielle", piece) as AttestationData;
  const liste = libelles(competences);
  return {
    ...base,
    formation: { ...base.formation, objectifs: libelles(objectifs).join(", ") },
    resultats: {
      ...base.resultats,
      competencesAcquises: liste.join(", "),
      competencesPartiellesValidees: liste.join(", "),
      competencesListe: liste,
    },
  };
}

const INTITULE_300 = "AUTOMATISATION DES TÂCHES ADMINISTRATIVES PAR L'INTELLIGENCE ARTIFICIELLE "
  .repeat(4)
  .slice(0, 300);

function certificatDemesure(): CertificatRealisationData {
  const base = courant("tout-long", "certificat") as CertificatRealisationData;
  return {
    ...base,
    intituleAction: INTITULE_300,
    dirigeant: "Marie-Christine-Alexandrine de La Rochebrochard-Villeneuve-Montmorency",
    identite: {
      ...base.identite,
      qualiopi: "QUA-2026-000123",
      raisonSociale:
        "Axion-IA Société par actions simplifiée à associé unique de formation professionnelle continue",
      adresseSiege:
        "Bâtiment Les Ateliers, escalier C, 3e étage, 145 avenue du Général de Gaulle, Zone industrielle de la Plaine, 42000 Saint-Étienne Cedex 1",
    },
  };
}

const HAUT_DE_PAGE_DETAIL = [
  "La formation suivie",
  "Formation concernée",
  "Compétences acquises",
  "Résultats",
  "Résultats partiels",
  "Réserves",
  "Durée réelle suivie",
];

describe("v3 : mise en page", () => {
  let qrDataUrl = "";
  beforeAll(async () => {
    qrDataUrl = await QRCode.toDataURL(
      `https://www.axion-ia.com/fr/verifier-attestation/${JETON}`,
      { margin: 0 },
    );
  });

  for (const cas of CAS_PRESTIGE) {
    const attendu = cas.piece === "certificat" ? 1 : 2;
    it(`${cas.piece} ${cas.nom} : ${attendu} page(s), rien ne se recouvre`, async () => {
      const pages = await pagesDe(element(COURANTS[cas.piece], { ...cas.data, qrDataUrl }));
      expect(pages.length).toBe(attendu);
      expect(recouvrements(pages)).toEqual([]);
      expect(horsPage(pages, cas.piece !== "certificat")).toEqual([]);
      if (cas.piece !== "certificat")
        expect(surLeCachet(pages[0]!, cas.data as AttestationData)).toEqual([]);
      // Jeton et adresse relus dans le PDF : lignes recollées, au caractère près (tirets compris).
      const d = cas.data as AttestationData;
      if (d.qrToken) {
        const colle = pages
          .flat()
          .map((m) => m.str)
          .join("")
          .replace(/\s/g, "");
        expect(colle).toContain(`Token:${JETON}`);
        expect(colle).toContain(`${d.identite.site}/fr/verifier-attestation/${JETON}`);
      }
    }, 60_000);
  }

  // Cas de production (aucune image QR transmise au certificat) et cas avec QR.
  for (const avecQr of [false, true]) {
    it(`certificat courant avec numéro Qualiopi, ${avecQr ? "avec" : "sans"} QR : 1 page`, async () => {
      const data = courant("courant-qualiopi", "certificat");
      const pages = await pagesDe(
        element(CertificatRealisationPdf, avecQr ? { ...data, qrDataUrl } : data),
      );
      expect(pages.length).toBe(1);
      expect(recouvrements(pages)).toEqual([]);
      expect(horsPage(pages, false)).toEqual([]);
    }, 60_000);
  }

  it("certificat aux libellés démesurés : rien sous la signature, qui passe entière en page 2", async () => {
    const pages = await pagesDe(
      element(CertificatRealisationPdf, { ...certificatDemesure(), qrDataUrl }),
    );
    expect(recouvrements(pages)).toEqual([]);
    expect(pages.length).toBe(2);
    const derniere = texte([pages[1]!]);
    for (const attendu of [
      "Sanspréjudice",
      "Faità",
      "Cachetetsignature",
      "Vérificationd’authenticité",
      "Établiselonlemodèle",
    ])
      expect(derniere.replace(/'/g, "’")).toContain(attendu);
  }, 60_000);

  for (const [piece, objectifs, competences, attendu] of [
    ["attestation", 6, 8, 2],
    ["attestation", 8, 8, 2],
    ["attestation", 10, 10, 3],
    ["partielle", 6, 8, 2],
    ["partielle", 8, 8, 2],
    ["partielle", 10, 10, 3],
  ] as const) {
    it(`${piece}, ${objectifs} objectifs et ${competences} compétences : ${attendu} pages propres`, async () => {
      const data = { ...charge(piece, objectifs, competences), qrDataUrl };
      const pages = await pagesDe(element(COURANTS[piece], data));
      expect(pages.length).toBe(attendu);
      expect(recouvrements(pages)).toEqual([]);
      // Chaque page de détail commence par un titre : ni page vide, ni carte coupée.
      for (const page of pages.slice(1)) {
        const corps = page.filter((m) => m.y < 595 - 100 && m.y > 80);
        const premier = corps.reduce((a, b) => (b.y > a.y ? b : a));
        expect(HAUT_DE_PAGE_DETAIL).toContain(premier.str.trim());
      }
      const tout = texte(pages);
      for (const c of libelles(competences)) expect(tout).toContain(sansEspaces(c));
    }, 60_000);
  }
});
