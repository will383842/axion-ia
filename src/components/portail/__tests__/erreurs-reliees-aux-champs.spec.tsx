/**
 * Portail, erreurs des sept formulaires (recette finale 2027, R5) : le champ fautif est marqué, relié au message
 * et reçoit le focus ; un champ juste n'est pas marqué ; un échec réseau ou serveur ne marque aucun champ.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { validerDeclaration } from "@/server/qualiopi/devis/signature-renforcee";

import { DeclarationBesoinAdaptationForm } from "../DeclarationBesoinAdaptationForm";
import { EmargementForm } from "../EmargementForm";
import { EnqueteEntrepriseForm } from "../EnqueteEntrepriseForm";
import { PieceSignatureForm } from "../PieceSignatureForm";
import { PositionnementPortailForm, type CatalogueAdaptation } from "../PositionnementPortailForm";
import { SatisfactionPortailForm } from "../SatisfactionPortailForm";
import { SatisfactionV2PortailForm } from "../SatisfactionV2PortailForm";

const m = vi.hoisted(() => ({ enquete: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/enquete-public", () => ({
  soumettreEnqueteEntrepriseAction: m.enquete,
}));

type Reponse = () => Promise<unknown>;
const coupure: Reponse = () => Promise.reject(new TypeError("Failed to fetch"));
const refus: Reponse = async () => ({ error: "Refus du serveur" });

const marques = () => [...document.querySelectorAll<HTMLElement>("[aria-invalid]")];
const bouton = (nom: RegExp | string) => screen.getByRole("button", { name: nom });
const soumettre = () => fireEvent.submit(document.querySelector("form")!);

/** Un seul champ marqué, relié au seul message affiché, et le focus dessus (ou sur le premier choix du groupe). */
async function attendreFautif(champ: () => HTMLElement, texte: RegExp, focus = champ) {
  const message = await screen.findByRole("alert");
  expect(message.textContent).toMatch(texte);
  expect(message.id).not.toBe("");
  expect(marques()).toEqual([champ()]);
  expect(champ().getAttribute("aria-invalid")).toBe("true");
  expect(champ().getAttribute("aria-describedby")).toBe(message.id);
  await waitFor(() => expect(document.activeElement).toBe(focus()));
}

/** Le message est là, aucun champ n'est marqué, le focus n'a pas été pris. */
async function attendreGeneral(texte: RegExp) {
  const avant = document.activeElement;
  expect((await screen.findByRole("alert")).textContent).toMatch(texte);
  await waitFor(() => expect(document.querySelector("button:disabled")).toBeNull());
  expect(marques()).toEqual([]);
  expect(document.activeElement).toBe(avant);
}

const rienAffiche = () => {
  expect(screen.queryByRole("alert")).toBeNull();
  expect(marques()).toEqual([]);
};

const RESEAU = /Envoi impossible.*connexion/;
beforeEach(() => {
  m.enquete.mockReset();
});

describe("avis, version 2", () => {
  const monter = (action: Reponse, questionAmenagements = false) =>
    render(
      <SatisfactionV2PortailForm
        questionnaireId="q"
        type="satisfaction_chaud"
        objectifs={["Rédiger"]}
        questionAmenagements={questionAmenagements}
        soumettreAction={action as never}
      />,
    );
  const groupe = () => screen.getByRole("group", { name: "Satisfaction globale" });

  it("note absente : le groupe est marqué, focus sur la première note, puis l'erreur part", async () => {
    monter(refus);
    fireEvent.click(bouton(/^Envoyer/));
    await attendreFautif(groupe, /satisfaction globale/, () =>
      bouton("Satisfaction globale : 1 sur 5"),
    );
    expect(groupe().tagName).toBe("FIELDSET");
    fireEvent.click(bouton("Satisfaction globale : 4 sur 5"));
    rienAffiche();
  });

  it("aménagements sans réponse : ce groupe seul est marqué, la note juste ne l'est pas", async () => {
    monter(refus, true);
    fireEvent.click(bouton("Satisfaction globale : 4 sur 5"));
    // Un vrai clic : la bulle du navigateur ne doit pas arrêter l'envoi avant notre message.
    fireEvent.click(bouton(/^Envoyer/));
    await attendreFautif(
      () => screen.getByRole("group", { name: /aménagements prévus/ }),
      /aménagements/,
      () => screen.getByLabelText("Oui"),
    );
    fireEvent.click(screen.getByLabelText("Non"));
    rienAffiche();
  });

  it.each([
    ["réseau", coupure, RESEAU],
    ["serveur", refus, /Refus du serveur/],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    monter(action);
    fireEvent.click(bouton("Satisfaction globale : 4 sur 5"));
    fireEvent.click(bouton(/^Envoyer/));
    await attendreGeneral(texte);
  });
});

