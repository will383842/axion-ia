/**
 * IMP-17 — la liste « À traiter » : un lien filtré par file, jamais l'écran entier ; le nombre affiché
 * est celui de la table unique ; une file à zéro reste visible ; la pastille du rail = la somme.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { badgeApporteurs } from "@/components/admin/ui/badges-apporteurs";
import {
  CLES_FILES_A_TRAITER,
  filtreDeFile,
  totalATraiter,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

import { ListeATraiter } from "../ListeATraiter";

function compteurs(valeurs: Partial<Record<(typeof CLES_FILES_A_TRAITER)[number], number>>) {
  const sortie = {} as Record<string, { cle: string; compte: number; filtre: string }>;
  for (const cle of CLES_FILES_A_TRAITER) {
    sortie[cle] = { cle, compte: valeurs[cle] ?? 0, filtre: filtreDeFile(cle) };
  }
  return sortie as unknown as CompteursATraiter;
}

describe("ListeATraiter", () => {
  const c = compteurs({ "a-qualifier": 2, "a-verser": 1, "photos-a-valider": 4 });
  const html = renderToStaticMarkup(<ListeATraiter base="/fr/p" compteurs={c} active={null} />);

  it("chaque « Ouvrir » mène à la liste filtrée par l'adresse", () => {
    expect(html).toContain('href="/fr/p/apporteurs/commissions?file=a-qualifier"');
    expect(html).toContain('href="/fr/p/apporteurs/commissions?file=a-verser"');
    expect(html).toContain('href="/fr/p/collaborateurs/a-valider?file=photos-a-valider"');
    expect(html).toContain('href="/fr/p/collaborateurs/a-valider?file=pages-web-a-valider"');
  });
  it("une file à zéro reste affichée et le dit", () => {
    expect(html).toContain("Rien à traiter.");
  });
  it("zéro JavaScript : aucun script, aucun bouton", () => {
    expect(html).not.toMatch(/<script|<button/);
  });
  it("la file nommée par l'adresse est marquée", () => {
    const m = renderToStaticMarkup(<ListeATraiter base="/fr/p" compteurs={c} active="a-verser" />);
    expect(m).toContain('aria-current="true"');
  });
});

describe("pastille du rail", () => {
  it("égale la somme des files de l'écran", () => {
    const c = compteurs({ "a-qualifier": 2, "a-verser": 1, "photos-a-valider": 4 });
    const total = totalATraiter(c);
    expect(total).toBe(7);
    const b = badgeApporteurs("/fr/p/apporteurs/a-traiter", "/fr/p", {
      presentations: 0,
      pieces: 0,
      virements: 0,
      aTraiter: total,
    });
    expect(b?.count).toBe(7);
  });
  it("aucune pastille à zéro ou console éteinte (clé absente)", () => {
    const base = { presentations: 0, pieces: 0, virements: 0 };
    expect(badgeApporteurs("/fr/p/apporteurs/a-traiter", "/fr/p", base)).toBeNull();
    expect(
      badgeApporteurs("/fr/p/apporteurs/a-traiter", "/fr/p", { ...base, aTraiter: 0 }),
    ).toBeNull();
  });
});
