/** Formulaire « Podcast » v2027 : validation locale, aucun envoi sans consentement, envoi `forme=court` sans code postal. */
// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const action = vi.hoisted(() => vi.fn());
vi.mock("@/features/podcast-request/actions", () => ({ submitPodcastRequestAction: action }));
vi.mock("next-intl", () => ({ useLocale: () => "fr", useTranslations: () => (k: string) => k }));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: null, widget: null, reset: () => {} }),
}));

import { FormulairePodcast2027 } from "../PodcastRequestForm";

function remplir() {
  const dans = (label: RegExp, v: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value: v } });
  dans(/^Entreprise/, "Boulangerie Martin");
  dans(/Nom du dirigeant/, "Anne Martin");
  dans(/^E-mail/, "anne@martin.fr");
  dans(/^Ville/, "Grenoble");
}

beforeEach(() => action.mockReset());

describe("FormulairePodcast2027", () => {
  it("refuse l'envoi sans consentement et n'appelle pas l'action", async () => {
    render(<FormulairePodcast2027 />);
    remplir();
    fireEvent.click(screen.getByRole("button", { name: /Demander un tournage/ }));
    expect(await screen.findByText(/Cochez la case/)).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });
  it("signale les champs vides", async () => {
    render(<FormulairePodcast2027 />);
    fireEvent.click(screen.getByRole("button", { name: /Demander un tournage/ }));
    expect(await screen.findByText(/5 champs à corriger/)).toBeTruthy();
  });
  it("envoie forme=court, consent=true, sans code postal ni téléphone", async () => {
    action.mockResolvedValue({ ok: true, requestId: "x" });
    render(<FormulairePodcast2027 />);
    remplir();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Demander un tournage/ }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const fd = action.mock.calls[0]![1] as FormData;
    expect(fd.get("forme")).toBe("court");
    expect(fd.get("consent")).toBe("true");
    expect(fd.get("companyName")).toBe("Boulangerie Martin");
    expect(fd.get("postalCode")).toBeNull();
    expect(await screen.findByText("Demande reçue.")).toBeTruthy();
  });
});
