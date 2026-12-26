// Relevé Bing quotidien : pas de feu vert quand la clé est refusée ou que rien n'est lu.
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage", () => ({}));

import {
  ActualitesAnciennesBloc,
  EnvoisBingBloc,
  ReleveBingBlocs,
  SourcesTraficBloc,
  SuiviDemandesBingBloc,
} from "../_v2/IaBing";
import { resumerSuiviBing } from "@/server/seo-pilotage/bing/temoin";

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

describe("EnvoisBingBloc", () => {
  const envoi = (expediteur: string) => ({
    jour: "2026-12-25",
    expediteur,
    acceptees: 90,
    refusees: 30,
  });
  it("dit qui a envoyé, combien, et ce qui a été refusé", () => {
    render(<EnvoisBingBloc donnees={[envoi("content-indexnow/cron"), envoi("nouveau")]} />);
    expect(screen.getAllByText(/actualités archivées/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("nouveau").length).toBeGreaterThan(0);
    expect(screen.getAllByText("30").length).toBeGreaterThan(0);
  });
  it("illisible : « indisponible » ; vide : « Aucun envoi compté », jamais un feu vert", () => {
    const { rerender } = render(<EnvoisBingBloc donnees={null} />);
    expect(screen.getByText(/pas un zéro/)).toBeDefined();
    rerender(<EnvoisBingBloc donnees={[]} />);
    expect(screen.getByText("Aucun envoi compté")).toBeDefined();
    expect(screen.queryByText("En règle")).toBeNull();
  });
});

describe("ActualitesAnciennesBloc", () => {
  it("un nombre, zéro compris ; illisible : « pas un zéro »", () => {
    const { rerender } = render(<ActualitesAnciennesBloc nombre={40} />);
    expect(screen.getByText("40")).toBeDefined();
    rerender(<ActualitesAnciennesBloc nombre={0} />);
    expect(screen.getByText("0")).toBeDefined();
    rerender(<ActualitesAnciennesBloc nombre={null} />);
    expect(screen.getByText(/pas un zéro/)).toBeDefined();
  });
});

describe("SuiviDemandesBingBloc", () => {
  it("rien de constaté : « Pas encore mesuré », jamais « 0 sur 0 »", () => {
    render(<SuiviDemandesBingBloc donnees={resumerSuiviBing(undefined)} />);
    expect(screen.getAllByText("Pas encore mesuré").length).toBeGreaterThan(0);
    expect(screen.queryByText(/0 sur/)).toBeNull();
  });
  it("constats : demandées face au témoin", () => {
    const suivi = (groupe: string, connue: boolean) => ({
      url: "https://axion-ia.com/fr/x",
      groupe,
      jour: "2027-01-05",
      releves: { "7": { connue, affichee: null } },
    });
    render(
      <SuiviDemandesBingBloc
        donnees={resumerSuiviBing({ suivis: [suivi("demandee", true), suivi("temoin", false)] })}
      />,
    );
    expect(screen.getByText("1 sur 1")).toBeDefined();
    expect(screen.getByText("0 sur 1")).toBeDefined();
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

describe("ReleveBingBlocs, erreurs signalées", () => {
  it("un compteur d'erreur au-dessus de zéro : « attention », jamais « En règle »", () => {
    render(<ReleveBingBlocs donnees={releve({ pages_issue_4xx: 2, plans_en_erreur: 1 })} />);
    for (const t of ["Erreurs d'exploration Bing", "Sitemaps chez Bing"]) {
      expect(carte(t).queryByText("En règle")).toBeNull();
      expect(carte(t).getByText("Erreurs signalées par Bing")).toBeDefined();
    }
  });
  it("quota restant à 0 : « attention »", () => {
    render(<ReleveBingBlocs donnees={releve({ quota_soumission_jour: 0 })} />);
    expect(carte("Quota de soumission Bing").getByText("Quota épuisé")).toBeDefined();
  });
  it("des plans connus et zéro erreur : « En règle »", () => {
    render(<ReleveBingBlocs donnees={releve({ plans_total: 3, plans_en_erreur: 0 })} />);
    expect(carte("Sitemaps chez Bing").getByText("En règle")).toBeDefined();
  });
  it("liens entrants anciens : marqués périmés", () => {
    const liens = [{ jour: "2026-12-01", nombre: 4 }];
    const { rerender } = render(<ReleveBingBlocs donnees={{ ...releve({}), liens }} />);
    expect(carte("Liens entrants vus par Bing").queryByText("Périmé")).toBeNull();
    rerender(<ReleveBingBlocs donnees={{ ...releve({}), liens, liensPerimes: true }} />);
    expect(carte("Liens entrants vus par Bing").getByText("Périmé")).toBeDefined();
  });
});
