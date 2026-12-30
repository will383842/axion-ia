// C13 : sur la PAGE d'aide du nouvel espace, « Durée de réservation » suit le contrat signé par la personne.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ regle: {} as Record<string, unknown>, suffit: true, v10: true }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({ ...DOSSIER_SIGNE, ...h.regle }),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Actif: () => h.v10,
  espaceV10Pour: () => h.v10,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-reservation-suffit", () => ({
  reservationSuffitActive: () => h.suffit,
}));
vi.mock("@/features/apporteurs-reseau/demande-aide", () => ({ envoyerDemandeAide: vi.fn() }));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import AidePage from "../../aide/page";
import { comment, commentRendezVous, commentReservation } from "../../textes-comment";
import { DOSSIER_SIGNE, PARAMS } from "./figer";

const lire = async () =>
  renderToStaticMarkup(await AidePage({ params: PARAMS(), searchParams: Promise.resolve({}) }))
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"');

const TEXTES = {
  ancien: comment(6),
  rendezVous: commentRendezVous(60, 6),
  reservation: commentReservation(60, 6),
};

/** La phrase qui n'existe que dans ce texte. */
const PROPRE = {
  ancien: TEXTES.ancien[1],
  rendezVous: TEXTES.rendezVous[2],
  reservation: TEXTES.reservation[2],
};

afterEach(() => {
  h.regle = {};
  h.suffit = true;
  h.v10 = true;
});

describe("aide du nouvel espace : la durée de réservation selon le contrat", () => {
  it.each([
    ["ancien contrat", {}, true, "ancien"],
    ["contrat au rendez-vous", { regleAttribution: "rendez_vous" }, true, "rendezVous"],
    ["2.11", { regleAttribution: "reservation", contratSigne2_11: true }, true, "reservation"],
    [
      "2.11, éteint",
      { regleAttribution: "reservation", contratSigne2_11: true },
      false,
      "rendezVous",
    ],
    ["2.11 sans règle lue", { contratSigne2_11: true }, true, "ancien"],
  ] as const)("%s", async (_nom, regle, suffit, attendu) => {
    h.regle = regle;
    h.suffit = suffit;
    const html = await lire();
    for (const ligne of TEXTES[attendu]) expect(html).toContain(ligne);
    // Jamais la règle d'un autre contrat : la phrase propre à chacun des deux autres textes n'y est pas.
    for (const [cle, phrase] of Object.entries(PROPRE))
      if (cle !== attendu) expect(html).not.toContain(phrase);
  });

  it("espace actuel : la question n'y apparaît pas", async () => {
    h.v10 = false;
    expect(await lire()).not.toContain("Durée de réservation");
  });
});
