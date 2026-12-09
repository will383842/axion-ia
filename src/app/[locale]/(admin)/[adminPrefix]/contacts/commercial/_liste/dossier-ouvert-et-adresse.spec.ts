// Un dossier ouvert : le menu ne propose que d'archiver. L'adresse : une valeur invalide est ignorée.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { dossierOuvert } from "@/lib/commercial-application/dossier-ouvert";
import type { EtapeSuivi } from "@/lib/commercial-application/etape-suivi-apporteur";

import { lireFiltres } from "./lire-adresse";

const lire = (f: string) => readFileSync(join(__dirname, f), "utf8");

describe("dossierOuvert", () => {
  const avecDossier: EtapeSuivi["type"][] = [
    "retenu",
    "retenu-sans-contrat",
    "contrat-envoye",
    "dossier-a-completer",
    "dossier-signe",
    "contrat-contresigne",
    "dossier-refuse",
    "dossier-classe",
    "contrat-termine",
  ];
  it.each(avecDossier)("étape %s : dossier ouvert", (type) => {
    expect(dossierOuvert({ type } as EtapeSuivi, null)).toBe(true);
  });
  it.each(["candidat", "lien-envoye", "non-retenu", "sans-suite"] as const)(
    "étape %s sans dossier lié : supprimable",
    (type) => {
      expect(dossierOuvert({ type } as EtapeSuivi, null)).toBe(false);
    },
  );
  it("tout apporteur réseau lié ouvre le dossier, quelle que soit l'étape", () => {
    expect(dossierOuvert({ type: "non-retenu" }, { id: "d" } as never)).toBe(true);
  });
});

describe("menu d'une ligne à dossier ouvert", () => {
  const menu = lire("MenuLigneCandidat.tsx");
  it("masque corbeille, suppression et « classer sans suite », affiche la ligne en texte", () => {
    expect(menu).toContain("dossierOuvert");
    expect(menu).toContain("Dossier ouvert : archiver seulement");
    expect(menu).toContain("peutEffacer && !dossierOuvert");
  });
  it("la ligne passe le booléen au menu ; la case à cocher n'est plus inerte", () => {
    const ligne = lire("LigneCandidat.tsx");
    expect(ligne).toContain("dossierOuvert={dossierOuvert(d.etape, d.dossier)}");
    expect(ligne).not.toContain("Sélection en lot bientôt disponible");
    expect(ligne).not.toMatch(/type="checkbox"[^>]*\n\s*(\/\/[^\n]*\n\s*)?disabled/);
  });
});

describe("lireFiltres : valeur invalide ignorée", () => {
  it("garde les valeurs valides", () => {
    expect(lireFiltres({ tri: "ancien", dateFrom: "2026-11-01", dateTo: "2026-11-30" })).toEqual({
      tri: "ancien",
      dateFrom: "2026-11-01",
      dateTo: "2026-11-30",
    });
  });
  it("ignore tri et dates invalides, sans lever", () => {
    expect(lireFiltres({ tri: "n'importe", dateFrom: "hier", dateTo: "2026-13-45" })).toEqual({});
  });
});
