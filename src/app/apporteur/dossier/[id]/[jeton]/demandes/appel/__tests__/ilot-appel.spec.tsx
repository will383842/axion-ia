// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ refresh: vi.fn(), pending: false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("react-dom", async (orig) => ({
  ...(await orig<typeof import("react-dom")>()),
  useFormStatus: () => ({ pending: h.pending }),
}));

import { BoutonEnvoi, Echeance, FocusBandeau } from "../IlotAppel";
import { TEXTES_ILOT } from "../textes-appel";

const T0 = Date.parse("2026-12-19T09:00:00Z");
const MIN = 60_000;
const avance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

function monte(finMs = T0 + 10 * MIN, etapeMs: number | null = null) {
  return render(
    <Echeance finMs={finMs} etapeMs={etapeMs} maintenantServeurMs={T0} texteInitial="dans 10 min">
      <button type="button">Je prends</button>
      <input aria-label="saisie" />
    </Echeance>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  h.refresh.mockClear();
  h.pending = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});

describe("Echeance", () => {
  it("avant l'heure : boutons présents, décompte mis à jour, aucun rafraîchissement", () => {
    monte();
    avance(MIN * 3 + 100);
    expect(screen.getByText("Je prends")).toBeTruthy();
    expect(screen.getByText("dans 7 min")).toBeTruthy();
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("à l'heure : boutons retirés, « Trop tard » annoncé, UN seul refresh 1 s après", () => {
    monte();
    avance(10 * MIN + 100);
    expect(screen.queryByText("Je prends")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(TEXTES_ILOT.tropTard);
    expect(h.refresh).not.toHaveBeenCalled();
    avance(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    avance(10 * MIN);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("retour d'onglet, pageshow persisté et rafraîchissements répétés : toujours un seul refresh", () => {
    monte();
    avance(10 * MIN + 100);
    avance(1000);
    for (let i = 0; i < 3; i++) {
      act(() => void document.dispatchEvent(new Event("visibilitychange")));
      act(() => {
        const e = new Event("pageshow") as PageTransitionEvent;
        Object.defineProperty(e, "persisted", { value: true });
        window.dispatchEvent(e);
      });
    }
    avance(5000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("onglet endormi : l'heure passe sans minuteur, visibilitychange retire les boutons", () => {
    monte();
    vi.setSystemTime(T0 + 30 * MIN);
    expect(screen.getByText("Je prends")).toBeTruthy();
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.queryByText("Je prends")).toBeNull();
    avance(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("retour arrière du navigateur (pageshow persisté) : l'heure est revérifiée", () => {
    monte();
    vi.setSystemTime(T0 + 30 * MIN);
    act(() => {
      const e = new Event("pageshow") as PageTransitionEvent;
      Object.defineProperty(e, "persisted", { value: true });
      window.dispatchEvent(e);
    });
    expect(screen.queryByText("Je prends")).toBeNull();
    avance(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("appareil en avance de 2 h : l'heure du serveur fait foi", () => {
    vi.setSystemTime(T0 + 120 * MIN);
    monte();
    avance(5 * MIN + 100);
    expect(screen.getByText("Je prends")).toBeTruthy();
    expect(screen.getByText("dans 5 min")).toBeTruthy();
    avance(5 * MIN + 100);
    expect(screen.queryByText("Je prends")).toBeNull();
  });

  it("appareil en retard de 2 h : l'échéance n'arrive pas trop tard", () => {
    vi.setSystemTime(T0 - 120 * MIN);
    monte();
    avance(10 * MIN + 100);
    expect(screen.queryByText("Je prends")).toBeNull();
    avance(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("étape : un seul refresh à l'heure de l'étape, boutons gardés", () => {
    monte(T0 + 60 * MIN, T0 + 5 * MIN);
    avance(5 * MIN + 100);
    expect(screen.getByText("Je prends")).toBeTruthy();
    avance(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    avance(20 * MIN);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Je prends")).toBeTruthy();
  });

  it("sans popover : le focus dans une feuille (affichée dans la page) garde la saisie à l'heure", () => {
    const vrai = document.querySelector.bind(document);
    const sonde = vi.spyOn(document, "querySelector").mockImplementation((sel: string) => {
      if (sel.includes(":popover-open")) throw new SyntaxError("sélecteur inconnu");
      return vrai(sel);
    });
    render(
      <Echeance
        finMs={Date.now() + 1000}
        etapeMs={null}
        maintenantServeurMs={Date.now()}
        texteInitial="bientôt"
      >
        <div popover="auto">
          <input aria-label="saisie" />
        </div>
      </Echeance>,
    );
    screen.getByLabelText("saisie").focus();
    act(() => void vi.advanceTimersByTime(1100));
    expect(screen.getByLabelText("saisie")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(TEXTES_ILOT.heurePassee);
    sonde.mockRestore();
  });

  it("feuille ouverte à l'heure : ni retrait, ni refresh, la saisie reste, message posé", () => {
    vi.spyOn(document, "querySelector").mockImplementation((s: string) =>
      s.includes("popover-open") ? document.body : null,
    );
    monte();
    fireEvent.change(screen.getByLabelText("saisie"), { target: { value: "ma note" } });
    avance(10 * MIN + 100);
    avance(10_000);
    expect(screen.getByText("Je prends")).toBeTruthy();
    expect((screen.getByLabelText("saisie") as HTMLInputElement).value).toBe("ma note");
    expect(screen.getByRole("status").textContent).toBe(TEXTES_ILOT.heurePassee);
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("feuille fermée plus tard : l'échéance se rattrape, un seul refresh", () => {
    const spy = vi
      .spyOn(document, "querySelector")
      .mockImplementation((s: string) => (s.includes("popover-open") ? document.body : null));
    monte();
    avance(10 * MIN + 100);
    spy.mockImplementation(() => null);
    act(() => void document.dispatchEvent(new Event("toggle")));
    expect(screen.queryByText("Je prends")).toBeNull();
    avance(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("hauteur réservée à l'arrivée de « Trop tard »", () => {
    const { container } = monte();
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(96);
    avance(10 * MIN + 100);
    expect(container.innerHTML).toContain("min-height: 96px");
  });

  it("aucun aria-live dans le décompte", () => {
    const { container } = monte();
    expect(container.innerHTML).not.toContain("aria-live");
  });
});

describe("BoutonEnvoi", () => {
  const form = (onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())) =>
    render(
      <form onSubmit={onSubmit}>
        <input aria-label="saisie" defaultValue="" />
        <BoutonEnvoi libelle="Enregistrer" enCours="Un instant…" />
      </form>,
    );

  it("au repos : libellé, actif, 56 px", () => {
    form();
    const b = screen.getByRole("button") as HTMLButtonElement;
    expect(b.textContent).toBe("Enregistrer");
    expect(b.disabled).toBe(false);
    expect(b.className).toContain("min-h-[56px]");
  });

  it("pendant l'envoi : désactivé et « Un instant… »", () => {
    h.pending = true;
    form();
    const b = screen.getByRole("button") as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.textContent).toBe("Un instant…");
  });

  it("en ligne : le formulaire part", () => {
    const f = vi.fn((e: React.FormEvent) => e.preventDefault());
    form(f);
    fireEvent.click(screen.getByRole("button"));
    expect(f).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("hors connexion : rien n'est envoyé, message d'alerte, saisie gardée ; puis le retour du réseau", () => {
    const f = vi.fn((e: React.FormEvent) => e.preventDefault());
    form(f);
    fireEvent.change(screen.getByLabelText("saisie"), { target: { value: "texte" } });
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    fireEvent.click(screen.getByRole("button"));
    expect(f).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "Pas de connexion. Rien n'a été envoyé. Réessayez.",
    );
    expect((screen.getByLabelText("saisie") as HTMLInputElement).value).toBe("texte");
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    fireEvent.click(screen.getByRole("button"));
    expect(f).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("FocusBandeau", () => {
  it("pose le focus sur le bandeau de résultat", () => {
    render(
      <>
        <p id="resultat-demande-d1" tabIndex={-1}>
          C&apos;est noté
        </p>
        <FocusBandeau cible="resultat-demande-d1" />
      </>,
    );
    expect(document.activeElement?.id).toBe("resultat-demande-d1");
  });
});
