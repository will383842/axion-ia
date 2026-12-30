// @vitest-environment jsdom
/**
 * Les quatre écrans où l'organisme contresigne : la mention scellée est affichée EN ENTIER,
 * avant le bouton qui signe, et l'écran renvoie la version qu'il affiche. La version est
 * fictive, pour prouver qu'elle vient bien de l'écran.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lot: vi.fn(), w4: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/portail/SignaturePad", () => ({
  SignaturePad: ({ onBasculerAccessible }: { onBasculerAccessible?: () => void }) => (
    <button type="button" onClick={onBasculerAccessible}>
      mode-accessible
    </button>
  ),
}));
vi.mock("@/server/actions/qualiopi/piece-signature", () => ({ contresignerParLotAction: h.lot }));
vi.mock("@/server/actions/qualiopi/formateurs-verifier-contresigner", () => ({
  contresignerEtOuvrirEspaceAction: h.w4,
  demanderComplementFormateurAction: vi.fn(),
  refuserDossierFormateurAction: vi.fn(),
}));

import { VerifierContresigner } from "@/app/[locale]/(admin)/[adminPrefix]/qualiopi/formateurs/[id]/verifier/VerifierContresigner";
import {
  mentionContresignature,
  mentionContresignatureLot,
} from "@/server/qualiopi/documents/signature/mention-contresignature";
import { ContresignerLotButton } from "../ContresignerLotButton";
import { DevisContresignature } from "../DevisContresignature";
import { PieceSignaturePanel } from "../PieceSignaturePanel";

const ORG = "Organisme Essai";
const VERSION = "version-affichee";
const pour = (type: string) => ({
  version: VERSION,
  textes: mentionContresignature({ type, numero: "AXI-1" }, ORG)!.textes,
});
const LOT = {
  version: VERSION,
  textes: mentionContresignatureLot(
    [
      { type: "convention", numero: "AXI-1" },
      { type: "lettre_mission", numero: "AXI-2" },
    ],
    ORG,
  )!.textes,
};

const REFUS = { ok: false as const, raison: "mention_perimee", message: "Rechargez." };
const cliquer = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

/** Tout le texte scellé est à l'écran, avant le bouton ; un clic renvoie la version affichée. */
async function lireEtSigner(
  bouton: string | RegExp,
  textes: readonly string[],
  action: ReturnType<typeof vi.fn>,
) {
  const bloc = screen.getByTestId("mention-avant-signature");
  expect([...bloc.querySelectorAll("p")].map((p) => p.textContent)).toEqual([...textes]);
  const b = screen.getByRole("button", { name: bouton });
  expect(bloc.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(b);
  await waitFor(() =>
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ mentionVersionAffichee: VERSION }),
    ),
  );
  expect(await screen.findByText("Rechargez.")).toBeTruthy();
}

beforeEach(() => {
  h.lot.mockReset().mockResolvedValue(REFUS);
  h.w4.mockReset().mockResolvedValue({ ok: false, error: "Rechargez." });
});
afterEach(cleanup);

describe("la mention est lue avant de contresigner", () => {
  it("un devis", async () => {
    const action = vi.fn(async () => REFUS);
    const mention = pour("devis");
    render(
      <DevisContresignature
        documentGenereId="d1"
        organismeNom={ORG}
        mention={mention}
        contresignerAction={action}
      />,
    );
    cliquer("Contresigner ce devis");
    cliquer("mode-accessible");
    await lireEtSigner("Signer et conclure", mention.textes, action);
  });

  it("une pièce de la session", async () => {
    const action = vi.fn(async () => REFUS);
    const mention = pour("convention");
    render(
      <PieceSignaturePanel
        documentGenereId="d1"
        numero="AXI-1"
        pieceType="convention_formation"
        pieceLibelle="convention de formation"
        parties={["client", "axionia"]}
        signatures={[]}
        mentionOrganisme={mention}
        contresignerAction={action}
        emettreAction={vi.fn()}
        envoyerParEmailAction={vi.fn()}
        revoquerLiensAction={vi.fn()}
      />,
    );
    cliquer("Signer pour l'organisme");
    cliquer("mode-accessible");
    await lireEtSigner("Signer", mention.textes, action);
  });

  it("un lot : une seule mention, qui nomme chaque pièce", async () => {
    render(<ContresignerLotButton ids={["d1", "d2"]} mention={LOT} />);
    cliquer(/Contresigner les 2 pièces/);
    await lireEtSigner(/Confirmer/, LOT.textes, h.lot);
    expect(h.lot).toHaveBeenCalledTimes(1);
  });

  it("l'écran « Vérifier et contresigner » du formateur", async () => {
    const mention = pour("contrat_sous_traitance");
    const valide = { id: "p", statutValidation: "valide", fichierPresent: true };
    render(
      <VerifierContresigner
        peutContresigner
        peutVerifier
        mention={mention}
        ecran={{
          trainerId: "t1",
          nomAffiche: "Noa E.",
          signeLe: null,
          liens: [],
          dateDuCv: null,
          lienAttestation: null,
          formations: [{ id: "f1", titre: "Formation", habilite: true }],
          habilitationsActives: ["f1"],
          faits: {
            controle: { statut: "vert", dernierAt: new Date(), raison: null, motifs: [] },
            nda: { renseigne: true, vuSurListe: true },
            attestation: { id: "a", statutValidation: "valide", code: "A1", prouvee: true },
            pieces: { cv: valide, rcPro: null, rib: valide },
            dossier: { cvDate: true, regimeTva: true, iban: true, declarations: true },
            habilitationsActives: 1,
            contrat: { id: "d1", numero: "AXI-1", statutSignature: "partielle" },
            actif: false,
            finCollaboration: false,
            dossierStatut: "a_verifier",
          },
        }}
      />,
    );
    const pieces = screen.queryByRole("checkbox", { name: "Pièces vérifiées" });
    if (pieces !== null) fireEvent.click(pieces);
    await lireEtSigner("Contresigner et ouvrir son espace", mention.textes, h.w4);
  });
});
