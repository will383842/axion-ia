import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { hrefDe, resoudre, sectionsConsoleV10, type PageBarre } from "../sections";

const RACINE = path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]");
const libelles = (l: ReadonlyArray<PageBarre>): string[] => l.map((p) => p.libelle);
const toutes = (o = { challengesActifs: false, annee: 2026, peutFacturer: true }) =>
  sectionsConsoleV10(o);

describe("sections de la barre (liste fermée, § 1.2 de la maquette)", () => {
  it("Candidats", () => {
    const s = toutes().find((x) => x.cle === "candidats")!;
    expect(libelles(s.pages)).toEqual([
      "Candidats",
      "Provenance des annonces",
      "Liens de campagne",
      "Trame d'échange",
    ]);
    expect(libelles(s.autres)).toEqual(["Tunnel vidéo", "Cartes QR"]);
  });

  it("Apporteurs", () => {
    const s = toutes().find((x) => x.cle === "apporteurs")!;
    expect(libelles(s.pages)).toEqual([
      "Sous contrat",
      "À vérifier",
      "Dossier en cours",
      "Retirés",
      "Refusés ou terminés",
    ]);
    expect(libelles(s.autres)).toEqual([
      "Documents du contrat",
      "Modèles d'e-mails",
      "Réglages",
      "Photos",
    ]);
    const sans = toutes({ challengesActifs: false, annee: 2026, peutFacturer: false }).find(
      (x) => x.cle === "apporteurs",
    )!;
    expect(libelles(sans.autres)).not.toContain("Photos");
  });

  it("Entreprises présentées", () => {
    const s = toutes().find((x) => x.cle === "entreprises")!;
    expect(libelles(s.pages)).toEqual([
      "Présentations",
      "File d'attente",
      "Annulations",
      "Registre",
    ]);
    expect(s.autres).toEqual([]);
  });

  it("Argent", () => {
    const s = toutes().find((x) => x.cle === "argent")!;
    expect(libelles(s.pages)).toEqual([
      "Commissions",
      "Journal des autofactures",
      "Relevés",
      "Comptes bancaires",
      "Mon mois",
      "Paiements sortants (DAS2)",
    ]);
  });

  it("Challenges et primes est absent quand les challenges sont éteints", () => {
    const eteint = toutes({ challengesActifs: false, annee: 2026, peutFacturer: true });
    expect(eteint.map((s) => s.cle)).toEqual(["candidats", "apporteurs", "entreprises", "argent"]);
    expect(JSON.stringify(eteint)).not.toMatch(/challenge|\bprimes?\b/i);
  });

  it("Challenges et primes apparaît seulement quand les challenges sont allumés", () => {
    const allume = toutes({ challengesActifs: true, annee: 2026, peutFacturer: true });
    expect(allume.map((s) => s.cle)).toContain("challenges");
  });
});

