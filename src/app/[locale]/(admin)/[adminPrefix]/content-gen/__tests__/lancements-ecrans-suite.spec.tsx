/**
 * Écrans de lancement manuel : « déjà lancée » dit à l'écran, saisie gardée après un refus,
 * bouton désactivé pendant l'envoi, ancien lien vidé au début d'un nouvel envoi.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { dispatchMock } = vi.hoisted(() => ({ dispatchMock: vi.fn() }));
vi.mock("@/server/actions/content-gen/adhoc", () => ({
  dispatchAdHocJob: (a: unknown) => dispatchMock(a),
}));
vi.mock("@/server/actions/content-gen/dashboard", () => ({}));
vi.mock("@/server/actions/content-gen/enqueue", () => ({}));
vi.mock("@/server/actions/content-gen/regenerate", () => ({}));
vi.mock("@/server/actions/content-gen/geo", () => ({}));
vi.mock("@/server/actions/content-gen/templates", () => ({}));
vi.mock("@/server/actions/content-gen/template-versions", () => ({}));
vi.mock("@/server/actions/content-gen/jobs", () => ({}));
vi.mock("@/server/actions/content-gen/jobs-rallonge", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/admin/content-gen/JobLogStream", () => ({ JobLogStream: () => null }));
vi.mock("@/components/admin/content-gen/JobsLiveStream", () => ({ JobsLiveStream: () => null }));

import { AdHocDispatchV2 } from "../orchestrator/adhoc/_v2/AdHocDispatchV2";
import { QuickGenForm } from "../_v2/ContentGenDashboardV2";
import { TesterGabaritForm } from "../templates/[id]/_v2/TemplatesEditV2";
import { JobDetailV2 } from "../jobs/[id]/_v2/JobDetailV2";
import {
  MESSAGE_DEJA_LANCEE,
  cheminSuiviJob,
} from "@/server/content-gen/queue/lancement-manuel-messages";

const REFUS = { ok: false as const, message: "La file de génération est injoignable." };

function attente<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("« déjà lancée » : lien de suivi et page du job", () => {
  it("le lien de suivi porte ?deja=1 seulement si le job existait déjà", () => {
    expect(cheminSuiviJob("a", "j1", false)).toBe("/fr/a/content-gen/jobs/j1");
    expect(cheminSuiviJob("a", "j1", true)).toBe("/fr/a/content-gen/jobs/j1?deja=1");
  });

  it("la page du job dit « Cette génération est déjà lancée. » avec ?deja=1", () => {
    const job = {
      id: "job-123456789012",
      contentType: "blog_from_title",
      status: "queued",
      logs: [],
      createdAt: new Date("2026-12-18T10:00:00Z"),
    } as unknown as Parameters<typeof JobDetailV2>[0]["job"];
    const { rerender } = render(<JobDetailV2 job={job} adminPrefix="a" />);
    expect(screen.queryByText(MESSAGE_DEJA_LANCEE)).toBeNull();
    rerender(<JobDetailV2 job={job} adminPrefix="a" dejaLancee />);
    expect(screen.getByText(MESSAGE_DEJA_LANCEE)).toBeTruthy();
  });
});

describe("saisie gardée et bouton désactivé", () => {
  it("tableau de bord : le titre saisi reste après un refus", async () => {
    const action = vi.fn(async () => REFUS);
    render(
      <QuickGenForm
        action={action}
        contentType="blog_from_title"
        targetSearchIntent="informational"
        label="Générer"
        inputs={[{ name: "title", placeholder: "Titre" }]}
      />,
    );
    const champ = screen.getByPlaceholderText("Titre") as HTMLInputElement;
    fireEvent.change(champ, { target: { value: "Mon sujet" } });
    fireEvent.click(screen.getByRole("button", { name: /Lancer/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(REFUS.message));
    // Le composant remet la valeur dans un effet : on l'attend au lieu de la lire juste après l'alerte.
    await waitFor(() =>
      expect((screen.getByPlaceholderText("Titre") as HTMLInputElement).value).toBe("Mon sujet"),
    );
  });

  it("tableau de bord : bouton désactivé pendant l'envoi", async () => {
    const a = attente<typeof REFUS>();
    const action = vi.fn(() => a.promise);
    render(
      <QuickGenForm
        action={action}
        contentType="blog_from_title"
        targetSearchIntent="informational"
        label="Générer"
        inputs={[{ name: "title", placeholder: "Titre" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Lancer/ }));
    await waitFor(() =>
      expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true),
    );
    a.resolve(REFUS);
    await waitFor(() =>
      expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false),
    );
  });

  it("« Tester » : la ville saisie reste après un refus, bouton désactivé en vol", async () => {
    const a = attente<typeof REFUS>();
    const action = vi.fn(() => a.promise);
    render(<TesterGabaritForm action={action} />);
    fireEvent.change(screen.getByLabelText(/Ville/), { target: { value: "lyon" } });
    fireEvent.change(screen.getByLabelText(/Intention/), { target: { value: "local" } });
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() =>
      expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true),
    );
    a.resolve(REFUS);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(REFUS.message));
    await waitFor(() =>
      expect((screen.getByLabelText(/Ville/) as HTMLInputElement).value).toBe("lyon"),
    );
    await waitFor(() =>
      expect((screen.getByLabelText(/Intention/) as HTMLSelectElement).value).toBe("local"),
    );
  });
});

describe("génération à la demande : ancien lien", () => {
  it("le lien du job précédent disparaît dès le début du nouvel envoi", async () => {
    dispatchMock.mockResolvedValueOnce({ ok: true, jobId: "ancien", dejaLance: false });
    render(<AdHocDispatchV2 adminPrefix="a" />);
    fireEvent.click(screen.getByRole("button", { name: /Lancer la génération/ }));
    expect(await screen.findByText(/Suivre cette génération/)).toBeTruthy();

    const a = attente<typeof REFUS>();
    dispatchMock.mockReturnValueOnce(a.promise);
    fireEvent.click(screen.getByRole("button", { name: /Lancer la génération/ }));
    await waitFor(() => expect(screen.queryByText(/Suivre cette génération/)).toBeNull());
    a.resolve(REFUS);
    expect(await screen.findByText(REFUS.message)).toBeTruthy();
    expect(screen.queryByText(/Suivre cette génération/)).toBeNull();
  });
});
