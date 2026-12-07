// Entrée dans « En une phrase » / « Note /20 » ne doit JAMAIS soumettre « Reporté » (07/12/2026).
// Le premier bouton submit d'un formulaire reçoit la soumission implicite (touche Entrée) :
// il doit donc être un bouton neutre DÉSACTIVÉ (un bouton par défaut désactivé bloque la
// soumission implicite), et « Reporté » ne doit venir qu'après.

import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));
vi.mock("@/features/admin-rendezvous/apercu-contrat-apporteur", () => ({
  apercuContratApporteurAction: vi.fn(),
}));
vi.mock("@/features/admin-rendezvous/issue-apporteur-actions", () => ({
  apercuIssueApporteurAction: vi.fn(),
  enregistrerIssueApporteurAction: vi.fn(),
  ouvrirDossierEtEnvoyerLienAction: vi.fn(),
  creerFicheEtPreparerContratAction: vi.fn(),
}));
vi.mock("@/features/admin-rendezvous/issue-formateur-actions", () => ({
  apercuIssueFormateurAction: vi.fn(),
  enregistrerIssueFormateurAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { IssueEchangeApporteurForm } from "../IssueEchangeApporteurForm";
import { IssueEchangeFormateurForm } from "../IssueEchangeFormateurForm";

function premierSubmit(form: HTMLFormElement): HTMLButtonElement {
  const b = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!b) throw new Error("aucun bouton submit");
  return b;
}

describe.each([
  ["apporteur", () => <IssueEchangeApporteurForm calendlyEventId="evt_1" />],
  ["formateur", () => <IssueEchangeFormateurForm calendlyEventId="evt_1" />],
])("formulaire d'issue (%s)", (_nom, rendu) => {
  it("le premier bouton submit est neutre et désactivé, sans valeur d'issue", () => {
    const { container } = render(rendu());
    const form = container.querySelector("form") as HTMLFormElement;
    const premier = premierSubmit(form);
    expect(premier.disabled).toBe(true);
    expect(premier.getAttribute("name")).toBeNull();
    expect(premier.getAttribute("value")).toBeNull();
  });

  it("« Reporté » existe toujours, après le bouton neutre", () => {
    const { container } = render(rendu());
    const form = container.querySelector("form") as HTMLFormElement;
    const reporte = form.querySelector<HTMLButtonElement>('button[value="reporte"]');
    expect(reporte).not.toBeNull();
    expect(premierSubmit(form)).not.toBe(reporte);
  });
});