describe("avis, version 1", () => {
  const monter = (action: Reponse, questionAmenagements = false) =>
    render(
      <SatisfactionPortailForm
        questionnaireId="q"
        questionAmenagements={questionAmenagements}
        soumettreSatisfactionAction={action as never}
      />,
    );

  it("aménagements sans réponse : le groupe est marqué et focalisé", async () => {
    monter(refus, true);
    fireEvent.click(bouton(/^Envoyer/));
    await attendreFautif(
      () => screen.getByRole("group", { name: /aménagements prévus/ }),
      /aménagements/,
      () => screen.getByLabelText("Oui"),
    );
    fireEvent.click(screen.getByLabelText("Oui"));
    rienAffiche();
  });

  it.each([
    ["réseau", coupure, RESEAU],
    ["serveur", refus, /Refus du serveur/],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    monter(action);
    fireEvent.click(bouton(/^Envoyer/));
    await attendreGeneral(texte);
  });
});

describe("positionnement", () => {
  const CATALOGUE: CatalogueAdaptation = {
    types: [
      { code: "rythme", libelle: "Rythme" },
      { code: "autre", libelle: "Autre" },
    ],
    mesures: [{ code: "pauses", libelle: "Pauses", types: ["rythme"], complexe: false }],
    champs: { types: "t", mesures: "m", commentaire: "c", consentement: "k", choix: "x" },
    commentaireMax: 500,
  };
  const monter = (action: Reponse, structuree = false) =>
    render(
      <PositionnementPortailForm
        questionnaireId="q"
        objectifs={[]}
        adaptationAutomatique={structuree}
        catalogueAdaptation={CATALOGUE}
        soumettreAction={action as never}
      />,
    );
  const groupe = (nom: RegExp) => () => screen.getByRole("group", { name: nom });

  it("besoin sans réponse : le groupe est marqué, focus sur le premier choix, puis l'erreur part", async () => {
    monter(refus);
    fireEvent.click(bouton(/^Envoyer/));
    await attendreFautif(groupe(/besoin d'un aménagement/), /oui ou non/, () =>
      screen.getByLabelText(/^Non/),
    );
    fireEvent.click(screen.getByLabelText(/^Non/));
    rienAffiche();
  });

  it("déclaration détaillée : chaque refus marque son propre groupe", async () => {
    monter(refus, true);
    fireEvent.click(screen.getByLabelText(/^Oui/));
    const accord = await screen.findByLabelText(/^J'accepte/);
    const envoyer = () => fireEvent.click(bouton(/^Envoyer/));
    const choix = groupe(/^Votre choix/);
    // « Je confirme » est inactif sans accord : le focus va au premier choix possible.
    envoyer();
    await attendreFautif(choix, /Confirmez les aménagements/, () =>
      screen.getByLabelText(/échange écrit/),
    );
    fireEvent.click(accord);
    rienAffiche();
    fireEvent.click(screen.getByLabelText(/^Je confirme/));
    envoyer();
    await attendreFautif(groupe(/^Type de besoin/), /un type de besoin/, () =>
      screen.getByLabelText("Rythme"),
    );
    // Aucun aménagement proposé pour ce type : c'est le choix qui est marqué.
    fireEvent.click(screen.getByLabelText("Autre"));
    rienAffiche();
    envoyer();
    await attendreFautif(choix, /au moins un aménagement/, () =>
      screen.getByLabelText(/^Je confirme/),
    );
    fireEvent.click(screen.getByLabelText("Rythme"));
    fireEvent.click(screen.getByLabelText("Pauses"));
    envoyer();
    await attendreFautif(groupe(/^Aménagements proposés/), /au moins un aménagement/, () =>
      screen.getByLabelText("Pauses"),
    );
  });

  it.each([
    ["réseau", coupure, RESEAU],
    ["serveur", refus, /Refus du serveur/],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    monter(action);
    fireEvent.click(screen.getByLabelText(/^Non/));
    fireEvent.click(bouton(/^Envoyer/));
    await attendreGeneral(texte);
  });
});

describe("besoin d'adaptation (Mon compte)", () => {
  const monter = (action: Reponse) => {
    render(
      <DeclarationBesoinAdaptationForm
        situationDeclaree={false}
        declarerHandicapAction={action as never}
        declarerBesoinAmenagementAction={action as never}
      />,
    );
    fireEvent.click(bouton(/^Signaler/));
    fireEvent.change(screen.getByLabelText(/dont vous avez besoin/), {
      target: { value: "Une pause" },
    });
  };

  it("nature non choisie : le groupe est marqué, le texte juste ne l'est pas", async () => {
    monter(refus);
    soumettre();
    await attendreFautif(
      () => screen.getByRole("group", { name: /De quoi/ }),
      /de quoi il s’agit/,
      () => screen.getByLabelText(/aménagement pratique/),
    );
    fireEvent.click(screen.getByLabelText(/aménagement pratique/));
    rienAffiche();
  });

  it.each([
    ["réseau", coupure, RESEAU],
    ["serveur", refus, /Refus du serveur/],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    monter(action);
    fireEvent.click(screen.getByLabelText(/aménagement pratique/));
    fireEvent.click(bouton("Transmettre"));
    await attendreGeneral(texte);
  });
});

describe.each([true, false])("enquête entreprise (habillage 2027 : %s)", (v2027) => {
  it("note absente : le groupe est marqué, focus sur la première note, puis l'erreur part", async () => {
    render(<EnqueteEntrepriseForm token="t" v2027={v2027} />);
    soumettre();
    await attendreFautif(
      () => screen.getByRole("group", { name: /Globalement/ }),
      /choisir une note/,
      () => screen.getByRole("radio", { name: /^1/ }),
    );
    fireEvent.click(screen.getByRole("radio", { name: /^4/ }));
    rienAffiche();
  });

  it.each([
    ["réseau", coupure, RESEAU],
    ["serveur", refus, /Refus du serveur/],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    m.enquete.mockImplementation(action);
    render(<EnqueteEntrepriseForm token="t" v2027={v2027} />);
    fireEvent.click(screen.getByRole("radio", { name: /^4/ }));
    fireEvent.click(bouton(/^Envoyer/));
    await attendreGeneral(texte);
  });

  it("R10 : l'astérisque reste avec le dernier mot", () => {
    render(<EnqueteEntrepriseForm token="t" v2027={v2027} />);
    expect(document.querySelector("legend")!.textContent).toMatch(/est…\u00a0\*$/);
  });
});

describe("émargement, nom tapé", () => {
  const monter = (action: Reponse) => {
    render(
      <EmargementForm
        token="t"
        stagiaireNom="Alix Exemple"
        formationIntitule="Formation"
        organisme="Organisme"
        creneaux={[
          {
            id: "c1",
            jourLisible: "Lundi",
            demiJourneeLisible: "matin",
            horaires: "9 h",
            formateurNom: "",
            etat: "signable",
            mentions: [],
          },
        ]}
        signerAction={action as never}
      />,
    );
    fireEvent.click(bouton("Signer"));
    fireEvent.click(bouton(/sans tracer/));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.input(screen.getByRole("textbox"), { target: { value: "Une Autre" } });
    fireEvent.click(bouton("Valider ma signature"));
  };

  it.each(["nom_non_concordant", "nom_requis"])(
    "%s : le nom est marqué et focalisé, la case juste ne l'est pas, puis l'erreur part",
    async (raison) => {
      monter(async () => ({ ok: false, raison, message: "Nom différent" }));
      await attendreFautif(() => screen.getByRole("textbox"), /Nom différent/);
      fireEvent.input(screen.getByRole("textbox"), { target: { value: "Alix Exemple" } });
      rienAffiche();
    },
  );

  it.each([
    ["réseau", coupure, RESEAU],
    [
      "stockage",
      async () => ({ ok: false, raison: "stockage", message: "Refus du serveur" }),
      /Refus/,
    ],
    [
      "signature réservée",
      async () => ({ ok: false, raison: "nom_tape_reserve_adaptation", message: "Réservée" }),
      /Réservée/,
    ],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    monter(action as Reponse);
    await attendreGeneral(texte);
  });
});

describe("signature d'une pièce", () => {
  const monter = (action: Reponse) => {
    render(
      <PieceSignatureForm
        token="t"
        numero="P-1"
        dateValiditeLisible={null}
        organismeNom="Organisme"
        clientRaisonSociale={null}
        signataireNom="Alix Exemple"
        signataireQualite={null}
        pieceLibelle="devis"
        pdfUrl={null}
        mentions={["J'accepte."]}
        declaration
        demanderCodeAction={async () => ({ ok: true, destinataireMasque: "a***@example.test" })}
        signerAction={action as never}
      />,
    );
    fireEvent.click(bouton(/sans tracer/));
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    for (const [champ, value] of [
      [/nom et prénom/, "Alix Exemple"],
      [/fonction/, "Gérance"],
      [/Code reçu/, "123456"],
    ] as const)
      fireEvent.input(screen.getByLabelText(champ), { target: { value } });
    fireEvent.click(bouton("Signer devis"));
  };
  const refuser = (raison: string, message: string) => async () => ({ ok: false, raison, message });
  const messageDe = (nom: string, fonction: string) => {
    const r = validerDeclaration({ nom, fonction, pouvoirEngager: true });
    if (r.ok) throw new Error("refus attendu");
    return r.message;
  };

  // Les messages de la déclaration sont ceux du serveur : s'ils changent, le champ désigné doit rester le bon.
  it.each([
    ["code_refuse", "Code refusé", /Code reçu/],
    ["code_requis", "Saisissez le code", /Code reçu/],
    ["declaration_requise", messageDe("\u0000", "Gérance"), /nom et prénom/],
    ["declaration_requise", messageDe("Alix Exemple", "\u0000"), /fonction/],
  ])("%s (%s) : le bon champ est marqué et focalisé, puis l'erreur part", async (r, texte, nom) => {
    monter(refuser(r, texte));
    const champ = () => screen.getByLabelText(nom);
    await attendreFautif(champ, new RegExp(texte.slice(0, 15)));
    fireEvent.input(champ(), { target: { value: "654321" } });
    rienAffiche();
  });

  it.each([
    ["réseau", coupure, RESEAU],
    ["stockage", refuser("stockage", "Refus du serveur"), /Refus/],
    ["blocage", refuser("code_bloque", "Trop de codes faux"), /Trop de codes/],
  ])("erreur de %s : aucun champ marqué", async (_n, action, texte) => {
    monter(action);
    await attendreGeneral(texte);
  });
});

describe("R4 : besoin d'adaptation sur petit écran", () => {
  const css = readFileSync(resolve(process.cwd(), "public/refonte/pages/portail.css"), "utf8");

  it("les boutons passent à la ligne au lieu de se couper, l'exemple du champ tient en entier", () => {
    expect(css).toContain(".esp .formu form>.flex{flex-wrap:wrap}");
    expect(css).toContain(".esp .formu form>.flex>button{white-space:nowrap}");
    expect(css).toMatch(/max-width:389px\)\{\.esp \.formu #besoin-adaptation\{min-height:\d+px\}/);
  });

  it("ces règles visent bien la rangée des deux boutons", () => {
    const { container } = render(
      <div className="esp">
        <div className="formu">
          <DeclarationBesoinAdaptationForm
            situationDeclaree={false}
            declarerHandicapAction={vi.fn()}
            declarerBesoinAmenagementAction={vi.fn()}
          />
        </div>
      </div>,
    );
    fireEvent.click(bouton(/^Signaler/));
    const vises = container.querySelectorAll(".esp .formu form>.flex>button");
    expect([...vises].map((b) => b.textContent)).toEqual(["Transmettre", "Annuler"]);
    expect(container.querySelector(".esp .formu #besoin-adaptation")).not.toBeNull();
  });
});
