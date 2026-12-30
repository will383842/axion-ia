// @vitest-environment node

/**
 * Charte v2 — composants. Le texte d'une page v2 est celui de la page v1 (aucune mention légale ne
 * change avec le style), le rendu réel passe, le pied tient dans la réserve, le logo est celui du site.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { Document, Text } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { PageCharte as PageCharteV1 } from "@/server/qualiopi/documents/charte/v1/composants";
import { SPECIMENS_V2027 } from "@/server/qualiopi/documents/templates/v2027/specimens";
import {
  exigerTexteIdentique,
  comparerTexteIdentique,
} from "@/server/qualiopi/documents/templates/v2027/__tests__/texte-identique";
import { lireLogo, FICHIERS_LOGO } from "./logo";
import {
  BlocSignature,
  BlocSombre,
  Carte,
  CarteTotaux,
  Chapo,
  Encadre,
  LigneChamp,
  ListePuces,
  PageCharte,
  PageCouverture,
  Pastille,
  SurTitre,
  Tableau,
  Titre,
  Tuile,
  textePagination,
} from "./composants";

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Organisme Exemple SAS",
  nda: "84421234567",
  qualiopi: "",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 42000 Saint-Étienne",
  adresseExercice: "1 rue de la Paix, 42000 Saint-Étienne",
  email: "contact@exemple.test",
  telephone: "0400000000",
  site: "https://exemple.test",
};

const SANS_NDA: OrganismeIdentite = { ...IDENTITE, nda: "" };
const AVEC_QUALIOPI: OrganismeIdentite = { ...IDENTITE, qualiopi: "B-2026" };
const CORPS = "CORPS-DU-DOCUMENT";

function pages(
  Page: typeof PageCharte | typeof PageCharteV1,
  props: Partial<React.ComponentProps<typeof PageCharte>>,
): React.ReactElement {
  return (
    <Page docTitle="Devis" docNumber="AXI-DEV-2026-001" identite={IDENTITE} {...props}>
      <Text>{CORPS}</Text>
    </Page>
  );
}

describe("charte v2 — le texte de la page est celui de la v1", () => {
  const cas: ReadonlyArray<readonly [string, Partial<React.ComponentProps<typeof PageCharte>>]> = [
    ["identité complète", {}],
    ["sans NDA", { identite: SANS_NDA }],
    ["avec marque Qualiopi", { identite: AVEC_QUALIOPI }],
    ["copie", { estCopie: true }],
    ["spécimen", { estSpecimen: true }],
    ["spécimen avec motif", { estSpecimen: true, specimenMotif: "Motif propre." }],
    ["essai", { docNumber: "AXI-DEV-ESSAI-2026-001" }],
    ["sans surtitre", { eyebrow: "" }],
  ];

  it.each(cas)("%s : texte identique à la v1", (_nom, props) => {
    exigerTexteIdentique(pages(PageCharteV1, props), pages(PageCharte, props));
  });

  it("la page couverture porte le même texte d'identité que la page courante (hors titre répété)", () => {
    const couverture = collectPdfText(
      <PageCouverture docTitle="Devis" docNumber="AXI-DEV-2026-001" identite={IDENTITE} />,
    );
    for (const mention of [
      "Organisme Exemple SAS — 1 rue de la Paix, 42000 Saint-Étienne",
      "SIRET 12345678901234",
      "NDA 84421234567",
      "contact@exemple.test",
    ]) {
      expect(couverture).toContain(mention);
    }
  });

  it("l'outil texte-identique voit bien une différence (sinon il ne garde rien)", () => {
    const r = comparerTexteIdentique(
      pages(PageCharteV1, {}),
      pages(PageCharte, { identite: SANS_NDA }),
    );
    expect(r.identique).toBe(false);
  });

  it("la pagination suit le format « Axion-IA.com · raison sociale · Page X / Y »", () => {
    expect(textePagination("AXION IA SAS", 2, 5)).toBe(
      "Axion-IA.com  ·  AXION IA SAS  ·  Page 2 / 5",
    );
  });
});

describe("charte v2 — rendu réel", () => {
  it("couverture : titre, sous-titre et raison sociale longs tiennent sur une seule page", async () => {
    const { buffer } = await renderPdfToBuffer(
      <Document>
        <PageCouverture
          docTitle={"Transformer son organisation pas à pas ".repeat(3).slice(0, 120)}
          docNumber="AXI-ESSAI-2026-001"
          identite={{ ...IDENTITE, raisonSociale: "Coopérative fictive du plateau ".repeat(3) }}
          sousTitre={"Un sous-titre inventé pour l'essai. ".repeat(9).slice(0, 300)}
          estCopie
          estSpecimen
        />
      </Document>,
    );
    expect(buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  }, 60_000);

  const document = (
    <Document>
      <PageCouverture docTitle="Convention" docNumber="N-1" identite={IDENTITE}>
        <Chapo>Sous-titre de couverture</Chapo>
      </PageCouverture>
      <PageCharte docTitle="Convention" docNumber="N-1" identite={AVEC_QUALIOPI} estCopie>
        <SurTitre>Sur-titre</SurTitre>
        <Titre>Titre un</Titre>
        <Titre niveau={2}>Titre deux</Titre>
        <Titre niveau={3}>Titre trois</Titre>
        <Chapo>Chapeau</Chapo>
        <Carte titre="Carte">Texte de carte</Carte>
        <Encadre titre="Sable">Texte</Encadre>
        <Encadre titre="Pêche" variante="peche">
          Texte
        </Encadre>
        <Tuile libelle="L" valeur="V" />
        <BlocSombre titre="Sombre" legende="Légende">
          Texte
        </BlocSombre>
        <ListePuces items={["a", "b"]} />
        <Pastille>Pastille</Pastille>
        <LigneChamp label="Champ" value="" required />
        <Tableau
          columns={[
            { key: "a", header: "A", flex: 3 },
            { key: "b", header: "B", align: "right" },
          ]}
          rows={[{ a: "x", b: "1" }]}
          emptyRows={2}
        />
        <CarteTotaux
          lignes={[
            { libelle: "HT", montant: "1" },
            { libelle: "TTC", montant: "2" },
          ]}
        />
        <BlocSignature titre="Signature" />
      </PageCharte>
    </Document>
  );

  it("tous les composants rendent un PDF valide, sans jeter", async () => {
    const { buffer } = await renderPdfToBuffer(document);
    expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
    expect(buffer.byteLength).toBeGreaterThan(5_000);
  });

  it("le spécimen du châssis rend un PDF de plusieurs pages", async () => {
    const { buffer } = await renderPdfToBuffer(SPECIMENS_V2027.chassis!());
    expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
    const nbPages = buffer.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;
    expect(nbPages).toBeGreaterThanOrEqual(2);
  });

  it("🔑 la pagination « Axion-IA.com · raison sociale · Page X / Y » est LUE dans le PDF rendu", async () => {
    // Un `<Text render>` à interligne non nul disparaît (avec son conteneur) dans @react-pdf 4.x : le test
    // de texte sur l'arbre ne le voit pas, seul le PDF réel le montre.
    const long = (
      <Document>
        <PageCharte docTitle="Long" docNumber="N-2" identite={IDENTITE}>
          {Array.from({ length: 90 }, (_, i) => (
            <Text
              key={i}
            >{`Ligne ${i} de remplissage pour forcer la pagination du document.`}</Text>
          ))}
        </PageCharte>
      </Document>
    );
    const { buffer } = await renderPdfToBuffer(long);
    const { extractText, getDocumentProxy } = await import("unpdf");
    const doc = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(doc, { mergePages: false });
    expect(doc.numPages).toBeGreaterThan(1);
    text.forEach((page, i) => {
      const compact = page.replace(/\s+/g, " ");
      expect(compact).toContain(
        `Axion-IA.com · Organisme Exemple SAS · Page ${i + 1} / ${doc.numPages}`,
      );
      // Les lignes d'identité du pied sont là aussi (aucune mention perdue).
      expect(compact).toContain("SIRET 12345678901234");
      expect(compact).toContain("NDA 84421234567");
    });
  }, 30_000);

  it("un contenu long passe sur plusieurs pages et le pied est répété (fixed)", async () => {
    const long = (
      <Document>
        <PageCharte docTitle="Long" docNumber="N-2" identite={IDENTITE}>
          {Array.from({ length: 120 }, (_, i) => (
            <Text
              key={i}
            >{`Ligne ${i} de remplissage pour forcer la pagination du document.`}</Text>
          ))}
        </PageCharte>
      </Document>
    );
    const { buffer } = await renderPdfToBuffer(long);
    const nbPages = buffer.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;
    expect(nbPages).toBeGreaterThan(1);
  });
});

describe("charte v2 — logo officiel", () => {
  it("les deux rectangles officiels sont versionnés et se lisent", () => {
    for (const variante of ["clair", "sombre"] as const) {
      expect(fs.existsSync(path.join(process.cwd(), "public", FICHIERS_LOGO[variante]))).toBe(true);
      const logo = lireLogo(variante);
      expect(logo).not.toBeNull();
      expect(logo!.src.data.subarray(1, 4).toString("latin1")).toBe("PNG");
    }
  });

  it("seuls les deux rectangles officiels sont référencés", () => {
    expect(Object.values(FICHIERS_LOGO).sort()).toEqual([
      "logo-axion-ia-rectangle-clair.png",
      "logo-axion-ia-rectangle-sombre.png",
    ]);
  });

  it("la proportion déclarée est celle du fichier PNG", () => {
    for (const variante of ["clair", "sombre"] as const) {
      const data = lireLogo(variante)!.src.data;
      const largeur = data.readUInt32BE(16);
      const hauteur = data.readUInt32BE(20);
      expect(lireLogo(variante)!.proportion).toBeCloseTo(largeur / hauteur, 5);
    }
  });
});
