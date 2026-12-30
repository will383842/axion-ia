// @vitest-environment node

/**
 * REFONTE-436 — devis, facture et avoir : les défauts corrigés, lus dans le PDF RÉEL (texte et
 * position de chaque fragment), pas seulement dans l'arbre.
 */

import React from "react";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { avecFiligraneApercu } from "@/server/qualiopi/documents/apercu-filigrane";
import { CHARTE2_ESPACES } from "@/server/qualiopi/documents/charte/v2";
import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";
import { DevisPdf, type DevisData } from "../../devis";
import { FacturePdf, type FactureData } from "../../facture";
import { CAS_FACTURE, IDENTITE_FACTURE } from "../../__tests__/facture-cas.spec-util";
import { couperSansTiret } from "../composition-pieces";

interface Fragment {
  page: number;
  texte: string;
  x: number;
  y: number;
  droite: number;
}

async function fragments(element: React.ReactElement): Promise<Fragment[]> {
  const { buffer } = await renderPdfToBuffer(element);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const sortie: Fragment[] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    for (const item of (await (await pdf.getPage(p)).getTextContent()).items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const x = item.transform[4] as number;
      const y = item.transform[5] as number;
      sortie.push({ page: p, texte: item.str, x, y, droite: x + item.width });
    }
  }
  return sortie;
}

const sansBlancs = (t: string): string => t.replace(/\s+/g, "");
const tout = (f: readonly Fragment[]): string => sansBlancs(f.map((i) => i.texte).join(""));

