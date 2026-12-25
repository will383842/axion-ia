// Écran de signature d'un contrat 2.11 : les cases sont celles que le texte 2.11 annonce, la case facultative n'est
// jamais cochée d'avance ni exigée, un seul bouton principal. Sans version passée : les libellés d'avant.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ signerAction: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("./actions", () => ({
  signerAction: (...a: unknown[]) => h.signerAction(...a),
  deposerPieceAction: vi.fn(),
  enregistrerActiviteAction: vi.fn(),
  enregistrerCoordonneesAction: vi.fn(),
  rechercherSirenAction: vi.fn(),
}));

import {
  ACCEPTATIONS,
  LIBELLE_ART_4_5_DEPUIS_2_11,
} from "@/features/apporteurs-reseau/regles-dossier";

import { DossierEnLigne, type DossierPublic } from "./DossierEnLigne";
import { TEXTES } from "./textes";

const dossier: DossierPublic = {
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  jeton: "j".repeat(43),
  statut: "dossier_en_cours",
  prenom: "Éloïse",
  nom: "Lefèvre",
  email: "e@exemple.fr",
  telephone: "0612345678",
  siren: "732829320",
  siret: null,
  denomination: null,
  adresse: "1 rue des Alpes",
  statutJuridique: "micro_entrepreneur",
  regimeTva: "franchise_293b",
  numeroTva: null,
  ibanMasque: "FR76 •••• •••• 0189",
  ibanSaisi: true,
  dernierMessage: null,
  pieces: [
    { type: "identite", statut: "deposee", motif: null, nomFichier: "cni.pdf" },
    { type: "rib", statut: "deposee", motif: null, nomFichier: "rib.pdf" },
  ],
};

const ANCIEN_4_5 = ACCEPTATIONS.find((a) => a.cle === "art_4_5")!.texte;

function rendre(versionContrat?: string, versionAffichee?: string) {
  return render(
    <DossierEnLigne
      dossier={dossier}
      etapeInitiale={4}
      contrat={<p>Contrat</p>}
      empreinteLue={"a".repeat(64)}
      urlPdf="/pdf"
      departementsPageProvisoire={[{ code: "38", nom: "Isère" }]}
      {...(versionContrat ? { versionContrat } : {})}
      {...(versionAffichee ? { versionAffichee } : {})}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("écran de signature : version et lien PDF (recette lot 1, G1 et M1)", () => {
  it("la version proposée est écrite au-dessus du contrat, telle que passée par le serveur", () => {
    rendre("2.11", "2.11");
    expect(screen.getByTestId("version-contrat").textContent).toBe("Version 2.11");
    cleanup();
    rendre(undefined, "2.9");
    expect(screen.getByTestId("version-contrat").textContent).toBe("Version 2.9");
  });

  it("sans version passée : aucune ligne de version, rien d'écrit en dur", () => {
    rendre();
    expect(screen.queryByTestId("version-contrat")).toBeNull();
  });

  it("le lien « Télécharger en PDF » est AU-DESSUS et au-dessous du cadre du contrat, vers le même PDF", () => {
    rendre();
    const liens = screen.getAllByRole("link", { name: /Télécharger en PDF/ });
    expect(liens).toHaveLength(2);
    expect(liens.every((l) => l.getAttribute("href") === "/pdf")).toBe(true);
    const cadre = document.querySelector<HTMLElement>("div[role=region]")!;
    expect(
      liens[0]!.compareDocumentPosition(cadre) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      liens[1]!.compareDocumentPosition(cadre) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  it("la hauteur du cadre suit l'écran, avec un plancher qui évite la fenêtre de 8 lignes", () => {
    rendre();
    const cadre = document.querySelector<HTMLElement>("div[role=region]")!;
    expect(cadre.className).toContain("max-h-[max(55vh,24rem)]");
  });
});

describe("écran de signature, contrat 2.11", () => {
  it("la case « art. 4.5 » dit ce que le texte 2.11 annonce (réservation d'un rendez-vous)", () => {
    rendre("2.11");
    expect(screen.getByText(`· ${LIBELLE_ART_4_5_DEPUIS_2_11}`)).toBeTruthy();
    expect(screen.queryByText(`· ${ANCIEN_4_5}`)).toBeNull();
  });

  it("sans version passée (interrupteur éteint) : les libellés d'avant", () => {
    rendre();
    expect(screen.getByText(`· ${ANCIEN_4_5}`)).toBeTruthy();
    expect(screen.queryByText(`· ${LIBELLE_ART_4_5_DEPUIS_2_11}`)).toBeNull();
  });

  it("la case facultative n'est pas cochée d'avance et n'est pas exigée ; un seul bouton principal", async () => {
    h.signerAction.mockResolvedValue({ ok: true });
    rendre("2.11");
    const cases = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(cases.every((c) => !c.checked)).toBe(true);
    const bouton = screen.getByRole("button", { name: TEXTES.signer }) as HTMLButtonElement;
    expect(bouton.disabled).toBe(true);
    // Les deux cases obligatoires seulement (les deux premières) : la signature est possible.
    fireEvent.click(cases[0]!);
    fireEvent.click(cases[1]!);
    expect(bouton.disabled).toBe(false);
    expect(screen.getAllByRole("button", { name: TEXTES.signer })).toHaveLength(1);
    fireEvent.click(bouton);
    await vi.waitFor(() => expect(h.signerAction).toHaveBeenCalledTimes(1));
    const fd = h.signerAction.mock.calls[0]![0] as FormData;
    expect(fd.get("pageProvisoire")).toBeNull();
  });
});
