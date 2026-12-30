// @vitest-environment jsdom
// Coupure réseau pendant l'envoi : le jeton anti-robot est à usage unique, le formulaire doit en
// demander un neuf, sinon le nouvel essai perd ses pièces et son accusé. La saisie reste à l'écran.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const { envoyer, renouveler } = vi.hoisted(() => ({ envoyer: vi.fn(), renouveler: vi.fn() }));
vi.mock("@/features/unified-contact/actions", () => ({
  submitUnifiedContactAction: envoyer,
  finaliserPiecesJointesAction: vi.fn(),
}));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: "jeton-1", widget: null, reset: renouveler }),
}));
vi.mock("next-intl", () => ({ useLocale: () => "fr" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/fr/contact" }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "/fr/contact"}>{children}</a>
  ),
}));

import { UnifiedContactForm } from "../UnifiedContactForm";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

// Le formulaire relance l'erreur après l'avoir affichée : on l'absorbe ici.
const ecouteurs = process.listeners("unhandledRejection");
beforeAll(() => {
  process.removeAllListeners("unhandledRejection");
  process.on("unhandledRejection", () => undefined);
});
afterAll(() => {
  process.removeAllListeners("unhandledRejection");
  for (const e of ecouteurs) process.on("unhandledRejection", e);
});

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

describe("UnifiedContactForm, réponse perdue", () => {
  it("coupure réseau : un jeton neuf est demandé, la saisie reste, le nouvel essai aboutit", async () => {
    envoyer.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    envoyer.mockResolvedValueOnce({ ok: true, submissionId: "sub_1" });
    render(<UnifiedContactForm />);
    remplir();
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(renouveler).toHaveBeenCalledTimes(1));
    expect((document.getElementById("unified-prenom") as HTMLInputElement).value).toBe("Paul");
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(screen.getByText("Demande reçue.")).toBeTruthy());
  });

  it("fichiers annoncés avec leur date de modification ; sans URL, rien n'est redéposé", async () => {
    const xhr = vi.fn();
    vi.stubGlobal("XMLHttpRequest", xhr);
    envoyer.mockResolvedValueOnce({
      ok: true,
      submissionId: "sub_1",
      envoiPieces: { jeton: "j", envois: [{ id: "p1", url: "", taille: 3 }] },
    });
    render(<UnifiedContactForm />);
    remplir();
    const fichier = new File(["abc"], "tarifs.csv", { lastModified: 1234 });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLElement, {
      target: { files: [fichier] },
    });
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(screen.getByText("Demande reçue.")).toBeTruthy());
    const fd = envoyer.mock.calls[0]![1] as FormData;
    expect(JSON.parse(String(fd.get("piecesAnnoncees")))).toEqual([
      { nom: "tarifs.csv", taille: 3, modifie: 1234 },
    ]);
    expect(xhr).not.toHaveBeenCalled();
  });

  it("refus du serveur : un seul jeton neuf", async () => {
    envoyer.mockResolvedValueOnce({ ok: false, error: "Trop de tentatives." });
    render(<UnifiedContactForm />);
    remplir();
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(renouveler).toHaveBeenCalled());
    expect(renouveler).toHaveBeenCalledTimes(1);
  });
});
