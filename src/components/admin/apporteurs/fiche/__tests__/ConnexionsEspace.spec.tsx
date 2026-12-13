// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { LigneConnexion } from "@/features/apporteurs-reseau/journal-connexions-lecture";
import { ConnexionsEspace } from "../ConnexionsEspace";
import { DerniereConnexion } from "../DerniereConnexion";

const FICHE = "/fr/console/apporteurs/8a1c2f3e-1111-4222-8333-444455556666";
const DEBUT = new Date("2026-12-04T10:00:00Z");

const ligne = (o: Partial<LigneConnexion>): LigneConnexion => ({
  id: "l" + Math.random(),
  evenement: "ouverture",
  debutAt: new Date("2026-12-02T17:42:00Z"),
  finAt: new Date("2026-12-02T17:54:00Z"),
  nombre: 6,
  appareil: "telephone",
  systeme: "Android",
  navigateur: "Chrome",
  automatique: false,
  pays: "FR",
  ville: "Lyon",
  ...o,
});

const resume = (o: object = {}) => ({
  indisponible: false as const,
  derniere: null,
  visites30j: 0,
  echecs7j: 0,
  debutSuivi: DEBUT,
  ...o,
});
const lecture = (lignes: LigneConnexion[], o: object = {}) => ({
  indisponible: false as const,
  lignes,
  total: lignes.length,
  page: 1,
  totalPages: 1,
  automatiquesMasquees: 0,
  ...o,
});
const rendre = (
  l: ReturnType<typeof lecture> | { indisponible: true },
  r = resume(),
  auto = false,
) =>
  renderToStaticMarkup(
    <ConnexionsEspace lecture={l} resume={r} ficheHref={FICHE} avecAutomatiques={auto} />,
  );

describe("ConnexionsEspace", () => {
  it.each([
    ["ouverture", "S'est connecté".replace("'", "&#x27;"), "Réussi"],
    ["echec_ancien_lien", "A essayé un ancien lien", "Échec"],
    ["echec_lien_invalide", "Lien incorrect", "Échec"],
    ["echec_espace_ferme", "qui est fermé", "Échec"],
    ["deconnexion", "déconnecté", "Info"],
    ["lien_demande", "nouveau lien par e-mail", "Info"],
  ])("%s : bon libellé et bon ton (mot + pastille)", (evenement, libelle, mot) => {
    const html = rendre(lecture([ligne({ evenement })]));
    expect(html).toContain(libelle);
    expect(html).toContain(mot);
  });

  it("montre appareil, lieu, pages et durée", () => {
    const html = rendre(lecture([ligne({})]));
    expect(html).toContain("Téléphone · Android · Chrome");
    expect(html).toContain("Lyon, France");
    expect(html).toContain("6 pages · 12 min");
  });

  it("n'affiche jamais d'empreinte d'IP", () => {
    const html = rendre(lecture([ligne({ ipHash: "abcdef0123456789" } as never)]));
    expect(html).not.toMatch(/abcdef0123456789|ip_?hash/i);
  });

  it("« Renvoyer son lien » seulement s'il y a un échec récent", () => {
    expect(rendre(lecture([ligne({})]), resume({ echecs7j: 0 }))).not.toContain(
      "Renvoyer son lien",
    );
    const html = rendre(lecture([ligne({})]), resume({ echecs7j: 2 }));
    expect(html).toContain("Renvoyer son lien");
    expect(html).toContain(`${FICHE}?onglet=contrat#envoi-lien`);
  });

  it("aucun bleu", () => {
    const html = rendre(lecture([ligne({}), ligne({ evenement: "echec_lien_invalide" })]));
    expect(html).not.toMatch(/info|blue-|sky-|#1a4dd9/); // hex-ok: garde « aucun bleu », la couleur est interdite ici
  });

  it("indisponible : « Lecture impossible », pas « aucune connexion »", () => {
    const html = rendre({ indisponible: true }, { indisponible: true } as never);
    expect(html).toContain("Lecture impossible");
    expect(html).not.toContain("Aucune connexion");
  });

  it("état vide : donne la date de début du suivi", () => {
    const html = rendre(lecture([]));
    expect(html).toContain("Aucune connexion enregistrée depuis le 4 décembre 2026");
  });

  it("ouvertures automatiques : lien pour les afficher, sans JavaScript", () => {
    const html = rendre(lecture([ligne({})], { automatiquesMasquees: 2 }));
    expect(html).toContain("2 ouvertures automatiques");
    expect(html).toContain(`href="${FICHE}?onglet=connexions&amp;auto=1"`);
    expect(html).not.toContain("<script");
  });
});

describe("DerniereConnexion", () => {
  it("jamais connecté : le dit, avec le début du suivi", () => {
    const html = renderToStaticMarkup(<DerniereConnexion resume={resume()} />);
    expect(html).toContain("Pas encore de connexion enregistrée");
    expect(html).toContain("4 décembre 2026");
  });

  it("connecté : date de la dernière connexion et appareil", () => {
    const html = renderToStaticMarkup(
      <DerniereConnexion
        resume={resume({
          derniere: {
            debutAt: new Date("2026-12-02T17:42:00Z"),
            finAt: null,
            appareil: "telephone",
          },
        })}
      />,
    );
    expect(html).toContain("Dernière connexion : mercredi 2 décembre à 18 h 42");
    expect(html).toContain("sur téléphone");
  });

  it("lecture impossible : rien (jamais un faux « jamais »)", () => {
    expect(renderToStaticMarkup(<DerniereConnexion resume={{ indisponible: true }} />)).toBe("");
  });
});
