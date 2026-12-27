/**
 * Recette 2027, défaut R5 : dans les sept formulaires du portail, le message d'erreur est relié au champ fautif
 * (`aria-invalid`, `aria-describedby`), ce champ reçoit le focus, et une erreur de réseau ne marque aucun champ.
 */
import { readFileSync } from "node:fs";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const enquete = vi.hoisted(() => vi.fn());
vi.mock("@/server/actions/qualiopi/enquete-public", () => ({
  soumettreEnqueteEntrepriseAction: enquete,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/portail/SignaturePad", () => ({
  SignaturePad: (p: { onBasculerAccessible: () => void }) => (
    <button type="button" onClick={() => p.onBasculerAccessible()}>
      mode-accessible
    </button>
  ),
}));

import { DeclarationBesoinAdaptationForm } from "../DeclarationBesoinAdaptationForm";
import { EmargementForm } from "../EmargementForm";
import { EnqueteEntrepriseForm } from "../EnqueteEntrepriseForm";
import { PieceSignatureForm } from "../PieceSignatureForm";
import { PositionnementPortailForm } from "../PositionnementPortailForm";
import { SatisfactionPortailForm } from "../SatisfactionPortailForm";
import { SatisfactionV2PortailForm } from "../SatisfactionV2PortailForm";

const RESEAU = "Trop de tentatives. Réessayez dans une minute.";
const marques = () => [...document.querySelectorAll("[aria-invalid]")];
/** `submit` direct : le bouton grisé ou le `required` du navigateur arrêteraient le clic avant le contrôle. */
const soumettre = () => fireEvent.submit(document.querySelector("form")!);
const groupe = (nom: RegExp) => screen.getByRole("group", { name: nom });

/** Le message est relié à `champ`, seul champ marqué, et le focus est sur `cible` (le champ, ou son premier choix). */
async function attendreFautif(message: RegExp, champ: () => HTMLElement, cible = champ) {
  const alerte = await screen.findByRole("alert");
  expect(alerte.textContent).toMatch(message);
  expect(alerte.id).not.toBe("");
  expect(marques()).toEqual([champ()]);
  expect(champ().getAttribute("aria-invalid")).toBe("true");
  expect(champ().getAttribute("aria-describedby")).toBe(alerte.id);
  await waitFor(() => expect(document.activeElement).toBe(cible()));
}

/** Une erreur qui ne vient pas d'un champ : le message s'affiche, rien n'est marqué, le focus ne bouge pas. */
async function attendreSansChamp(message = RESEAU) {
  const avant = document.activeElement;
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  // Laisse finir l'envoi : c'est alors que le focus partirait à tort.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(marques()).toEqual([]);
  expect(document.activeElement).toBe(avant);
}

const attendreEfface = () => {
  expect(screen.queryByRole("alert")).toBeNull();
  expect(marques()).toEqual([]);
};

describe("SatisfactionV2PortailForm", () => {
  const monter = (questionAmenagements = false) => {
    const action = vi.fn(async () => ({ error: RESEAU }));
    render(
      <SatisfactionV2PortailForm
        questionnaireId="q"
        type="satisfaction_chaud"
        objectifs={["Objectif"]}
        questionAmenagements={questionAmenagements}
        soumettreAction={action}
      />,
    );
    return action;
  };
  const note = (n: number) =>
    screen.getByRole("button", { name: `Satisfaction globale : ${n} sur 5` });

  it("note manquante : le groupe des notes est marqué, focus sur la première, effacé au choix", async () => {
    monter();
    soumettre();
    await attendreFautif(
      /satisfaction globale/,
      () => groupe(/^Satisfaction globale$/),
      () => note(1),
    );
    fireEvent.click(note(4));
    attendreEfface();
  });

  it("aménagements sans réponse : ce groupe seul est marqué, pas la note déjà donnée", async () => {
    monter(true);
    fireEvent.click(note(4));
    soumettre();
    await attendreFautif(
      /aménagements/,
      () => groupe(/aménagements prévus/),
      () => screen.getByLabelText("Oui"),
    );
    fireEvent.click(screen.getByLabelText("Non"));
    attendreEfface();
  });

  it("erreur de réseau : aucun champ marqué", async () => {
    monter();
    fireEvent.click(note(4));
    soumettre();
    await attendreSansChamp();
  });
});

