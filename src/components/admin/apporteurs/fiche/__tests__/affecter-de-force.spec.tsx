// [E10b] Libellés du formulaire, mot pour mot ; aucune confirmation d'« autre occupant » (décision n° 60).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-affectation-forcee", () => ({
  affecterDeForceAction: vi.fn(),
}));

import { AffecterDeForce } from "../AffecterDeForce";

const COLLAB = [{ id: "11111111-1111-4111-8111-111111111111", libelle: "Marie Dupont" }];

describe("formulaire « Attribuer à un collaborateur »", () => {
  const sansDemande = renderToStaticMarkup(
    <AffecterDeForce collaborateurs={COLLAB} siret="73282932000074" />,
  );
  it("porte les libellés exacts de la fiche", () => {
    for (const t of [
      "Attribuer à un collaborateur",
      "Collaborateur",
      "SIRET",
      "Motif (obligatoire)",
      "Ne notez ici ni nom, ni téléphone, ni adresse.",
      "Personne jointe (nom)",
      "Son e-mail",
      "Attribuer l&#x27;entreprise",
      "0 / 15",
      "Assurez-vous que le client a été appelé, ou qu&#x27;il le sera.",
    ])
      expect(sansDemande).toContain(t);
  });
  it("sans demande liée : personne jointe et e-mail sont obligatoires", () => {
    expect(sansDemande).toMatch(
      /name="personneNom"[^>]*required|required=""[^>]*name="personneNom"/,
    );
    expect(sansDemande).toMatch(
      /name="personneEmail"[^>]*required|required=""[^>]*name="personneEmail"/,
    );
  });
  it("SIRET pré-rempli et motif de 15 caractères au moins", () => {
    expect(sansDemande).toContain('value="73282932000074"');
    expect(sansDemande).toMatch(/name="motif"[^>]*minLength="15"|minLength="15"[^>]*name="motif"/);
  });
  it("avec une demande liée : ces deux champs disparaissent, la demande est transmise", () => {
    const h = renderToStaticMarkup(
      <AffecterDeForce collaborateurs={COLLAB} demandeId="22222222-2222-4222-8222-222222222222" />,
    );
    expect(h).not.toContain("Personne jointe (nom)");
    expect(h).toContain('name="demandeId"');
  });
  it("depuis une visio : collaborateur de la page pré-choisi, personne pré-remplie, evenementId transmis, titre « Affecter à {Prénom} »", () => {
    const h = renderToStaticMarkup(
      <AffecterDeForce
        collaborateurs={COLLAB}
        collaborateurId={COLLAB[0]!.id}
        evenementId="evt-42"
        personneNom="Camille Martin"
        personneEmail="camille@exemple.fr"
        titre="Affecter à Marie"
      />,
    );
    expect(h).toContain("Affecter à Marie");
    expect(h).toContain('name="evenementId" value="evt-42"');
    expect(h).toContain('value="Camille Martin"');
    expect(h).toContain('value="camille@exemple.fr"');
    expect(h).toMatch(
      /<option[^>]*value="11111111-1111-4111-8111-111111111111"[^>]*selected|selected=""[^>]*value="11111111/,
    );
  });
  it("un seul bouton plein, un compteur, une zone de résultat à hauteur réservée", () => {
    expect(sansDemande.match(/<button/g)).toHaveLength(1);
    expect(sansDemande).toContain("0 / 15");
    expect(sansDemande).toMatch(/min-h-\[/);
  });
  it("la case de confirmation n'apparaît qu'après le refus « même entreprise »", () => {
    expect(sansDemande).not.toMatch(/type="checkbox"/);
    expect(sansDemande).not.toMatch(/Confirmer et attribuer/i);
  });
  it("aucun prix, « Axion-IA » seul n'apparaît pas", () => {
    expect(sansDemande).not.toMatch(/€|euros?/i);
    expect(sansDemande).not.toMatch(/Axion-IA(?!\.com)/);
  });
  it("le bouton fait au moins 44 px de haut, par un style en ligne (la classe .admin-* pose 36 px dans une couche qui bat l'utilitaire)", () => {
    expect(sansDemande).toMatch(/<button[^>]*class="admin-button-cta"[^>]*style="min-height:44px"/);
    expect(sansDemande).not.toContain("min-h-11");
  });
  it("fiche rafraîchie après une attribution : sans résultat à lire, la section ne montre rien", () => {
    const h = renderToStaticMarkup(
      <AffecterDeForce
        collaborateurs={COLLAB}
        demandeId="22222222-2222-4222-8222-222222222222"
        enTete="Attribuer cette entreprise"
        dejaAttribuee
      />,
    );
    expect(h).toBe("");
  });
  it("avec un titre de section : le titre précède le formulaire", () => {
    const h = renderToStaticMarkup(
      <AffecterDeForce
        collaborateurs={COLLAB}
        demandeId="22222222-2222-4222-8222-222222222222"
        enTete="Attribuer cette entreprise"
      />,
    );
    expect(h).toMatch(/<section[^>]*><h2[^>]*>Attribuer cette entreprise<\/h2><details/);
  });
});
