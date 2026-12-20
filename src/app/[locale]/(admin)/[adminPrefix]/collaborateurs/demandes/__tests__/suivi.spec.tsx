/**
 * @vitest-environment node
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/demandes", () => ({ noterRappelForm: vi.fn() }));

import { SuiviGarde } from "@/components/admin/collaborateurs/SuiviGarde";
import type { LigneEnCours, SuiviEnCours } from "@/server/equipe/demandes/suivi-garde";

const NOW = new Date("2026-12-17T13:00:00.000Z");

function ligne(id: string, categorie: LigneEnCours["categorie"], over: Partial<LigneEnCours> = {}) {
  return {
    id,
    categorie,
    etat: "REPRISE",
    entreprise: `Entreprise ${id}`,
    apporteur: "Marie",
    apporteurId: "a1",
    avancement: 0,
    temps: "passé de 0 h 12",
    promesse: NOW,
    tri: 0,
    ...over,
  } as LigneEnCours;
}

function suivi(lignes: LigneEnCours[]): SuiviEnCours {
  const compteurs = { prise_en_charge: 0, offre: 0, acceptee_jour: 0 };
  for (const l of lignes) compteurs[l.categorie] += 1;
  return { lignes, compteurs };
}

function rendu(lignes: LigneEnCours[], filtre: string | null = null) {
  return renderToStaticMarkup(
    <SuiviGarde
      onglet="en-cours"
      filtre={filtre}
      base="/fr/admin"
      retour="/fr/admin/collaborateurs/demandes/suivi"
      enCours={suivi(lignes)}
      aVenir={null}
      maintenant={NOW}
    />,
  );
}

describe("écran du suivi des offres de priorité", () => {
  const lignes = [
    ligne("1", "prise_en_charge"),
    ligne("3", "offre", { etat: "GARDEE", avancement: 40, temps: "dans 3 h" }),
  ];

  it("alerte visible quand une demande prise en charge attend notre appel", () => {
    const h = rendu(lignes);
    expect(h).toContain('role="alert"');
    expect(h).toContain("1 demande prise en charge par la Société attend notre appel.");
  });

  it("aucune alerte quand rien n'attend notre appel", () => {
    expect(rendu([ligne("3", "offre")])).not.toContain('role="alert"');
  });

  it("onglets et filtres sont des liens, l'onglet courant est signalé", () => {
    const h = rendu(lignes);
    expect(h).toContain('aria-current="page"');
    expect(h).toContain("En cours · 2");
    expect(h).toContain("onglet=a-venir");
    expect(h).toContain("Prises en charge par la Société · 1");
    expect(h).toContain("Offres en cours · 1");
  });

  it("le seul geste est « Nous l'avons appelé », sans motif ni arbitrage", () => {
    const h = rendu(lignes);
    expect(h).toContain("Nous l&#x27;avons appelé");
    expect(h).not.toContain("<textarea");
    for (const mot of [
      "Rendre à l&#x27;apporteur",
      "Rien à signaler",
      "Fausse déclaration",
      "Lever le blocage",
      "dérogation",
      "À vérifier",
      "essayons",
      "À appeler par nous",
    ]) {
      expect(h).not.toContain(mot);
    }
  });

  it("la jauge a un texte équivalent et les cadres défilants sont atteignables au clavier", () => {
    const h = rendu(lignes);
    expect(h).toContain("dans 3 h");
    expect(h).toContain('tabindex="0"');
    expect(h).toContain('scope="col"');
  });

  it("le filtre ne garde que sa catégorie", () => {
    const h = rendu(lignes, "offre");
    expect(h).toContain("Entreprise 3");
    expect(h).not.toContain("Entreprise 1");
  });

  it("offre caduque : texte neutre, sans blocage ni date déclarable", () => {
    const h = rendu([ligne("1", "prise_en_charge", { temps: "depuis 1 h" })]);
    expect(h).toContain("Prise en charge par la Société");
    expect(h).not.toMatch(/bloqu|déclarable|punit|pénalit/i);
  });

  it("ne porte ni nom ni coordonnée de personne", () => {
    const h = rendu(lignes);
    expect(h).not.toMatch(/@|tel:|\d{2} \d{2} \d{2} \d{2}/);
  });
});
