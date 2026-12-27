// @vitest-environment jsdom
/**
 * Chaque écran de signature transmet la version de la mention QU'IL AFFICHE. Le serveur la
 * compare à celle qu'il scelle : si l'écran envoyait autre chose, la comparaison ne prouverait
 * rien. Les versions sont ici fictives, pour prouver qu'elles viennent bien de l'écran.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/portail/SignaturePad", () => ({
  SignaturePad: ({ onBasculerAccessible }: { onBasculerAccessible?: () => void }) => (
    <button type="button" onClick={onBasculerAccessible}>
      mode-accessible
    </button>
  ),
}));

import { EmargementForm } from "@/components/portail/EmargementForm";
import { EmargementGroupe, type DemiJourneeAffichee } from "../EmargementGroupe";
import { SignatureDocument } from "../SignatureDocument";

afterEach(cleanup);

const refus = () =>
  vi.fn(async () => ({ ok: false as const, raison: "mention_perimee", message: "Rechargez." }));
const cocher = () => fireEvent.click(screen.getByRole("checkbox"));
const cliquer = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("SignatureDocument", () => {
  it("transmet sa version, et montre le refus", async () => {
    const signer = refus();
    render(
      <SignatureDocument
        documentGenereId="d1"
        titrePiece="Lettre de mission"
        numero="LM-1"
        parties={[]}
        peutAgir
        mentions={["Mention."]}
        mentionVersion="affichee-doc"
        plafondProbant="Plafond."
        libelleBouton="Signer la lettre"
        labelSignature="Signature"
        signerAction={signer}
      />,
    );
    cliquer("mode-accessible");
    cocher();
    cliquer("Signer la lettre");
    await waitFor(() =>
      expect(signer).toHaveBeenCalledWith(
        expect.objectContaining({ mentionVersionAffichee: "affichee-doc" }),
      ),
    );
    expect((await screen.findByRole("alert")).textContent).toBe("Rechargez.");
  });
});

describe("EmargementGroupe", () => {
  const demiJournee: DemiJourneeAffichee = {
    cle: "k",
    date: "2026-12-23",
    demiJournee: "matin",
    jourLisible: "23 décembre",
    demiJourneeLisible: "Matin",
    horaires: "09:00–17:00",
    formateurNom: "",
    commencee: true,
    contresigneeParMoi: false,
    mentions: ["Texte du stagiaire."],
    mentionVersion: "affichee-stagiaire",
    mentionsContresignature: ["Texte du formateur."],
    mentionVersionContresignature: "affichee-formateur",
    lignes: [{ creneauId: "c1", stagiaireNom: "Noa Essai", statut: "presente", etat: "signable" }],
  };
  const ecran = (
    signer: ReturnType<typeof refus>,
    contresigner: ReturnType<typeof refus>,
    d = demiJournee,
  ) => (
    <EmargementGroupe
      sessionId="s"
      demiJournees={[d]}
      signerAction={signer}
      contresignerAction={contresigner}
    />
  );
  const saisirNom = () =>
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Noa Essai" } });

  it("signature d'un stagiaire : la version du texte resté à l'écran, même si la page se rafraîchit", async () => {
    const signer = refus();
    const { rerender } = render(ecran(signer, refus()));
    cliquer("Faire signer");
    // Rafraîchissement pendant que le cadre est ouvert : le texte lu, lui, ne change pas.
    rerender(
      ecran(signer, refus(), {
        ...demiJournee,
        mentions: ["Nouveau texte."],
        mentionVersion: "nouvelle",
      }),
    );
    expect(screen.getByText("Texte du stagiaire.")).toBeTruthy();
    cliquer("mode-accessible");
    cocher();
    saisirNom();
    cliquer("Valider la signature");
    await waitFor(() =>
      expect(signer).toHaveBeenCalledWith(
        expect.objectContaining({ mentionVersionAffichee: "affichee-stagiaire" }),
      ),
    );
    expect((await screen.findByRole("alert")).textContent).toBe("Rechargez.");
  });

  it("contresignature : la version du texte du formateur, jamais celle du stagiaire", async () => {
    const contresigner = refus();
    render(ecran(refus(), contresigner));
    cliquer(/Contresigner cette demi-journée/);
    cliquer("mode-accessible");
    cocher();
    saisirNom();
    cliquer("Valider ma contresignature");
    await waitFor(() =>
      expect(contresigner).toHaveBeenCalledWith(
        expect.objectContaining({ mentionVersionAffichee: "affichee-formateur" }),
      ),
    );
    expect((await screen.findByRole("alert")).textContent).toBe("Rechargez.");
  });
});

describe("EmargementForm (portail du stagiaire)", () => {
  it("transmet la version du créneau signé, et montre le refus", async () => {
    const signer = refus();
    const creneau = {
      id: "a",
      jourLisible: "23 décembre",
      demiJourneeLisible: "la matinée",
      horaires: "9h00-17h00",
      formateurNom: "",
      etat: "signable" as const,
      mentions: ["Mention."],
      mentionVersion: "affichee-creneau",
    };
    render(
      <EmargementForm
        token="t"
        stagiaireNom="Noa Essai"
        formationIntitule="Formation"
        organisme="Organisme"
        creneaux={[creneau]}
        signerAction={signer}
      />,
    );
    cliquer("Signer");
    cliquer("mode-accessible");
    cocher();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Noa Essai" } });
    cliquer("Valider ma signature");
    await waitFor(() =>
      expect(signer).toHaveBeenCalledWith(
        expect.objectContaining({ mentionVersionAffichee: "affichee-creneau" }),
      ),
    );
    expect((await screen.findByRole("alert")).textContent).toBe("Rechargez.");
  });
});

describe("les pages", () => {
  it("donnent à SignatureDocument le texte et la version du MÊME état lu", () => {
    const racine = join(process.cwd(), "src/app");
    const usages = readdirSync(racine, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx") && !f.endsWith(".spec.tsx"))
      .flatMap(
        (f) =>
          readFileSync(join(racine, f), "utf8").match(/<SignatureDocument\b[\s\S]*?\/>/g) ?? [],
      );
    expect(usages.length).toBeGreaterThanOrEqual(10);
    for (const u of usages) {
      const source = /\bmentions=\{(\w+)\.mentions\}/.exec(u)?.[1];
      expect(source, u).toBeTruthy();
      expect(u).toContain(`mentionVersion={${source}.mentionVersion}`);
    }
  });
});
