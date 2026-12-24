/** « E-mails à valider » : facture et convention, boutons désactivés avec une phrase. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { DroitsPiecesEmails } from "@/components/admin/qualiopi/droits-pieces-emails";
import { EmailOutboxItem } from "@/components/admin/qualiopi/EmailOutboxItem";
import { EmailAutomationSettings } from "@/components/admin/qualiopi/EmailAutomationSettings";

afterEach(cleanup);

const bouton = (nom: string | RegExp) =>
  screen.getByRole("button", { name: nom }) as HTMLButtonElement;

const carte = (template: string, peut: boolean) =>
  render(
    <DroitsPiecesEmails peutOuvrirPdf={peut}>
      <EmailOutboxItem
        id="e1"
        template={template}
        destinataire="a@example.invalid"
        sujet="S"
        clientNom={null}
        creeLe="12/11/2026"
        apercu={[]}
        nbPiecesJointes={1}
        accepteMessagePersonnalise={false}
        approuverAction={async () => ({ data: { id: "e1", envoye: true } })}
        refuserAction={async () => ({ data: { id: "e1" } })}
        apercuAction={async () => ({ error: "x" })}
      />
    </DroitsPiecesEmails>,
  );

describe.each(["facture-envoi", "convention-envoi"])("%s", (template) => {
  it("sans le droit : « Refuser » désactivé, avec une phrase", () => {
    carte(template, false);
    expect(bouton("Refuser").disabled).toBe(true);
    expect(screen.getByText(/comme l'ouverture de son PDF/)).toBeTruthy();
  });

  it("avec le droit : rien ne change", () => {
    carte(template, true);
    expect(bouton("Refuser").disabled).toBe(false);
    expect(screen.queryByText(/comme l'ouverture de son PDF/)).toBeNull();
  });

  it.each([true, false])("règle de ce gabarit, droit = %s", (peut) => {
    render(
      <DroitsPiecesEmails peutOuvrirPdf={peut}>
        <EmailAutomationSettings
          reglages={[{ id: "r", scope: "global", clientNom: null, template, mode: "validation" }]}
          clients={[]}
          templates={[template]}
          definirAction={async () => ({ data: { id: "r" } })}
          supprimerAction={async () => ({ data: { id: "r" } })}
        />
      </DroitsPiecesEmails>,
    );
    expect(bouton(/^Retirer la règle/).disabled).toBe(!peut);
    fireEvent.change(screen.getByLabelText(/Nature/), { target: { value: template } });
    expect(bouton("Enregistrer la règle").disabled).toBe(!peut);
  });
});

it.each([true, false])("règle « toutes natures + automatique », droit = %s", (peut) => {
  render(
    <DroitsPiecesEmails peutOuvrirPdf={peut}>
      <EmailAutomationSettings
        reglages={[]}
        clients={[]}
        templates={["facture-envoi"]}
        definirAction={async () => ({ data: { id: "r" } })}
        supprimerAction={async () => ({ data: { id: "r" } })}
      />
    </DroitsPiecesEmails>,
  );
  expect(bouton("Enregistrer la règle").disabled).toBe(false);
  fireEvent.change(screen.getByLabelText("Mode"), { target: { value: "auto" } });
  expect(bouton("Enregistrer la règle").disabled).toBe(!peut);
});

it("un autre gabarit reste libre", () => {
  carte("relance-devis-client", false);
  expect(bouton("Refuser").disabled).toBe(false);
});