describe("aucune adresse inventée ni changée", () => {
  const toutesPages = (): PageBarre[] =>
    toutes({ challengesActifs: true, annee: 2026, peutFacturer: true }).flatMap((s) => [
      ...s.pages,
      ...s.autres,
    ]);

  it("chaque adresse correspond à une page.tsx ou une route.ts existante", () => {
    for (const p of toutesPages()) {
      const dossier = path.join(RACINE, p.chemin);
      const ok =
        (existsSync(dossier) &&
          statSync(dossier).isDirectory() &&
          (existsSync(path.join(dossier, "page.tsx")) ||
            existsSync(path.join(dossier, "route.ts")))) ||
        false;
      expect(ok, `${p.libelle} → ${p.chemin}`).toBe(true);
    }
  });

  it("liste exacte des adresses actuelles", () => {
    const adresses = [...new Set(toutesPages().map((p) => hrefDe("/fr/x", p)))].sort();
    expect(adresses).toEqual(
      [
        "/fr/x/contacts/commercial",
        "/fr/x/annonces",
        "/fr/x/annonces/liens",
        "/fr/x/imprimes/trame-apporteur",
        "/fr/x/tunnels/apporteurs",
        "/fr/x/qr-codes/cartes-apporteurs",
        "/fr/x/apporteurs?onglet=actifs",
        "/fr/x/apporteurs?onglet=a_verifier",
        "/fr/x/apporteurs?onglet=en_cours",
        "/fr/x/apporteurs?onglet=retires",
        "/fr/x/apporteurs?onglet=fermes",
        "/fr/x/apporteurs/documents",
        "/fr/x/apporteurs/modeles-emails",
        "/fr/x/apporteurs/interrupteurs",
        "/fr/x/apporteurs/photos",
        "/fr/x/apporteurs/registre",
        "/fr/x/apporteurs/entreprises",
        "/fr/x/apporteurs/entreprises/file-attente",
        "/fr/x/apporteurs/entreprises/annulations",
        "/fr/x/apporteurs/commissions",
        "/fr/x/apporteurs/commissions/journal",
        "/fr/x/apporteurs/releves",
        "/fr/x/apporteurs/changements-de-compte",
        "/fr/x/apporteurs/mon-mois",
        "/fr/x/paiements-sortants/das2/export?annee=2026",
        "/fr/x/apporteurs/challenges",
      ].sort(),
    );
  });

  it("un chemin n'appartient qu'à une seule section (le Registre est dans Entreprises présentées)", () => {
    const vues = new Map<string, string>();
    for (const sec of toutes())
      for (const p of [...sec.pages, ...sec.autres]) {
        const dejaVue = vues.get(p.chemin + (p.requete ? `?${p.requete}` : ""));
        expect(
          dejaVue,
          `${p.chemin} est dans « ${dejaVue} » et dans « ${sec.libelle} »`,
        ).toBeUndefined();
        vues.set(p.chemin + (p.requete ? `?${p.requete}` : ""), sec.libelle);
      }
    const sec = toutes().find((x) => x.pages.some((p) => p.chemin === "/apporteurs/registre"));
    expect(sec?.cle).toBe("entreprises");
  });

  it("les onglets de la liste existent dans la page des apporteurs", () => {
    const page = readFileSync(path.join(RACINE, "apporteurs/page.tsx"), "utf8");
    for (const cle of ["actifs", "a_verifier", "en_cours", "retires", "fermes"]) {
      expect(page).toContain(`cle: "${cle}"`);
    }
  });
});

describe("résolution de la page active depuis le chemin", () => {
  const s = toutes({ challengesActifs: false, annee: 2026, peutFacturer: true });
  it("le chemin le plus long gagne", () => {
    expect(resoudre(s, "/apporteurs/commissions/journal").page?.libelle).toBe(
      "Journal des autofactures",
    );
    expect(resoudre(s, "/apporteurs/commissions").page?.libelle).toBe("Commissions");
    expect(resoudre(s, "/annonces/liens").page?.libelle).toBe("Liens de campagne");
    expect(resoudre(s, "/apporteurs/reprise-empreintes-iban").page?.libelle).toBe(
      "Comptes bancaires",
    );
  });
  it("la fiche d'un apporteur reste dans la section Apporteurs, sans onglet actif", () => {
    const r = resoudre(s, "/apporteurs/abc123");
    expect(r.section.cle).toBe("apporteurs");
    expect(r.page).toBeUndefined();
  });
  it("une fiche candidat reste dans Candidats", () => {
    const r = resoudre(s, "/contacts/commercial/abc");
    expect(r.section.cle).toBe("candidats");
    expect(r.page?.libelle).toBe("Candidats");
  });
  it("Challenges éteint : la page des challenges ne crée pas de section", () => {
    expect(resoudre(s, "/apporteurs/challenges").section.cle).toBe("apporteurs");
  });
  it("un chemin inconnu retombe sur Apporteurs", () => {
    expect(resoudre(s, "").section.cle).toBe("apporteurs");
  });
});

describe("aucun JavaScript client dans v10/", () => {
  it('aucun "use client"', () => {
    const dir = path.join(process.cwd(), "src/components/admin/apporteurs/v10");
    for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n))) {
      expect(readFileSync(path.join(dir, f), "utf8"), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("Pilotage", () => {
  it("allumé : sa propre section, jamais celle d'« Apporteurs »", () => {
    const s = sectionsConsoleV10({
      challengesActifs: true,
      pilotageActif: true,
      annee: 2026,
      peutFacturer: false,
    });
    expect(resoudre(s, "/apporteurs/pilotage").section.libelle).toBe("Pilotage");
    expect(resoudre(s, "/apporteurs").section.cle).toBe("apporteurs");
  });
});
