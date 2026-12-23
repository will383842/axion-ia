/**
 * Garde des textes visibles du chantier apporteur : le nom s'écrit « Axion-IA.com » en entier,
 * et aucun délai de rapport n'est promis dans les pages, supports et e-mails cités.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();

/** Lignes de code (hors commentaires), pour que seuls les textes soient jugés. */
function lignesDeTexte(chemin: string): Array<{ n: number; l: string }> {
  return readFileSync(join(RACINE, chemin), "utf8")
    .split("\n")
    .map((l, i) => ({ n: i + 1, l }))
    .filter(({ l }) => !/^\s*(\/\/|\*|\/\*)/.test(l));
}

function fichiersDe(dossier: string, filtre: (nom: string) => boolean): string[] {
  const sortie: string[] = [];
  const visiter = (rel: string): void => {
    for (const nom of readdirSync(join(RACINE, rel))) {
      const sous = `${rel}/${nom}`;
      if (statSync(join(RACINE, sous)).isDirectory()) {
        if (nom !== "__tests__") visiter(sous);
      } else if (/\.(ts|tsx)$/.test(nom) && !/\.spec\./.test(nom) && filtre(nom)) sortie.push(sous);
    }
  };
  visiter(dossier);
  return sortie;
}

describe("nom « Axion-IA.com » dans les e-mails apporteur et l'espace apporteur", () => {
  const fichiers = [
    ...fichiersDe("src/lib/email/templates", (n) => n.startsWith("apporteur-")),
    ...fichiersDe("src/app/apporteur", () => true),
  ];
  it("couvre des fichiers", () => expect(fichiers.length).toBeGreaterThan(10));
  it("n'écrit jamais « Axion-IA » seul (hors noms de fichiers joints)", () => {
    const fautes: string[] = [];
    for (const f of fichiers)
      for (const { n, l } of lignesDeTexte(f))
        if (
          /Axion-IA(?!\.com)/.test(l) &&
          !/\.pdf|\.docx?\b|[A-Za-z0-9]-Axion-IA|Axion-IA-/.test(l)
        )
          fautes.push(`${f}:${n}`);
    expect(fautes).toEqual([]);
  });
  it("garde les fichiers du dossier apporteur propres", () => {
    for (const f of [
      "src/features/apporteurs-reseau/regles-dossier.ts",
      "src/features/apporteurs-reseau/documents-remis.ts",
      "src/features/apporteurs-reseau/grille-reservee.ts",
      "src/features/apporteurs-reseau/regles-kbis.ts",
    ])
      for (const { n, l } of lignesDeTexte(f))
        expect(`${f}:${n} ${/Axion-IA(?!\.com)/.test(l)}`).toMatch(/false$/);
  });
});

describe("nom « Axion-IA.com » dans le pitch presse et les pages de recrutement d'apporteurs", () => {
  it.each([
    "src/content/press.ts",
    "src/content/recrutement/vsl-apporteur.ts",
    "src/content/recrutement/partenaire-landings.ts",
  ])("%s n'écrit jamais « Axion-IA » seul", (f) => {
    const fautes = lignesDeTexte(f).filter(({ l }) => /Axion-IA(?!\.com)/.test(l));
    expect(fautes.map(({ n }) => n)).toEqual([]);
  });
});

describe("aucun délai de rapport dans les textes visibles du chantier", () => {
  const FICHIERS = [
    "src/components/equipe/ServicesEtDirection.tsx",
    "src/content/equipe/williams.ts",
    "src/features/apporteurs-reseau/fiches-rejoindre-textes.ts",
    "src/features/apporteurs-reseau/supports/affiche-journee-ia.ts",
    "src/features/apporteurs-reseau/supports/fiches/dirigeants.ts",
    "src/features/admin-imprimes/TrameEchangeApporteur.tsx",
    "src/components/recrutement/landings/SectionsPrincipale.tsx",
    "src/components/recrutement/landings/SectionsPub.tsx",
  ];
  it("ni « jours ouvrés » de rapport, ni « sous N jours », ni la constante du délai", () => {
    const fautes: string[] = [];
    for (const f of FICHIERS)
      for (const { n, l } of lignesDeTexte(f)) {
        // Le délai de virement (paiement) n'est pas un délai de rapport.
        if (/virement|motDeuxJours|ECHEANCE_JOURS/i.test(l)) continue;
        if (/jours ouvrés|sous \d+ jours|DELAI_RAPPORT_JOURS_OUVRES/i.test(l))
          fautes.push(`${f}:${n}`);
      }
    expect(fautes).toEqual([]);
  });
});

describe("formules à éviter", () => {
  it("vsl-apporteur et commission-publique ne disent plus « aucun gain » ni « Rien n'est garanti »", () => {
    for (const f of [
      "src/content/recrutement/vsl-apporteur.ts",
      "src/content/recrutement/commission-publique.ts",
    ])
      for (const { l } of lignesDeTexte(f))
        expect(l).not.toMatch(/ne garantissons aucun gain|Rien n'est garanti/);
  });
  it("contact-confirmed ne dit pas « collaborateur indépendant »", () => {
    for (const { l } of lignesDeTexte("src/lib/email/templates/contact-confirmed.tsx"))
      expect(l).not.toMatch(/collaborateur indépendant/);
  });
});