const IDENTITE = { ...IDENTITE_FACTURE, raisonSociale: "AXION IA SAS" };
const FACTURE: FactureData = { ...CAS_FACTURE[0]![1], identite: IDENTITE };
const DEVIS: DevisData = {
  numero: "AXI-DEV-2026-014",
  dateEmission: "05/11/2026",
  dateValidite: "05/12/2026",
  identite: IDENTITE,
  client: { raisonSociale: "SCI Invest Sun", adresse: "10 avenue du Client, 75008 Paris" },
  lignes: [{ designation: "Atelier IA — 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
};

const EMAIL = "service.comptabilite-fournisseurs@grand-groupe-industriel.example";
const REFERENCE = "BON_DE_COMMANDE_2026_DIRECTION_ACHATS_000123456789";
const CLIENT_LONG = {
  raisonSociale: "TELECOMMUNICATIONS CONSTRUCTIONS-METALLIQUES",
  adresse: "10 avenue du Client, 75008 Paris",
  email: EMAIL,
};
const AVOIR_ESSAI: FactureData = {
  ...CAS_FACTURE[3]![1],
  identite: IDENTITE,
  numero: "AXI-AVOIR-ESSAI-2026-001",
  avoirSurNumero: "AXI-FACT-ESSAI-2026-0001",
  refClient: REFERENCE,
  client: CLIENT_LONG,
};

const preuve = (extra: Partial<PreuveSignature>): PreuveSignature => ({
  signataireNom: "Camille Essai",
  signataireQualite: "Gérante",
  signeAtLisible: "05/11/2026 à 10:00",
  empreinte: "a".repeat(64),
  methode: "trace",
  imageSrc: null,
  imagePurgee: false,
  ...extra,
});

/** Bord droit maximal d'un texte posé dans la marge de la page. */
const BORD_PAGE = 595.28 - CHARTE2_ESPACES.margeCote + 0.5;

describe("raison sociale vide", () => {
  const sans = { ...IDENTITE, raisonSociale: "" };
  it("la facture n'imprime jamais « SIRET d' » seul, ni le devis « Pour » seul", async () => {
    const f = tout(await fragments(<FacturePdf data={{ ...FACTURE, identite: sans }} />));
    expect(f).toContain("SIRETd'AXIONIASAS");
    const d = tout(await fragments(<DevisPdf data={{ ...DEVIS, identite: sans }} />));
    expect(d).toContain("PourAXIONIASAS");
  }, 60_000);

  it("facture déclassée : le bandeau nomme la société, pas « l'organisme »", async () => {
    const f = tout(
      await fragments(<FacturePdf data={{ ...FACTURE, identite: sans, estSpecimen: true }} />),
    );
    expect(f).toContain("Identitéd'AXIONIASASincomplète");
    expect(f).not.toContain("l'organisme");
  }, 60_000);
});

describe("devis signé : la société nommée, jamais « l'organisme »", () => {
  const signe = (p: Partial<PreuveSignature>): DevisData => ({
    ...DEVIS,
    signatures: { client: preuve(p), axionia: preuve(p) },
  });
  it("en ligne", async () => {
    const t = tout(await fragments(<DevisPdf data={signe({ provider: "docuseal" })} />));
    expect(t).toContain("conservésparAXIONIASAS.");
    expect(t).not.toContain("l'organisme");
  }, 60_000);
  it("sur papier", async () => {
    const t = tout(await fragments(<DevisPdf data={signe({ methode: "papier_scanne" })} />));
    expect(t).toContain("verséeaudossierparAXIONIASAS.");
    expect(t).not.toContain("l'organisme");
  }, 60_000);
});

describe("données absentes", () => {
  it("franchise 293 B, NDA absent, n° de TVA et champs client absents", async () => {
    const data: FactureData = {
      ...FACTURE,
      regimeTva: "franchise_293b",
      identite: { ...IDENTITE, nda: "", tvaIntracom: "" },
      client: { raisonSociale: "Client sans rien" },
    };
    const t = tout(await fragments(<FacturePdf data={data} />));
    expect(t).toContain("293B");
    expect(t).not.toContain("N°déclarationactivité(NDA)");
    expect(t).toContain("AdresseNonrenseigné");
    expect(t).not.toContain("N°TVAintracommunautaire");
    expect(t).not.toContain("Email");
    const assujettie = tout(
      await fragments(
        <FacturePdf data={{ ...data, regimeTva: "assujetti", identite: data.identite }} />,
      ),
    );
    expect(assujettie).toContain("N°TVAintracommunautaireNonrenseigné");
  }, 60_000);
});

describe("noms, adresses et références longs", () => {
  const cas: ReadonlyArray<readonly [string, React.ReactElement]> = [
    ["avoir sur facture d'essai", <FacturePdf key="a" data={AVOIR_ESSAI} />],
    [
      "devis",
      <DevisPdf
        key="d"
        data={{ ...DEVIS, client: CLIENT_LONG, refClient: REFERENCE, activiteLabel: "Formation" }}
      />,
    ],
  ];
  for (const [nom, element] of cas) {
    it(`${nom} : rien d'ajouté à la coupure, rien qui sorte de sa carte`, async () => {
      const f = await fragments(element);
      expect(tout(f)).toContain(EMAIL);
      expect(tout(f)).toContain(REFERENCE);
      expect(tout(f)).toContain("TELECOMMUNICATIONS");
      expect(tout(f)).toContain("CONSTRUCTIONS-METALLIQUES");
      for (const i of f) expect(i.droite, i.texte).toBeLessThanOrEqual(BORD_PAGE);
      // Carte de gauche : rien ne déborde sur la carte de droite.
      const titre = f.find((i) => i.texte === "Client" || i.texte === "Proposé par")!;
      const fin = f.find((i) => /^(Détail des prestations|Ce que nous ferons)/.test(i.texte));
      const bas = fin?.page === titre.page ? fin.y : 0;
      // Le filigrane « ESSAI » traverse la page : il n'est dans aucune carte.
      const bande = f.filter(
        (i) => i.page === titre.page && i.y <= titre.y && i.y > bas && i.texte !== "ESSAI",
      );
      for (const i of bande.filter((i) => i.x < titre.x - 4)) {
        expect(i.droite, i.texte).toBeLessThan(titre.x - CHARTE2_ESPACES.carteH);
      }
    }, 60_000);
  }

  it("le découpage ne fait qu'ajouter des retours à la ligne", () => {
    for (const mot of [
      "intracommunautaire",
      "compta@invest-sun.example",
      "https://www.axion-ia.com/conditions-generales",
    ]) {
      expect(couperSansTiret(mot)).toBe(mot);
    }
    for (const long of [EMAIL, REFERENCE, "A".repeat(70)]) {
      const coupe = couperSansTiret(`Voir ${long} ici`);
      expect(coupe).toContain("\n");
      expect(coupe.replace(/\n/g, "")).toBe(`Voir ${long} ici`);
    }
  });
});

describe("mise en page de la facture", () => {
  const ligne = (i: number) => ({
    designation: `Prestation d'accompagnement ${i}`,
    quantite: 1,
    prixUnitaireHtCents: 100000,
  });
  const facture = (n: number): FactureData => ({
    ...CAS_FACTURE[1]![1],
    identite: IDENTITE,
    lignes: Array.from({ length: n }, (_, i) => ligne(i + 1)),
  });

  it("trois taux de TVA : titre, tableau et totaux en page 1", async () => {
    const f = await fragments(<FacturePdf data={{ ...CAS_FACTURE[1]![1], identite: IDENTITE }} />);
    for (const t of ["Détail des prestations", "Total TTC"]) {
      expect(f.find((i) => i.texte === t)!.page, t).toBe(1);
    }
    expect(f.some((i) => i.texte === "prestation de services")).toBe(true);
  }, 60_000);

  it("de 1 à 30 lignes, les totaux restent avec la dernière ligne du tableau", async () => {
    for (let n = 1; n <= 30; n += 1) {
      const f = await fragments(<FacturePdf data={facture(n)} />);
      const total = f.find((i) => i.texte === "Total TTC")!;
      const derniere = f.find((i) => i.texte === `Prestation d'accompagnement ${n}`)!;
      expect(total.page, `${n} lignes`).toBe(derniere.page);
    }
  }, 300_000);
});

describe("aperçu et pièce d'essai", () => {
  it("le filigrane « APERÇU » de la console se pose sur chaque page du devis", async () => {
    const f = await fragments(avecFiligraneApercu(DevisPdf({ data: DEVIS })));
    const pages = new Set(f.map((i) => i.page));
    expect(new Set(f.filter((i) => i.texte === "APERÇU").map((i) => i.page))).toEqual(pages);
  }, 60_000);

  it("la mention d'essai et son filigrane figurent sur un devis d'essai", async () => {
    const t = tout(
      await fragments(<DevisPdf data={{ ...DEVIS, numero: "AXI-ESSAI-DEV-2026-001" }} />),
    );
    expect(t).toContain("ESSAI—piècesansvaleur");
  }, 60_000);
});
