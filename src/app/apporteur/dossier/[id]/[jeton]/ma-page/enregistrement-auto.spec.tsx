// @vitest-environment jsdom
// Enregistrement automatique (A5) : un envoi pour dix frappes, jamais de fichier ni d'accord, relance après échec,
// coupé pendant un envoi manuel ; `modifier=1` conservé (A2) ; encadré « modifications pas encore envoyées » (A3).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
  annulerRefusAction: vi.fn(),
  refuserMaPageAction: vi.fn(),
  validerApercuAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  useParams: () => ({}),
}));

import { EnregistrementAuto, type ResultatAuto } from "./EnregistrementAuto";
import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";
import { MaPageV2 } from "./MaPageV2";
import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

function monter(enregistrer: (fd: FormData) => Promise<ResultatAuto>) {
  return render(
    <form>
      <input name="q_prenom" aria-label="prenom" defaultValue="" />
      <input type="file" name="photo" aria-label="photo" />
      <input type="checkbox" name="accord" value="oui" aria-label="accord" />
      <button type="submit">manuel</button>
      <EnregistrementAuto
        enregistrer={enregistrer}
        enregistre="Enregistré à {heure}"
        echec="Pas encore enregistré, nouvel essai…"
      />
    </form>,
  );
}
const taper = (v: string) =>
  fireEvent.input(screen.getByLabelText("prenom"), { target: { value: v } });

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("EnregistrementAuto", () => {
  it("dix frappes rapprochées = un seul envoi, 1,5 s après la dernière", async () => {
    const env = vi.fn(async (): Promise<ResultatAuto> => ({ ok: true, heure: "14 h 32" }));
    monter(env);
    for (let i = 1; i <= 10; i += 1) {
      taper("a".repeat(i));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });
    }
    expect(env).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(env).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("Enregistré à 14 h 32");
  });

  it("n'envoie jamais de fichier ni l'accord, seulement le texte", async () => {
    const env = vi.fn(async (_fd: FormData): Promise<ResultatAuto> => ({
      ok: true,
      heure: "9 h 05",
    }));
    monter(env);
    fireEvent.click(screen.getByLabelText("accord"));
    taper("Camille");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    const fd = env.mock.calls[0]![0];
    expect(fd.get("q_prenom")).toBe("Camille");
    expect(fd.has("photo")).toBe(false);
    expect(fd.has("accord")).toBe(false);
    for (const [, v] of fd.entries()) expect(v instanceof File).toBe(false);
  });

  it("échec : message « nouvel essai », puis relance à 5 s qui réussit", async () => {
    const env = vi
      .fn<(fd: FormData) => Promise<ResultatAuto>>()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true, heure: "14 h 40" });
    monter(env);
    taper("Camille");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(screen.getByRole("status").textContent).toContain("nouvel essai");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(env).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status").textContent).toBe("Enregistré à 14 h 40");
  });

  it("une exception de l'action vaut un échec, sans planter", async () => {
    const env = vi.fn(async (): Promise<ResultatAuto> => {
      throw new Error("réseau");
    });
    monter(env);
    taper("Camille");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(screen.getByRole("status").textContent).toContain("nouvel essai");
  });

  it("page passée en arrière-plan : envoi immédiat", async () => {
    const env = vi.fn(async (): Promise<ResultatAuto> => ({ ok: true, heure: "14 h 32" }));
    monter(env);
    taper("Camille");
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(env).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("envoi manuel : plus aucun envoi automatique (pas de course d'écritures)", async () => {
    const env = vi.fn(async (): Promise<ResultatAuto> => ({ ok: true, heure: "14 h 32" }));
    const { container } = monter(env);
    container.querySelector("form")!.addEventListener("submit", (e) => e.preventDefault());
    taper("Camille");
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(env).not.toHaveBeenCalled();
  });

  it("zone aria-live=polite", () => {
    monter(vi.fn());
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
  });
});

describe("modifier=1 (A2)", () => {
  const brouillon = {
    reponses: {},
    afficherVille: false,
    aUnePhoto: false,
    photoAvertissement: null,
    majAt: new Date(),
  };
  it("le formulaire rend un champ caché modifier=1 seulement en mode modifier", () => {
    const avec = renderToStaticMarkup(
      <FormulaireMaPageV2 id={ID} jeton="j" brouillon={brouillon} lienExemple="/x" modeModifier />,
    );
    const sans = renderToStaticMarkup(
      <FormulaireMaPageV2 id={ID} jeton="j" brouillon={brouillon} lienExemple="/x" />,
    );
    expect(avec).toMatch(/<input type="hidden" name="modifier" value="1"/);
    expect(sans).not.toContain('name="modifier"');
  });
});

describe("encadré « modifications pas encore envoyées » (A3)", () => {
  const dossier = { id: ID, prenom: "Marie", nom: "Dupont", statut: "signe" } as never;
  const vue = (etat: string, brouillon: unknown) =>
    ({
      eligible: true,
      slug: null,
      aUnePhoto: true,
      motifPhoto: null,
      prenom: "Marie",
      etat,
      brouillon,
    }) as never;
  const b = {
    reponses: { prenom: "Marie" },
    afficherVille: false,
    aUnePhoto: false,
    photoAvertissement: null,
    majAt: new Date(),
  };
  const html = (etat: string, brouillon: unknown) =>
    renderToStaticMarkup(
      <MaPageV2
        dossier={dossier}
        jeton="j"
        vue={vue(etat, brouillon)}
        recherche={{}}
        lienExemple="/x"
      />,
    );
  for (const etat of ["apercu_pret", "apercu_repli", "en_relecture"]) {
    it(`${etat} avec un brouillon : l'encadré et « Reprendre mes modifications » mènent à ?modifier=1`, () => {
      const h = html(etat, b);
      expect(h).toContain(T.modificationsEnAttente);
      expect(h).toContain(T.reprendreModifications);
      expect(h).toContain(`/ma-page?modifier=1`);
    });
    it(`${etat} sans brouillon : pas d'encadré`, () => {
      expect(html(etat, null)).not.toContain(T.modificationsEnAttente);
    });
  }
});
