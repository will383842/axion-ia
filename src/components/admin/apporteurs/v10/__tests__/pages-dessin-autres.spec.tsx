// Lot 6-H4 : « Chez les apporteurs », Photos et Documents au nouveau dessin. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-documents-annexes", () => ({
  remplacerDocumentFormulaireAction: async () => undefined,
}));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/photos/actions", () => ({
  retirerPhotoConsoleAction: async () => undefined,
}));

import { ListeChezDessin } from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/chez-les-apporteurs/ListeDessin";
import { DocumentsDessin } from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/documents/DocumentsDessin";
import { CartesPhotosDessin } from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/photos/CartesPhotosDessin";

describe("chez les apporteurs, nouveau dessin", () => {
  const l = {
    id: "a1",
    prenom: "Ana",
    nom: "Essai",
    premierQrLe: new Date("2026-11-02"),
    qrDesactiveLe: null,
    photo: "validee" as const,
    derniereVisite: null,
  };
  const rendre = (absents: Array<"qr" | "photo" | "visite"> = []) =>
    renderToStaticMarkup(
      <ListeChezDessin
        adminPrefix="admin"
        lignes={[l]}
        absents={absents}
        nomDe={() => "Ana E."}
        date={(d) => (d ? "02/11/2026" : "—")}
      />,
    );

  it("dit en texte ce que les trois carrés montrent, et garde le lien vers son espace", () => {
    const html = rendre();
    expect(html).toContain("jamais venu");
    expect(html).toContain("02/11/2026");
    expect(html).toContain("Photo validée");
    expect(html).toContain('href="/fr/admin/apporteurs/a1/espace"');
    expect([...html.matchAll(/data-fait="(oui|non)"/g)].map((m) => m[1])).toEqual([
      "non",
      "oui",
      "oui",
    ]);
  });

  it("n'affirme rien d'une colonne non disponible", () => {
    const html = rendre(["visite", "photo", "qr"]);
    expect(html).not.toContain("jamais venu");
    expect(html).not.toContain("Photo validée");
    expect(html).not.toContain('data-fait="oui"');
  });
});

describe("documents, nouveau dessin", () => {
  const doc = {
    id: "livret",
    nom: "Livret",
    nomFichier: "livret.pdf",
    versionne: true,
    present: false,
    stockageIndisponible: false,
    taille: null,
    deposeLe: null,
    versionCourante: null,
    historique: [],
  };
  it("un document absent se dit et propose « Déposer » avec le même formulaire", () => {
    const html = renderToStaticMarkup(
      <DocumentsDessin documents={[doc] as never} base="/b" adminPrefix="admin" />,
    );
    expect(html).toContain("Absent du stockage : ne partira pas");
    expect(html).toContain(">Déposer<");
    expect(html).toContain('name="documentId"');
    expect(html).not.toContain("Voir / télécharger");
  });
});

describe("photos, nouveau dessin", () => {
  const ligne = {
    id: "p1",
    apporteurId: "a1",
    memberId: "m1",
    nom: "Ana Essai",
    etat: "publiee",
    enPlace: true,
    origine: "espace",
    refusMotif: null,
    raisonNonPublication: null,
    creeAt: new Date("2026-12-01T10:00:00Z"),
    publieeAt: null,
    remplaceeAt: null,
    retireeAt: null,
    retraitOrigine: null,
    retraitMotif: null,
    retirable: true,
  };
  it("garde l'état, l'image, l'historique et le retrait confirmé", () => {
    const html = renderToStaticMarkup(
      <CartesPhotosDessin lignes={[ligne] as never} adminPrefix="admin" avecNom />,
    );
    expect(html).toContain("En place");
    expect(html).toContain("/api/admin/equipe/photo/m1");
    expect(html).toContain('href="/fr/admin/apporteurs/photos/a1"');
    expect(html).toContain('name="confirmation"');
  });
});
