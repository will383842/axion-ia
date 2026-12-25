/**
 * L'encadré « Prévenir les inscrits » et son bouton : ce qui se voit avant le clic, la lecture
 * seule, et un échec dit comme un échec.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const faux = vi.hoisted(() => ({ lire: vi.fn(), action: vi.fn() }));

vi.mock("@/server/qualiopi/sessions/lecture-annonce", () => ({ lireAnnonce: faux.lire }));
vi.mock("@/server/actions/qualiopi/session-prevenir-inscrits", () => ({
  prevenirInscritsAction: faux.action,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

import { PrevenirInscrits } from "./PrevenirInscrits";
import { PrevenirInscritsBouton } from "./PrevenirInscritsBouton";

const verdict = {
  type: "changement",
  cas: "modification",
  changements: ["dates"],
  ancienDebut: "2099-11-03",
  ancienneFin: "2099-11-04",
  incertain: false,
  nonCitesAuReport: [],
  annonce: { debut: "2099-11-10", fin: "2099-11-11" },
};
const lu = (over: object = {}) => ({
  session: { statut: "planifiee" },
  refus: null,
  stagiaires: [{ verdict }, { verdict: { type: "refus", motif: "rien" } }],
  entreprises: [{ verdict }],
  ...over,
});

const afficher = async (peutEcrire = true) =>
  render(await PrevenirInscrits({ sessionId: "s", baseSessions: "/s", peutEcrire }));

beforeEach(() => {
  faux.lire.mockResolvedValue(lu());
});
afterEach(cleanup);

describe("encadré « Prévenir les inscrits »", () => {
  it("montre l'ancienne et la nouvelle valeur, et les seules personnes visées", async () => {
    await afficher();
    const texte = document.body.textContent;
    expect(texte).toContain("du 03/11/2099 au 04/11/2099 → du 10/11/2099 au 11/11/2099");
    expect(texte).toContain("Personnes visées : 1 stagiaire(s) et 1 entreprise(s)");
    expect(screen.queryByRole("button")).not.toBeNull();
  });

  it("origine inconnue : la phrase prudente est affichée", async () => {
    faux.lire.mockResolvedValue(lu({ stagiaires: [{ verdict: { ...verdict, incertain: true } }] }));
    await afficher();
    expect(document.body.textContent).toContain("nous ne pouvons pas dire si les horaires");
  });

  it("lecture seule : aucun bouton", async () => {
    await afficher(false);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("personne à viser : le motif, sans bouton", async () => {
    faux.lire.mockResolvedValue(lu({ refus: "Rien n'a changé." }));
    await afficher();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("une panne de lecture est dite, sans casser la page", async () => {
    faux.lire.mockRejectedValue(new Error("base muette"));
    await afficher();
    expect(screen.getByRole("alert").textContent).toContain("Impossible de vérifier");
  });
});

describe("bouton", () => {
  it.each([
    ["erreur rendue", () => faux.action.mockResolvedValue({ error: "Refusé." })],
    ["exception", () => faux.action.mockRejectedValue(new Error("forbidden"))],
  ])("%s : une alerte, qui prend le focus", async (_n, preparer) => {
    preparer();
    render(<PrevenirInscritsBouton sessionId="s" />);
    fireEvent.click(screen.getByRole("button"));
    const alerte = await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(alerte));
  });
});
