/**
 * @vitest-environment node
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/suivi-demandes", () => ({ gesteSuiviForm: vi.fn() }));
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
    bloquee: false,
    ...over,
  } as LigneEnCours;
}

function suivi(lignes: LigneEnCours[]): SuiviEnCours {
  const compteurs = { a_appeler: 0, a_verifier: 0, essayons: 0, gardee: 0, reservee_jour: 0 };
  for (const l of lignes) compteurs[l.categorie] += 1;
  return { lignes, compteurs };
}

function rendu(superAdmin: boolean, lignes: LigneEnCours[], filtre: string | null = null) {
  return renderToStaticMarkup(
    <SuiviGarde
      onglet="en-cours"
      filtre={filtre}
      base="/fr/admin"
      retour="/fr/admin/collaborateurs/demandes/suivi"
      superAdmin={superAdmin}
      resultat={null}
      enCours={suivi(lignes)}
      aVenir={null}
      maintenant={NOW}
    />,
  );
}

describe("écran du suivi des gardes [L7]", () => {
  const lignes = [
    ligne("1", "a_appeler"),
    ligne("2", "a_verifier", { etat: "A_VERIFIER", bloquee: true }),
    ligne("3", "gardee", { etat: "GARDEE", avancement: 40, temps: "dans 3 h" }),
  ];

  it("alerte visible quand une demande est à appeler par nous", () => {
    const h = rendu(false, lignes);
    expect(h).toContain('role="alert"');
    expect(h).toContain("1 demande est à appeler par nous maintenant.");
  });

  it("aucune alerte quand rien n'est à appeler", () => {
    expect(rendu(false, [ligne("3", "gardee")])).not.toContain('role="alert"');
  });

  it("onglets et filtres sont des liens, l'onglet courant est signalé", () => {
    const h = rendu(false, lignes);
    expect(h).toContain('aria-current="page"');
    expect(h).toContain("En cours · 3");
    expect(h).toContain("onglet=a-venir");
    expect(h).toContain("À appeler par nous · 1");
  });

  it("un administrateur simple voit « Nous l'avons appelé » mais aucun geste d'arbitrage", () => {
    const h = rendu(false, lignes);
    expect(h).toContain("Nous l&#x27;avons appelé");
    expect(h).not.toContain("Rendre à l&#x27;apporteur");
    expect(h).not.toContain("Rien à signaler");
    expect(h).not.toContain("Fausse déclaration");
    expect(h).not.toContain("Lever le blocage");
  });

  it("le super admin voit les gestes, chacun avec un motif obligatoire de 15 caractères", () => {
    const h = rendu(true, lignes);
    expect(h).toContain("Rendre à l&#x27;apporteur");
    expect(h).toContain("Rien à signaler");
    expect(h).toContain("Fausse déclaration");
    expect(h).toContain("Lever le blocage");
    expect(h).toContain('minLength="15"');
    expect(h).toContain("sans nom ni coordonnée");
    expect(h).toContain("required");
  });

  it("la jauge a un texte équivalent et les cadres défilants sont atteignables au clavier", () => {
    const h = rendu(false, lignes);
    expect(h).toContain("dans 3 h");
    expect(h).toContain('tabindex="0"');
    expect(h).toContain('scope="col"');
  });

  it("le filtre ne garde que sa catégorie", () => {
    const h = rendu(false, lignes, "gardee");
    expect(h).toContain("Entreprise 3");
    expect(h).not.toContain("Entreprise 1");
  });

  it("le formulaire d'arbitrage ne porte ni nom ni coordonnée de personne", () => {
    const h = rendu(true, lignes);
    expect(h).not.toMatch(/@|tel:|\d{2} \d{2} \d{2} \d{2}/);
  });
});
