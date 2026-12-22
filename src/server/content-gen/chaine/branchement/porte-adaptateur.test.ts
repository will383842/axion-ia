import { auteurAffichePourPorte } from "@/lib/blog/auteur-article";
import { describe, expect, it } from "vitest";
import type { VerdictPorte as VerdictReel } from "../../porte-qualite/types";
import { actionApresVerdict, publicationAutorisee } from "../contrat-porte";
import { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } from "./porte-adaptateur";

const verdict = (o: Partial<VerdictReel> = {}): VerdictReel => ({
  versionPorte: "porte-v1",
  verdict: "a_corriger",
  note: 80,
  criteres: [],
  motifs: [],
  criteresAbsents: [],
  seuilsFiges: {} as never,
  ...o,
});

describe("sortiePorteDepuisVerdict (conception § 6, test 15)", () => {
  it("le statut devient l'état, les sous-critères B11a/b/c passent tels quels, la preuve est jointe", () => {
    const s = sortiePorteDepuisVerdict(
      verdict({
        criteres: [
          { id: "B01", classe: "dur", statut: "ok", raison: null, preuves: [] },
          {
            id: "B11a",
            classe: "corrigeable",
            statut: "echec",
            raison: "H1 absent",
            preuves: ["a", "b"],
          },
          { id: "B11c", classe: "corrigeable", statut: "non_evalue", raison: null, preuves: [] },
        ],
      }),
    );
    expect(s.versionPorte).toBe("porte-v1");
    expect(s.verdict).toBe("a_corriger");
    expect(s.criteres).toEqual([
      { id: "B01", etat: "ok", preuve: "", raison: "" },
      // Lot porte : la porte ne localise rien, l'adaptateur transmet la section (B11 = page entière).
      { id: "B11a", etat: "echec", preuve: "a | b", raison: "H1 absent", section: "global" },
      { id: "B11c", etat: "non_evalue", preuve: "", raison: "" },
    ]);
  });

  it("un identifiant inconnu de la chaîne est écarté, jamais rendu « ok »", () => {
    const s = sortiePorteDepuisVerdict(
      verdict({
        criteres: [{ id: "ZZ99", classe: "dur", statut: "ok", raison: null, preuves: [] }],
      }),
    );
    expect(s.criteres).toEqual([]);
  });

  it("un critère absent vaut « non évalué » côté chaîne : jamais publiable, jamais d'autorisation", () => {
    const s = sortiePorteDepuisVerdict(
      verdict({
        verdict: "publiable",
        note: 95,
        criteres: [{ id: "B01", classe: "dur", statut: "ok", raison: null, preuves: [] }],
      }),
    );
    expect(publicationAutorisee({ etat: "ok", sortie: s })).toBe(false);
    expect(actionApresVerdict(s, { reecrituresFaites: 0, coutUsd: 0 }).action).toBe(
      "mettre_en_attente",
    );
  });

  it("la preuve est bornée", () => {
    const s = sortiePorteDepuisVerdict(
      verdict({
        criteres: [
          { id: "B02", classe: "dur", statut: "echec", raison: "x", preuves: ["y".repeat(2000)] },
        ],
      }),
    );
    expect(s.criteres[0]?.preuve.length).toBe(500);
  });
});

describe("contenuPorteDepuisEntree", () => {
  const entree = {
    contenuId: "j",
    titre: "Un titre",
    metaDescription: "Une description.",
    corps: "<p>Réponse directe ici.</p><h2>Partie</h2><p>Corps.</p>",
    dossierPreuves: [],
    brief: { requetePrincipale: "un titre", intention: "information" as const },
    reecrituresFaites: 0,
  };

  it("rend le contenu avec la même surface que le point final (auteur du site, jour de publication)", () => {
    const c = contenuPorteDepuisEntree(entree, "blog_article", new Date("2026-12-05T10:00:00Z"));
    expect(c).not.toBeNull();
    expect(c?.titre).toBe("Un titre");
    expect(c?.directAnswer).toBe("Réponse directe ici.");
    expect(c?.auteur).toEqual(auteurAffichePourPorte());
    expect(c?.datePublished).toBe("2026-12-05");
  });

  it("un corps vide est inexploitable (null) : l'appelant échoue fermé", () => {
    expect(
      contenuPorteDepuisEntree({ ...entree, corps: "  " }, "blog_article", new Date()),
    ).toBeNull();
  });
});
