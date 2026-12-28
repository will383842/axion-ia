/**
 * L'anti-spam des deux formulaires de candidature, avec le VRAI composant
 * Turnstile (seule l'API de Cloudflare est simulée).
 *
 * Signalement du 2026-12-26 : un candidat bloqué. L'envoi partait sans jeton,
 * le serveur refusait, et le refus DÉTRUISAIT la case à cocher.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const action = vi.fn();
vi.mock("@/features/job-application/actions", () => ({
  submitJobApplicationAction: (...a: unknown[]) => action(...a),
}));
vi.mock("next-intl", () => ({ useLocale: () => "fr" }));

import { FormulaireFormateurFreelance } from "../FormulaireFormateurFreelance";
import { JobApplicationForm } from "../JobApplicationForm";
import { useTurnstileToken } from "../TurnstileWidget";

type Options = {
  callback: (t: string) => void;
  "error-callback": (code?: string) => void;
  "expired-callback": () => void;
};
let rendus: Options[] = [];
const remove = vi.fn();
const api = () =>
  ({
    render: (_c: HTMLElement, o: Options) => {
      rendus.push(o);
      return `w${rendus.length}`;
    },
    remove,
    reset: vi.fn(),
    execute: vi.fn(),
    getResponse: vi.fn(),
  }) as unknown as NonNullable<Window["turnstile"]>;

const balise = () => document.getElementById("axion-turnstile-script");
const avancer = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "cle-de-site");
  rendus = [];
  remove.mockClear();
  action.mockReset();
  action.mockResolvedValue({ ok: true, applicationId: "ref" });
  window.turnstile = api();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  balise()?.remove();
  delete window.turnstile;
  delete window.__axionTurnstileReadyQueue;
});

const FORMULAIRES = [
  [
    "candidature à une offre",
    () => (
      <JobApplicationForm
        offerId="11111111-1111-4111-8111-111111111111"
        requiresDriverLicense={false}
        requiresVehicle={false}
        screeningQuestions={[]}
        compact
      />
    ),
  ],
  [
    "formateur indépendant",
    () => (
      <FormulaireFormateurFreelance offerId="11111111-1111-4111-8111-111111111111" invitationAuto />
    ),
  ],
] as const;

describe.each(FORMULAIRES)("%s", (_nom, monter) => {
  async function remplirEtEnvoyer() {
    const { container } = render(monter());
    await avancer(0);
    const prenom = container.querySelector<HTMLInputElement>('input[name="firstName"]')!;
    fireEvent.change(prenom, { target: { value: "Prénom d'essai" } });
    fireEvent.click(screen.getAllByRole("checkbox", { name: /étud/i })[0]!);
    fireEvent.submit(container.querySelector("form")!);
    return { prenom, form: container.querySelector("form")! };
  }

  it("n'envoie rien avant le jeton, puis envoie la saisie complète avec lui", async () => {
    await remplirEtEnvoyer();
    await avancer(2000);
    expect(action).not.toHaveBeenCalled();
    act(() => rendus[0]!.callback("jeton-frais"));
    await avancer(200);
    expect(action).toHaveBeenCalledTimes(1);
    const fd = action.mock.calls[0]![1] as FormData;
    expect(fd.get("cf-turnstile-response")).toBe("jeton-frais");
    // Les champs sont désactivés pendant l'attente : ils doivent partir quand même.
    expect(fd.get("firstName")).toBe("Prénom d'essai");
  });

  it("🔴 sans jeton après l'attente : la candidature part quand même, et l'écran la dit reçue", async () => {
    action.mockResolvedValue({ ok: true, applicationId: "ref", antispamNonVerifie: true });
    await remplirEtEnvoyer();
    await avancer(7000);
    expect(action).not.toHaveBeenCalled();
    await avancer(2000);
    expect(action).toHaveBeenCalledTimes(1);
    const fd = action.mock.calls[0]![1] as FormData;
    expect(fd.has("cf-turnstile-response")).toBe(false);
    expect(fd.get("firstName")).toBe("Prénom d'essai");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/bien reçu/);
    // Aucun e-mail automatique ne suivra : l'écran n'en promet pas.
    expect(screen.getByRole("status").textContent).not.toMatch(/dans quelques minutes/);
  });

  it("🔴 fichier non gardé par le serveur : l'écran le dit et donne l'adresse", async () => {
    action.mockResolvedValue({
      ok: true,
      applicationId: "ref",
      antispamNonVerifie: true,
      fichiersNonEnregistres: true,
    });
    await remplirEtEnvoyer();
    await avancer(9000);
    expect(screen.getByRole("status").textContent).toMatch(/pu être joint.*contact@axion-ia\.com/);
  });

  it("une coupure pendant l'envoi jette le jeton, qui a pu être consommé", async () => {
    action.mockRejectedValueOnce(new Error("réseau"));
    const { form } = await remplirEtEnvoyer();
    act(() => rendus[0]!.callback("jeton-1"));
    await avancer(200);
    expect(rendus).toHaveLength(2);
    act(() => rendus[1]!.callback("jeton-2"));
    fireEvent.submit(form);
    await avancer(200);
    expect((action.mock.calls[1]![1] as FormData).get("cf-turnstile-response")).toBe("jeton-2");
  });

  it("🔴 un renvoi après une coupure porte le même identifiant d'envoi ; un autre formulaire, un autre", async () => {
    action.mockRejectedValueOnce(new Error("réseau"));
    const { form } = await remplirEtEnvoyer();
    act(() => rendus[0]!.callback("jeton-1"));
    await avancer(200);
    act(() => rendus[1]!.callback("jeton-2"));
    fireEvent.submit(form);
    await avancer(200);
    cleanup();
    rendus = [];
    await remplirEtEnvoyer();
    act(() => rendus[0]!.callback("jeton-3"));
    await avancer(200);
    const ids = action.mock.calls.map((c) => (c[1] as FormData).get("envoiId"));
    expect(ids[0]).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it("🔴 script bloqué : un seul clic suffit, sans consigne à suivre", async () => {
    delete window.turnstile;
    await remplirEtEnvoyer();
    act(() => void balise()!.dispatchEvent(new Event("error")));
    await avancer(200);
    // L'attente en cours a pu réinjecter le script elle-même : on le fait échouer aussi.
    act(() => void balise()?.dispatchEvent(new Event("error")));
    await avancer(9000);
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("useTurnstileToken — ce dont dépendent les autres formulaires", () => {
  let hook: ReturnType<typeof useTurnstileToken>;
  function Temoin() {
    hook = useTurnstileToken("temoin");
    return hook.widget;
  }

  it("après un jeton émis, `reset` remonte le widget et vide le jeton (inchangé)", async () => {
    render(<Temoin />);
    await avancer(0);
    act(() => rendus[0]!.callback("j1"));
    expect(hook.token).toBe("j1");
    act(() => hook.reset());
    await avancer(0);
    expect(hook.token).toBe("");
    expect(remove).toHaveBeenCalledTimes(1);
    expect(rendus).toHaveLength(2);
  });

  it("défi en erreur : `reset` lève le blocage (inchangé) sans détruire la case", async () => {
    render(<Temoin />);
    await avancer(0);
    act(() => rendus[0]!["error-callback"]("300030"));
    expect(hook.blocked).toBe(true);
    act(() => hook.reset());
    expect(hook.blocked).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it("un script chargé mais vidé par un bloqueur peut être réinjecté", async () => {
    delete window.turnstile;
    render(<Temoin />);
    const premiere = balise();
    act(() => void premiere!.dispatchEvent(new Event("load")));
    await avancer(0);
    expect(hook.blocked).toBe(true);
    act(() => hook.reset());
    await avancer(0);
    expect(balise()).not.toBeNull();
    expect(balise()).not.toBe(premiere);
  });

  it("sans clé de site (développement) : aucune attente", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    render(<Temoin />);
    await act(async () => expect(await hook.attendreJeton()).toBe(""));
  });
});

describe("candidature à une offre — le fichier perdu est nommé", () => {
  it.each([
    [["cv"], /Votre CV n'a pas pu être joint/],
    [["photo"], /Votre photo n'a pas pu être jointe/],
    [["cv", "photo"], /Votre CV et votre photo n'ont pas pu être joints/],
  ])("🔴 %s", async (joints, attendu) => {
    action.mockResolvedValue({ ok: true, applicationId: "ref", fichiersNonEnregistres: true });
    const { container } = render(
      <JobApplicationForm
        requiresDriverLicense={false}
        requiresVehicle={false}
        screeningQuestions={[]}
      />,
    );
    await avancer(0);
    for (const nom of joints) {
      const champ = container.querySelector<HTMLInputElement>(`input[type="file"][id*="${nom}"]`)!;
      fireEvent.change(champ, { target: { files: [new File(["x"], `${nom}.bin`)] } });
    }
    fireEvent.click(screen.getAllByRole("checkbox", { name: /étud/i })[0]!);
    fireEvent.submit(container.querySelector("form")!);
    act(() => rendus[0]!.callback("jeton"));
    await avancer(200);
    expect(screen.getByRole("status").textContent).toMatch(attendu);
  });
});
