/**
 * REFONTE-514 — espace stagiaire : aucun nom technique de pièce à l'écran, et une session d'un
 * seul jour s'écrit « Le … ».
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ espace: undefined as unknown, nouveau: false }));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: vi.fn(async () => m.nouveau) }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/server/qualiopi/pedagogie/interrupteur", () => ({
  lirePedagogie: vi.fn(async () => "eteint"),
}));
vi.mock("../mon-espace/_coquille", () => ({
  CoquilleStagiaire: ({ children }: { children: (e: unknown) => ReactNode }) => (
    <>{children(m.espace)}</>
  ),
}));

import { TYPES_PIECES_ESPACE_STAGIAIRE } from "@/server/qualiopi/portail/portail-service";
import { TYPES_REMIS_AU_BENEFICIAIRE } from "@/server/qualiopi/portail/piece-remise";
import { TYPES_SUPPORT_STAGIAIRE } from "@/server/qualiopi/pedagogie/mes-supports";
import { DocumentType } from "../../../../../prisma/generated/client";

import { libellePiece, libelleSupport, plageFormation } from "../_affichage";
import { Documents2027, Formations2027 } from "../_v2027/Espace";
import MesDocumentsPage from "../mon-espace/documents/page";
import MesFormationsPage from "../mon-espace/formations/page";

const TYPES_REMIS = [
  ...new Set<string>([
    ...TYPES_PIECES_ESPACE_STAGIAIRE,
    ...TYPES_REMIS_AU_BENEFICIAIRE,
    "attestation",
    "attestation_partielle",
    "certificat_realisation",
  ]),
];

const texteDe = (html: string) => html.replace(/<[^>]*>/g, " ");
const piece = (type: string, i: number) => ({
  type,
  numero: `AXI-DOC-2027-${i}`,
  sessionTitre: "Formation d'essai",
  remiseLe: new Date("2027-01-10T09:00:00Z"),
  pdfUrl: "https://exemple.invalid/p.pdf",
  qrToken: null,
});
const espace = {
  trainee: { prenom: "Camille", nom: "Essai" },
  formations: [
    {
      titre: "Formation d'essai",
      dateDebut: new Date("2027-01-28T08:00:00Z"),
      dateFin: new Date("2027-01-28T16:00:00Z"),
      statut: "planifiee",
    },
  ],
  attestations: [],
  questionnaires: [],
  pieces: TYPES_REMIS.map(piece),
  situationHandicap: { declaree: false, details: null },
};

describe("noms des pièces", () => {
  it.each(TYPES_REMIS)("%s : un nom lisible, sans tiret bas", (type) => {
    expect(libellePiece(type)).not.toBe("Document");
    expect(libellePiece(type)).not.toContain("_");
  });

  it("toute valeur de l'énumération a un nom ; un type inconnu rend « Document »", () => {
    for (const type of Object.values(DocumentType)) expect(libellePiece(type)).not.toContain("_");
    expect(libellePiece("type_ajoute_sans_nom")).toBe("Document");
    expect(libellePiece("constructor")).toBe("Document");
    expect(libelleSupport("support_inconnu")).toBe("Document");
    for (const type of TYPES_SUPPORT_STAGIAIRE) expect(libelleSupport(type)).not.toBe("Document");
  });

  it("v2027 « Mes documents » : aucun nom technique", () => {
    const html = renderToStaticMarkup(
      <Documents2027
        espace={espace as never}
        locale="fr"
        supportsOuverts={false}
        lienPiece={() => "#"}
      />,
    );
    expect(texteDe(html)).toContain("Organisation de l");
    expect(texteDe(html)).not.toMatch(/[a-z]_[a-z]/);
  });

  it("page actuelle « Mes documents » : aucun nom technique", async () => {
    m.espace = espace;
    const page = await MesDocumentsPage({ params: Promise.resolve({ locale: "fr" }) });
    const texte = texteDe(renderToStaticMarkup(page));
    expect(texte).toContain("Organisation de l");
    expect(texte).not.toMatch(/[a-z]_[a-z]/);
  });
});

describe("dates d'une formation", () => {
  it("même jour à Paris : « Le … », même si les instants diffèrent", () => {
    expect(plageFormation(new Date("2027-01-28T08:00:00Z"), new Date("2027-01-28T16:00:00Z"))).toBe(
      "Le 28 janvier 2027",
    );
    expect(plageFormation(new Date("2027-01-28T08:00:00Z"), null)).toBe("Le 28 janvier 2027");
    // 23 h 30 UTC le 27 = le 28 à Paris.
    expect(plageFormation(new Date("2027-01-27T23:30:00Z"), new Date("2027-01-28T16:00:00Z"))).toBe(
      "Le 28 janvier 2027",
    );
    expect(plageFormation(new Date("2027-01-28T08:00:00Z"), new Date("2027-01-29T16:00:00Z"))).toBe(
      "Du 28 janvier 2027 au 29 janvier 2027",
    );
  });

  it("« Mes formations », actuelle et v2027", async () => {
    m.espace = espace;
    const actuelle = await MesFormationsPage({ params: Promise.resolve({ locale: "fr" }) });
    for (const html of [
      renderToStaticMarkup(actuelle),
      renderToStaticMarkup(<Formations2027 espace={espace as never} />),
    ]) {
      expect(texteDe(html)).toContain("Le 28 janvier 2027");
      expect(texteDe(html)).not.toContain("Du 28 janvier");
    }
  });
});
