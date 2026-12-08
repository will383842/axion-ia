// Une SEULE colonne d'actions, plus de colonne « › », plus de lien étiré sur la
// ligne : le menu ⋯ garde les gestes secondaires, le bouton est la prochaine action.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(__dirname, f), "utf8");

describe("une seule colonne d'actions", () => {
  const liste = lire("ListeCandidatsApporteurs.tsx");
  const ligne = lire("LigneCandidat.tsx");

  it("six colonnes : case, Personne, Étape, Date utile, Message, Action", () => {
    const entetes = [...liste.matchAll(/header: "([^"]*)"/g)].map((m) => m[1]);
    expect(entetes).toEqual(["Sélection", "Personne", "Étape", "Date utile", "Message", "Action"]);
  });

  it("pas de colonne « Actions » en double, pas de chevron « › », pas de ligne cliquable", () => {
    expect(liste).not.toContain("rowAction");
    expect(liste).not.toContain("rowHref");
    expect(liste).not.toContain("rowClickable");
    expect(liste).not.toContain("›");
    expect(ligne).not.toContain("›");
  });

  it("le bouton de la prochaine action et le menu ⋯ vivent dans la MÊME cellule", () => {
    const cellule = ligne.slice(ligne.indexOf('key="action"'));
    expect(cellule).toContain("boutonAction");
    expect(cellule).toContain("<MenuLigneCandidat");
  });

  it("le menu ⋯ porte Archiver, Classer sans suite, Mettre à la corbeille ; la corbeille Restaurer et Supprimer définitivement", () => {
    const menu = lire("MenuLigneCandidat.tsx");
    for (const t of [
      "Archiver",
      "Classer sans suite",
      "Mettre à la corbeille",
      "Restaurer",
      "Supprimer définitivement…",
    ]) {
      expect(menu).toContain(t);
    }
    // L'effacement définitif : super_admin seulement, derrière une confirmation à saisir.
    expect(menu).toContain("peutEffacer");
    // Motif + mot EFFACER exigés, comme sur la liste des messages (gardes serveur déjà sur main).
    expect(menu).toContain("MOT_CONFIRMATION");
    expect(menu).toContain('fd.set("motif", motif)');
  });

  it("la hauteur d'une ligne est fixe (CLS 0) et 50 lignes par page", () => {
    expect(ligne).toContain('HAUTEUR_LIGNE = "h-11"');
    expect(liste).toContain("LIGNES_PAR_PAGE = 50");
  });
});