describe("SatisfactionPortailForm", () => {
  const monter = (questionAmenagements: boolean) =>
    render(
      <SatisfactionPortailForm
        questionnaireId="q"
        questionAmenagements={questionAmenagements}
        soumettreSatisfactionAction={vi.fn(async () => ({ error: RESEAU }))}
      />,
    );

  it("aménagements sans réponse : le groupe est marqué, focus sur « Oui », effacé au choix", async () => {
    monter(true);
    soumettre();
    await attendreFautif(
      /aménagements/,
      () => groupe(/aménagements prévus/),
      () => screen.getByLabelText("Oui"),
    );
    fireEvent.click(screen.getByLabelText("Oui"));
    attendreEfface();
  });

  it("erreur de réseau : aucun champ marqué", async () => {
    monter(true);
    fireEvent.click(screen.getByLabelText("Oui"));
    soumettre();
    await attendreSansChamp();
  });
});

describe("PositionnementPortailForm", () => {
  const catalogue = {
    types: [{ code: "rythme", libelle: "Rythme" }],
    mesures: [{ code: "pauses", libelle: "Pauses", types: ["rythme"], complexe: false }],
    champs: { types: "t", mesures: "m", commentaire: "co", consentement: "c", choix: "ch" },
    commentaireMax: 500,
  };
  const monter = (structuree = false) =>
    render(
      <PositionnementPortailForm
        questionnaireId="q"
        objectifs={[]}
        soumettreAction={vi.fn(async () => ({ error: RESEAU }))}
        {...(structuree ? { adaptationAutomatique: true, catalogueAdaptation: catalogue } : {})}
      />,
    );
  const besoin = () => groupe(/^Avez-vous besoin d'un aménagement/);

  it("besoin sans réponse : le groupe est marqué, focus sur le premier choix, effacé au choix", async () => {
    monter();
    soumettre();
    await attendreFautif(/oui ou non/, besoin, () => screen.getByLabelText(/^Non, aucun/));
    fireEvent.click(screen.getByLabelText(/^Non, aucun/));
    attendreEfface();
  });

  it("déclaration détaillée : seul le groupe à compléter est marqué, l'un après l'autre", async () => {
    monter(true);
    fireEvent.click(screen.getByLabelText(/^Oui, j'ai besoin/));
    const accord = await screen.findByLabelText(/^J'accepte que ces précisions/);
    const choix = () => groupe(/^Votre choix$/);
    // Sans accord, « Je confirme » est inactif : le premier choix actif est l'échange écrit.
    soumettre();
    await attendreFautif(/^Confirmez les aménagements/, choix, () =>
      screen.getByLabelText(/échange écrit avec le référent/),
    );
    fireEvent.click(accord);
    fireEvent.click(screen.getByLabelText(/^Je confirme/));
    attendreEfface();
    soumettre();
    await attendreFautif(
      /au moins un type/,
      () => groupe(/^Type de besoin$/),
      () => screen.getByLabelText("Rythme"),
    );
    fireEvent.click(screen.getByLabelText("Rythme"));
    fireEvent.click(screen.getByLabelText("Pauses")); // proposée d'office : on la décoche
    soumettre();
    await attendreFautif(
      /au moins un aménagement/,
      () => groupe(/^Aménagements proposés/),
      () => screen.getByLabelText("Pauses"),
    );
    fireEvent.click(accord);
    soumettre();
    await attendreFautif(/^Sans votre accord/, choix, () =>
      screen.getByLabelText(/échange écrit avec le référent/),
    );
  });

  it("erreur de réseau : aucun champ marqué", async () => {
    monter();
    fireEvent.click(screen.getByLabelText(/^Non, aucun/));
    soumettre();
    await attendreSansChamp();
  });
});

describe("DeclarationBesoinAdaptationForm", () => {
  const monter = () => {
    const action = vi.fn(async () => ({ error: RESEAU }));
    render(
      <DeclarationBesoinAdaptationForm
        situationDeclaree={false}
        declarerHandicapAction={action}
        declarerBesoinAmenagementAction={action}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Signaler un besoin/ }));
    fireEvent.change(screen.getByLabelText(/ce dont vous avez besoin/), {
      target: { value: "Une pause" },
    });
  };

  it("nature non choisie : le groupe est marqué, pas le texte ; focus sur le premier choix", async () => {
    monter();
    soumettre();
    await attendreFautif(
      /de quoi il s’agit/,
      () => groupe(/^De quoi s'agit-il/),
      () => screen.getByLabelText(/aménagement pratique/),
    );
    fireEvent.click(screen.getByLabelText(/aménagement pratique/));
    attendreEfface();
  });

  it("erreur de réseau : aucun champ marqué", async () => {
    monter();
    fireEvent.click(screen.getByLabelText(/aménagement pratique/));
    soumettre();
    await attendreSansChamp();
  });

  it("R4 : les deux boutons passent à la ligne en entier, jamais au milieu d'un mot", () => {
    monter();
    const [transmettre, annuler] = ["Transmettre", "Annuler"].map((name) =>
      screen.getByRole("button", { name }),
    );
    expect(transmettre!.className).toContain("whitespace-nowrap");
    expect(annuler!.className).toContain("whitespace-nowrap");
    expect(transmettre!.parentElement!.className).toContain("flex-wrap");
  });
});

describe("EnqueteEntrepriseForm", () => {
  beforeEach(() => enquete.mockReset().mockResolvedValue({ error: RESEAU }));

  it("note manquante : le groupe est marqué, focus sur la première note, effacé au choix", async () => {
    render(<EnqueteEntrepriseForm token="t" v2027 />);
    soumettre();
    await attendreFautif(
      /choisir une note/,
      () => groupe(/votre entreprise est/),
      () => screen.getByLabelText(/^1 :/),
    );
    expect(enquete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/^4 :/));
    attendreEfface();
  });

  it("erreur de réseau : aucun champ marqué", async () => {
    render(<EnqueteEntrepriseForm token="t" v2027 />);
    fireEvent.click(screen.getByLabelText(/^4 :/));
    soumettre();
    await attendreSansChamp();
  });

  it("R10 : l'astérisque est tenu au dernier mot par une espace insécable", () => {
    render(<EnqueteEntrepriseForm token="t" />);
    expect(document.querySelector("legend")!.textContent).toMatch(/est…\u00a0\*$/);
  });
});

describe("EmargementForm", () => {
  const monter = (refus: { raison: string; message: string }) => {
    render(
      <EmargementForm
        token="t"
        stagiaireNom="Prénom Nom"
        formationIntitule="Formation"
        organisme="Organisme"
        creneaux={[
          {
            id: "a",
            jourLisible: "11 mars 2027",
            demiJourneeLisible: "la matinée",
            horaires: "9h00-17h00",
            formateurNom: "",
            etat: "signable",
            mentions: ["Mention."],
          },
        ]}
        signerAction={vi.fn(async () => ({ ok: false as const, ...refus }))}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Signer" }));
    fireEvent.click(screen.getByText("mode-accessible"));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(nom(), { target: { value: "Une Autre" } });
    fireEvent.click(screen.getByRole("button", { name: /^Valider/ }));
  };
  const nom = () => screen.getByLabelText("Saisissez vos prénom et nom");

  it.each(["nom_non_concordant", "nom_requis"])(
    "refus « %s » : le nom est marqué et reçoit le focus, pas la case ; effacé à la frappe",
    async (raison) => {
      monter({ raison, message: "Le nom saisi ne correspond pas." });
      await attendreFautif(/Le nom saisi/, nom);
      fireEvent.input(nom(), { target: { value: "Prénom Nom" } });
      attendreEfface();
    },
  );

  it.each(["trop_de_tentatives", "stockage", "nom_tape_reserve_adaptation"])(
    "refus « %s » : aucun champ marqué",
    async (raison) => {
      monter({ raison, message: RESEAU });
      await attendreSansChamp();
    },
  );
});

describe("PieceSignatureForm", () => {
  type Props = ComponentProps<typeof PieceSignatureForm>;
  const monter = (refus: { raison: string; message: string; champ?: string }) => {
    const signer = vi.fn(async () => ({ ok: false as const, ...refus }));
    const demander = vi.fn(async () => ({ ok: false as const, raison: "x", message: RESEAU }));
    render(
      <PieceSignatureForm
        token="t"
        numero="AXI-DOC-1"
        dateValiditeLisible={null}
        organismeNom="Organisme"
        clientRaisonSociale={null}
        signataireNom="Dominique Exemple"
        signataireQualite={null}
        pieceLibelle="devis"
        pdfUrl={null}
        mentions={["J'accepte."]}
        cgv={{ version: "v", libelle: "l", href: "/a", pdfHref: "/b" }}
        declaration
        signerAction={signer as Props["signerAction"]}
        demanderCodeAction={demander as unknown as NonNullable<Props["demanderCodeAction"]>}
      />,
    );
  };
  const signer = () => {
    fireEvent.click(screen.getByText("mode-accessible"));
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    fireEvent.change(nom(), { target: { value: "Dominique Exemple" } });
    fireEvent.change(fonction(), { target: { value: "Gérance" } });
    fireEvent.change(code(), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /^Signer/ }));
  };
  const nom = () => screen.getByLabelText("Votre nom et prénom");
  const fonction = () => screen.getByLabelText("Votre fonction dans la société");
  const code = () => screen.getByLabelText("Code reçu par e-mail");

  it.each([
    ["code_refuse", undefined, code],
    ["code_requis", undefined, code],
    ["declaration_requise", "nom_invalide", nom],
    ["declaration_requise", "fonction_invalide", fonction],
    [
      "declaration_requise",
      "pouvoir_non_declare",
      () => screen.getByLabelText(/le pouvoir d'engager/),
    ],
    ["cgv_non_acceptees", undefined, () => screen.getByLabelText(/^J'ai lu et j'accepte/)],
  ] as const)(
    "refus « %s » (%s) : ce champ seul est marqué et focalisé",
    async (raison, champ, cible) => {
      monter({ raison, message: "À corriger.", ...(champ ? { champ } : {}) });
      signer();
      await attendreFautif(/À corriger/, cible);
      fireEvent.input(cible());
      attendreEfface();
    },
  );

  it.each(["trop_de_tentatives", "code_bloque", "lien_expire"])(
    "refus « %s » : aucun champ marqué",
    async (raison) => {
      monter({ raison, message: RESEAU });
      signer();
      await attendreSansChamp();
    },
  );

  it("échec d'envoi du code : aucun champ marqué", async () => {
    monter({ raison: "x", message: "x" });
    fireEvent.click(screen.getByRole("button", { name: /recevoir mon code/i }));
    await attendreSansChamp();
  });
});

it("portail 2027 : le champ fautif a un contour d'erreur, car le message peut être hors de l'écran", () => {
  const css = readFileSync("public/refonte/pages/portail.css", "utf8");
  expect(css).toMatch(/\.esp \[aria-invalid=true\]\{outline:3px solid var\(--err\)/);
});
