// @vitest-environment jsdom
/**
 * L'écran de contresignature montre au FORMATEUR son propre texte, celui dont le
 * serveur enregistre la version, et jamais celui du stagiaire (recette du
 * 24/12/2026, D1). `feuille-groupe-sert-le-bon-texte.spec.ts` prouvait que la
 * lecture serveur fournit les deux textes, pas que l'écran affiche le bon.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/portail/SignaturePad", () => ({ SignaturePad: () => null }));

import {
  mentionComplete,
  mentionCompleteContresignature,
} from "@/server/qualiopi/emargement/mentions";

import { EmargementGroupe, type DemiJourneeAffichee } from "../EmargementGroupe";

const parametres = {
  formationIntitule: "L'IA au quotidien",
  jourLisible: "mercredi 23 décembre 2026",
  demiJourneeLisible: "l'après-midi",
  horaires: "09:00–17:00",
  organisme: "Organisme d'essai",
};
const duStagiaire = mentionComplete(parametres);
const duFormateur = mentionCompleteContresignature(parametres);

const demiJournee: DemiJourneeAffichee = {
  cle: "2026-12-23|apres_midi",
  date: "2026-12-23",
  demiJournee: "apres_midi",
  jourLisible: parametres.jourLisible,
  demiJourneeLisible: "Après-midi",
  horaires: parametres.horaires,
  formateurNom: "Camille Exemple",
  commencee: true,
  contresigneeParMoi: false,
  mentions: duStagiaire,
  mentionVersion: "v3",
  mentionsContresignature: duFormateur,
  mentionVersionContresignature: "cs-v2",
  lignes: [
    { creneauId: "c1", stagiaireNom: "Noa Essai", statut: "presente", etat: "signable" },
    { creneauId: "c2", stagiaireNom: "Alix Essai", statut: "presente", etat: "signable" },
  ],
};

const defiler = vi.fn();

beforeEach(() => {
  defiler.mockClear();
  Element.prototype.scrollIntoView = defiler;
  render(
    <EmargementGroupe
      sessionId="s1"
      demiJournees={[demiJournee]}
      signerAction={vi.fn()}
      contresignerAction={vi.fn()}
    />,
  );
});
afterEach(cleanup);

/** Les paragraphes affichés dans un cadre, pour les comparer au texte versionné. */
const paragraphes = (cadre: HTMLElement) =>
  [...cadre.querySelectorAll("p")].map((p) => p.textContent);

describe("contresignature", () => {
  it("affiche tout le texte du formateur, et rien de ce qui est propre au stagiaire", () => {
    fireEvent.click(screen.getByRole("button", { name: /Contresigner cette demi-journée/ }));
    const cadre = screen.getByRole("dialog", { name: /^Contresignature/ });
    const lus = paragraphes(cadre);

    for (const m of duFormateur) expect(lus).toContain(m);
    const propresAuStagiaire = duStagiaire.filter((m) => !duFormateur.includes(m));
    expect(propresAuStagiaire.length).toBeGreaterThan(0);
    for (const m of propresAuStagiaire) expect(lus).not.toContain(m);

    expect(cadre.textContent).toContain("avoir animé");
    expect(cadre.textContent).not.toContain("avoir suivi");
    expect(cadre.textContent).not.toContain("votre assiduité");
  });
});

describe("signature d'un stagiaire", () => {
  it("affiche le texte du stagiaire, et mène au titre du cadre (défilement et focus)", () => {
    fireEvent.click(screen.getAllByRole("button", { name: "Faire signer" })[0]!);
    const cadre = screen.getByRole("dialog", { name: "Signature de Noa Essai" });
    for (const m of duStagiaire) expect(paragraphes(cadre)).toContain(m);

    const titre = within(cadre).getByText(/Passez l'appareil à Noa Essai/);
    expect(document.activeElement).toBe(titre);
    expect(defiler).toHaveBeenCalledTimes(1);
    expect(defiler.mock.instances[0]).toBe(titre);

    // Passer au stagiaire suivant y ramène aussi.
    fireEvent.click(screen.getByRole("button", { name: "Faire signer" }));
    expect(document.activeElement?.textContent).toContain("Alix Essai");
  });
});

it("une demi-journée dit que l'horaire est celui du jour, au format français", () => {
  expect(document.body.textContent).toContain(
    "horaires du jour : 9\u00a0h\u00a000–17\u00a0h\u00a000",
  );
});
