import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BarreSection } from "../BarreSection";
import { FilApporteurs } from "../FilApporteurs";
import { resoudre, sectionsConsoleV10 } from "../sections";

const sections = sectionsConsoleV10({ challengesActifs: false, annee: 2026, peutFacturer: true });
const barre = (chemin: string): string =>
  renderToStaticMarkup(<BarreSection base="/fr/secret" resolution={resoudre(sections, chemin)} />);
const fil = (chemin: string): string =>
  renderToStaticMarkup(<FilApporteurs base="/fr/secret" resolution={resoudre(sections, chemin)} />);
const texte = (h: string): string =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("BarreSection", () => {
  it("rend les onglets de la section, l'onglet actif porte aria-current", () => {
    const h = barre("/apporteurs/commissions/journal");
    expect(h).toMatch(/<a[^>]*aria-current="page"[^>]*>\s*Journal des autofactures/);
    expect(h).toContain('href="/fr/secret/apporteurs/releves"');
    expect(h).toContain('href="/fr/secret/apporteurs/commissions"');
  });

  it("rend « Autres pages » en <details> et « Aller à… » en <details> pour le téléphone", () => {
    const h = barre("/apporteurs?x=1");
    expect(h).toContain("Autres pages");
    expect(h).toContain("Aller à…");
    expect((h.match(/<details/g) ?? []).length).toBe(2);
    expect(h).toContain('href="/fr/secret/apporteurs/documents"');
    expect(h).not.toContain('href="/fr/secret/apporteurs/registre"');
  });

  it("le Registre est un onglet de la section Entreprises présentées", () => {
    expect(barre("/apporteurs/entreprises")).toContain('href="/fr/secret/apporteurs/registre"');
  });

  it("Argent n'a pas d'« Autres pages »", () => {
    expect(barre("/apporteurs/releves")).not.toContain("Autres pages");
  });

  it("le téléchargement DAS2 est un lien simple vers la route", () => {
    expect(barre("/apporteurs/releves")).toContain(
      'href="/fr/secret/paiements-sortants/das2/export?annee=2026"',
    );
  });

  it("n'écrit aucune couleur en dur ni de bleu", () => {
    const h = barre("/apporteurs/releves");
    expect(h).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(h).not.toMatch(/color-primary|blue|bleu/i);
  });

  it("cibles tactiles de 44 px et texte 15 px", () => {
    const h = barre("/apporteurs/releves");
    expect(h).toContain("min-h-[44px]");
    expect(h).toContain("--text-admin-md");
  });
});

describe("FilApporteurs", () => {
  it("Console › Apporteurs d'affaires › section › page", () => {
    const h = fil("/apporteurs/commissions/journal");
    expect(texte(h)).toMatch(
      /Console\s+›\s+Apporteurs d'affaires\s+›\s+Argent\s+›\s+Journal des autofactures/,
    );
    expect(h).toContain('aria-label="Fil d&#x27;Ariane"');
    expect(h).toContain('href="/fr/secret"');
    expect(h).toMatch(/aria-current="page"[^>]*>Journal des autofactures/);
  });
  it("sans page active, la section est le dernier maillon", () => {
    const h = fil("/apporteurs/abc");
    expect(h).toMatch(/aria-current="page"[^>]*>Apporteurs</);
  });
});

describe("textes interdits (§ 0 bis, règle 7)", () => {
  it("aucun texte visible, aria-label ni title ne porte un interdit", () => {
    const dir = path.join(process.cwd(), "src/components/admin/apporteurs/v10");
    const src = readdirSync(dir)
      .filter((n) => /\.tsx?$/.test(n))
      .map((n) => readFileSync(path.join(dir, n), "utf8"))
      .join("\n");
    const rendu = [barre("/apporteurs"), barre("/contacts/commercial"), fil("/annonces")].join(" ");
    const tout = `${src}\n${rendu}`;
    for (const interdit of [
      /depuis 2023/i,
      /Grenoble/,
      /Aucun gain garanti/i,
      /il vous reste/i,
      /plus que/i,
      /jours restants/i,
      /bravo/i,
      /palier débloqué/i,
    ]) {
      expect(tout).not.toMatch(interdit);
    }
    expect(texte(rendu)).not.toContain("!");
    expect(texte(rendu)).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
