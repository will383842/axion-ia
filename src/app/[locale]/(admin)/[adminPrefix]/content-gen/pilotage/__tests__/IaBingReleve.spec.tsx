// Relevé Bing quotidien : pas de feu vert quand la clé est refusée ou que rien n'est lu.
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage", () => ({}));

import { ReleveBingBlocs } from "../_v2/IaBing";

const releve = (dernier: Record<string, number>) => ({
  etat: "ok" as const,
  dernierReleve: "2026-12-23",
  perime: false,
  dernier,
  liens: [],
});
const carte = (titre: string) =>
  within(screen.getByRole("heading", { name: titre }).parentElement!);

describe("ReleveBingBlocs", () => {
  it("clé refusée : aucune carte « En règle »", () => {
    render(<ReleveBingBlocs donnees={releve({ cle_refusee: 1 })} />);
    expect(screen.queryByText("En règle")).toBeNull();
    expect(screen.getAllByText("Clé Bing refusée")).toHaveLength(3);
  });
  it("carte sans aucune valeur lue : « Indisponible », les autres « En règle »", () => {
    render(<ReleveBingBlocs donnees={releve({ quota_soumission_jour: 90 })} />);
    expect(carte("Quota de soumission Bing").getByText("En règle")).toBeDefined();
    expect(carte("Sitemaps chez Bing").queryByText("En règle")).toBeNull();
    expect(carte("Sitemaps chez Bing").getByText("Indisponible")).toBeDefined();
  });
});
