// Liste apporteurs : appliquer un filtre (recherche, date…) ne doit pas faire perdre l'onglet
// « Étape ». `etape` voyage dans l'état du formulaire (aucun champ visible) et part dans l'URL.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/fr/admin/submissions",
}));

import { SubmissionFilters } from "../SubmissionFilters";
import { lireOnglet, lireVue } from "../../contacts/commercial/_liste/lire-adresse";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("le filtre de la liste garde l'étape", () => {
  it("🔴 l'étape en cours reste dans l'adresse quand on applique un autre filtre", () => {
    render(<SubmissionFilters initial={{ etape: "retenu-sans-contrat" }} />);
    fireEvent.change(screen.getByLabelText(/Recherche/), { target: { value: "martin" } });
    fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));

    expect(push).toHaveBeenCalledTimes(1);
    const url = new URL(String(push.mock.calls[0]?.[0]), "https://x.invalid");
    expect(url.searchParams.get("etape")).toBe("retenu-sans-contrat");
    expect(url.searchParams.get("search")).toBe("martin");
  });

  it("sans étape, aucun paramètre `etape` n'est ajouté", () => {
    render(<SubmissionFilters initial={{}} />);
    fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));
    const url = new URL(String(push.mock.calls[0]?.[0]), "https://x.invalid");
    expect(url.searchParams.has("etape")).toBe(false);
  });
});

// La liste des candidats apporteurs n'utilise plus ce formulaire : sa recherche est un
// formulaire GET qui renvoie `onglet` et `vue` en champs cachés (voir
// `la-liste-des-apporteurs-se-lit-par-etape.spec.tsx`). Ici, la lecture de l'adresse.
describe("la liste des candidats lit son onglet et sa vue dans l'adresse", () => {
  it("onglet inconnu ou absent : « À faire »", () => {
    expect(lireOnglet({})).toBe("a-faire");
    expect(lireOnglet({ onglet: "nimporte" })).toBe("a-faire");
    expect(lireOnglet({ onglet: "signes" })).toBe("signes");
  });

  it("vue : actifs par défaut, archives et corbeille (anciens liens compris)", () => {
    expect(lireVue({})).toBe("actifs");
    expect(lireVue({ vue: "archives" })).toBe("archives");
    expect(lireVue({ includeArchived: "true", status: "archived" })).toBe("archives");
    expect(lireVue({ deleted: "true" })).toBe("corbeille");
    expect(lireVue({ includeArchived: "true" })).toBe("actifs");
  });
});
