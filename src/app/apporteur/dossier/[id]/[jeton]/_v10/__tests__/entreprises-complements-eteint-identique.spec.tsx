// LOT 0-D : « Mes entreprises », V10 éteint : avec le lien de réservation et avec le texte du contrat 2.11.
// La référence d'avant (`entreprises-avant-ds6.html`) n'est pas touchée. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lien: false, contrat2_11: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({
    ...DOSSIER_SIGNE,
    contratDepuis2_8: h.contrat2_11,
    contratSigne2_11: h.contrat2_11,
    regleAttribution: h.contrat2_11 ? "rendez_vous" : null,
  }),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: async () => [
    {
      id: "a",
      denomination: "Entreprise Fictive",
      recueAt: new Date("2027-01-05T10:00:00Z"),
      etat: "reservee",
      jusquAu: new Date("2027-03-05T10:00:00Z"),
      prestation: null,
      horsGrille: false,
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-lien-reservation", () => ({
  lienReservationActif: () => h.lien,
}));
vi.mock("@/features/apporteurs-reseau/code-reservation-base", () => ({
  lireCodesReservation: async () => new Map([["a", "codefictif"]]),
  assurerCodeReservation: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/lien-reservation", () => ({
  urlLienReservation: (code: string) => `https://exemple.test/r/${code}`,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-reservation-suffit", () => ({
  reservationSuffitActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));
vi.mock("../../DeclarationEntreprise", () => ({
  DeclarationEntreprise: ({ lignesComment }: { lignesComment: unknown }) => (
    <div id="declaration">{JSON.stringify(lignesComment)}</div>
  ),
}));

import Page from "../../entreprises/page";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

exigerCompares(afterAll, ["entreprises-lien-reservation", "entreprises-contrat-2-11"]);

beforeEach(() => {
  poserDecor();
  Object.assign(h, { lien: false, contrat2_11: false });
});

const rendre = async () => renderToStaticMarkup(await Page({ params: PARAMS() }));

describe("Mes entreprises, V10 éteint", () => {
  it("avec le lien de réservation", async () => {
    h.lien = true;
    const html = await rendre();
    expect(html).toContain("https://exemple.test/r/codefictif");
    figer("entreprises-lien-reservation", html);
  });
  it("avec le texte du contrat 2.11", async () => {
    const avant = await rendre();
    h.contrat2_11 = true;
    const html = await rendre();
    expect(html).not.toBe(avant);
    figer("entreprises-contrat-2-11", html);
  });
});
