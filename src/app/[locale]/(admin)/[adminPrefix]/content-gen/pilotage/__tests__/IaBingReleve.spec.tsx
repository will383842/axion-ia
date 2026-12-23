// Relevé Bing quotidien : pas de feu vert quand la clé est refusée ou que rien n'est lu.
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage", () => ({}));

import { ReleveBingBlocs, SourcesTraficBloc } from "../_v2/IaBing";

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

describe("ReleveBingBlocs, sans aucun relevé", () => {
  it("clé refusée dite même quand rien n'a jamais été lu ou que tout est ancien", () => {
    const { rerender } = render(
      <ReleveBingBlocs
        donnees={{ ...releve({ cle_refusee: 1 }), etat: "vide", dernierReleve: null, perime: true }}
      />,
    );
    expect(screen.getAllByText("Clé Bing refusée")).toHaveLength(3);
    rerender(<ReleveBingBlocs donnees={{ ...releve({ cle_refusee: 1 }), perime: true }} />);
    expect(screen.getAllByText("Clé Bing refusée")).toHaveLength(3);
  });
});

describe("SourcesTraficBloc", () => {
  const donnees = {
    semaines: ["2026-12-07"],
    series: [{ source: "bing", visites: [4] }],
    robotsApple: null,
    perime: false,
  };
  it("dernière semaine et robot Apple non lu", () => {
    render(<SourcesTraficBloc donnees={donnees} />);
    expect(screen.getByText("Dernière semaine : Bing 4")).toBeDefined();
    expect(screen.getByText(/Applebot sur 7 jours : non lu/)).toBeDefined();
    expect(screen.queryByText("Périmé")).toBeNull();
  });
  it("relevé ancien : marqué périmé, courbes gardées", () => {
    render(<SourcesTraficBloc donnees={{ ...donnees, perime: true }} />);
    expect(screen.getByText("Périmé")).toBeDefined();
    expect(screen.getByText("Dernière semaine : Bing 4")).toBeDefined();
  });
});
