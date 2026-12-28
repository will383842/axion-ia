/**
 * @vitest-environment node
 *
 * File d'attente (art. 3.5) : pendant ses quinze jours, le premier rang lit « De nouveau disponible », avec la
 * date et le bouton « Déclarer ». Deux apporteurs : chacun ne lit que sa ligne.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: vi.fn() }));

import { lireRedeclarables } from "@/features/apporteurs-reseau/file-attente";

import { ListeDeclarations } from "./ListeDeclarations";

const MAINTENANT = new Date("2027-01-12T09:00:00Z");
const FIN = new Date("2027-01-20T22:59:59Z");
const LIGNES = [
  { apporteurId: "a", presentationId: "p-a", statut: "informee", fenetreFinAt: FIN },
  { apporteurId: "b", presentationId: "p-b", statut: "informee", fenetreFinAt: FIN },
  { apporteurId: "a", presentationId: "p-attente", statut: "en_attente", fenetreFinAt: null },
  {
    apporteurId: "a",
    presentationId: "p-echue",
    statut: "informee",
    fenetreFinAt: new Date("2027-01-11T22:59:59Z"),
  },
];

const db = {
  declarationEnAttente: {
    findMany: async ({
      where,
    }: {
      where: {
        apporteurId: string;
        statut: string;
        presentationId: { in: string[] };
        fenetreFinAt: { gte: Date };
      };
    }) =>
      LIGNES.filter(
        (l) =>
          l.apporteurId === where.apporteurId &&
          where.presentationId.in.includes(l.presentationId) &&
          l.statut === where.statut &&
          l.fenetreFinAt !== null &&
          l.fenetreFinAt >= where.fenetreFinAt.gte,
      ),
  },
} as never;

const IDS = ["p-a", "p-b", "p-attente", "p-echue"];

describe("déclarations de nouveau possibles", () => {
  it("seulement les siennes, informées, fenêtre ouverte", async () => {
    expect([...(await lireRedeclarables("a", IDS, MAINTENANT, db)).keys()]).toEqual(["p-a"]);
    expect([...(await lireRedeclarables("b", IDS, MAINTENANT, db)).keys()]).toEqual(["p-b"]);
  });

  const ligne = {
    id: "p-a",
    denomination: "Entreprise Inventée",
    recueAt: MAINTENANT,
    etat: "en_attente" as const,
    jusquAu: null,
    prestation: null,
  };

  it("la carte le dit, avec la date et le bouton « Déclarer »", () => {
    const html = renderToStaticMarkup(
      <ListeDeclarations declarations={[{ ...ligne, redeclarableJusquAu: FIN }]} peutDeclarer />,
    );
    expect(html).toContain("vous pouvez la déclarer jusqu&#x27;au 20 janvier 2027.");
    expect(html).toContain('href="#declarer"');
    expect(html).not.toContain("pas disponible pour le moment");
  });

  it("en console : la phrase, sans bouton ; sans fenêtre : rien de changé", () => {
    const console_ = renderToStaticMarkup(
      <ListeDeclarations declarations={[{ ...ligne, redeclarableJusquAu: FIN }]} />,
    );
    expect(console_).not.toContain('href="#declarer"');
    const avant = renderToStaticMarkup(<ListeDeclarations declarations={[ligne]} />);
    expect(avant).toContain("pas disponible pour le moment");
    expect(avant).not.toContain("De nouveau disponible");
  });
});
