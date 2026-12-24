// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { envoyerDefaut } = vi.hoisted(() => ({ envoyerDefaut: vi.fn() }));
vi.mock("@/features/unified-contact/actions", () => ({
  submitUnifiedContactAction: envoyerDefaut,
  finaliserPiecesJointesAction: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => "fr" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/fr/contact" }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: unknown;
    children?: React.ReactNode;
    className?: string;
  }) => (
    <a href={typeof href === "string" ? href : "/"} className={className}>
      {children}
    </a>
  ),
}));

import { UnifiedContactForm } from "../UnifiedContactForm";

class ResizeObserverFactice {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverFactice);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function remplir() {
  const champ = (id: string, valeur: string) =>
    fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value: valeur } });
  fireEvent.click(document.querySelector('input[name="type"]') as HTMLElement);
  champ("unified-prenom", "Paul");
  champ("unified-nom-famille", "Martin");
  champ("unified-email", "paul@example.org");
  champ("unified-telephone", "0600000000");
  champ("unified-ville", "Lyon");
  champ("unified-message", "Nous voudrions comprendre comment l'IA peut aider notre équipe.");
  fireEvent.click(document.getElementById("unified-consent") as HTMLElement);
}

describe("UnifiedContactForm — props [E1b]", () => {
  it("sans champsEquipe : ni SIRET ni case de rappel", () => {
    render(<UnifiedContactForm />);
    expect(screen.queryByLabelText(/SIRET/)).toBeNull();
    expect(screen.queryByText(/être rappelé par/)).toBeNull();
    expect(screen.getByLabelText(/Société/)).toBeTruthy();
  });

  it("case de consentement : contour des champs du socle, brique une fois cochée, focus visible", () => {
    render(<UnifiedContactForm />);
    const classes = document.getElementById("unified-consent")!.className.split(" ");
    expect(classes).toContain("before:border-border-field");
    expect(classes).not.toContain("before:border-border");
    expect(classes).toContain("data-[state=checked]:before:border-terracotta");
    expect(classes.join(" ")).not.toMatch(/data-\[state=checked\]:before:(?:bg|border)-primary/);
    expect(classes).toContain("focus-visible:ring-2");
  });

  it("avec champsEquipe : les deux champs existent", () => {
    render(<UnifiedContactForm champsEquipe={{ prenom: "Marie" }} />);
    const siret = screen.getByLabelText("SIRET de votre entreprise (facultatif)");
    expect(siret.getAttribute("name")).toBe("siret");
    expect(siret.getAttribute("inputmode")).toBe("numeric");
    expect(
      screen.getByText("14 chiffres. Sans SIRET, indiquez simplement le nom de votre entreprise."),
    ).toBeTruthy();
    const case_ = screen.getByLabelText(
      "J'accepte d'être rappelé(e) par Marie ou par Axion-IA.com au sujet de cette demande.",
    );
    expect(case_.getAttribute("type")).toBe("checkbox");
    expect((case_ as HTMLInputElement).checked).toBe(false);
    expect(case_.getAttribute("name")).toBe("rappelSouhaite");
  });

  const cas: Array<
    [string, { informe: boolean; avecCoordonnees: boolean; rappelSouhaite: boolean }, string]
  > = [
    [
      "rappel + coordonnées",
      { informe: true, avecCoordonnees: true, rappelSouhaite: true },
      "Axion-IA.com vous rappelle. Marie est informé(e) de votre souhait.",
    ],
    [
      "rappel sans coordonnées",
      { informe: true, avecCoordonnees: false, rappelSouhaite: true },
      "Axion-IA.com vous rappelle.",
    ],
    [
      "informé sans rappel",
      { informe: true, avecCoordonnees: true, rappelSouhaite: false },
      "Axion-IA.com a bien reçu votre message et vous répond. Marie en est informé(e).",
    ],
    [
      "ni l'un ni l'autre",
      { informe: false, avecCoordonnees: false, rappelSouhaite: false },
      "Axion-IA.com a bien reçu votre message et vous répond.",
    ],
  ];

  it.each(cas)("écran de réussite : %s", async (_nom, issue, phrase) => {
    const action = vi.fn().mockResolvedValue({
      ok: true,
      submissionId: "sub_1",
      equipe: { prenom: "Marie", ...issue },
    });
    render(
      <UnifiedContactForm
        action={action}
        champsEquipe={{ prenom: "Marie", depuisAppel: "equipe-marie-lyon-email" }}
      />,
    );
    remplir();
    fireEvent.change(screen.getByLabelText(/SIRET/), { target: { value: "12345678901234" } });
    fireEvent.click(screen.getByLabelText(/J'accepte d'être rappelé\(e\) par Marie/));
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(screen.getByText("Message bien reçu.")).toBeTruthy());
    expect(screen.getByText(phrase)).toBeTruthy();
    expect(screen.getByText("Une simple question ? Nous vous répondons par e-mail.")).toBeTruthy();
    const bouton = screen.getByText("Réserver un appel (gratuit)");
    expect(bouton.getAttribute("href")).toBe("/appel");
    expect(bouton.getAttribute("class")).toContain(
      "plausible-event-name=Appel+clic plausible-event-depuis=equipe-marie-lyon-email",
    );
    // L'action liée reçoit SIRET et case ; l'action par défaut n'est pas appelée.
    const fd = action.mock.calls[0]![1] as FormData;
    expect(fd.get("siret")).toBe("12345678901234");
    expect(fd.get("rappelSouhaite")).toBe("true");
    expect(envoyerDefaut).not.toHaveBeenCalled();
  });

  it("sans champsEquipe : l'action par défaut part sans siret ni rappelSouhaite, écran inchangé", async () => {
    envoyerDefaut.mockResolvedValue({ ok: true, submissionId: "sub_2" });
    render(<UnifiedContactForm />);
    remplir();
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(screen.getByText("Demande reçue.")).toBeTruthy());
    const fd = envoyerDefaut.mock.calls[0]![1] as FormData;
    expect(fd.has("siret")).toBe(false);
    expect(fd.has("rappelSouhaite")).toBe(false);
  });
});
