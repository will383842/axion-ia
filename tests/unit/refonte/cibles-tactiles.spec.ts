/**
 * Zones tactiles de 44 px au téléphone, et trois boutons remis à la hauteur du socle (`--btn-min-h`).
 * Lecture du TEXTE des fichiers : aucune page ni composant n'est importé. `min-h-11` / `h-11` = 44 px.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(resolve(__dirname, "../../..", p), "utf8");

/** Balise ouvrante `<nom …>` qui contient `repere`, jusqu'à la fin de son `className`. */
function balise(source: string, nom: string, repere: string): string {
  const i = source.indexOf(repere);
  expect(i, repere).toBeGreaterThan(-1);
  const debut = source.lastIndexOf(`<${nom}`, i);
  expect(debut, `<${nom} avant ${repere}`).toBeGreaterThan(-1);
  const classe = source.indexOf("className=", debut);
  expect(classe, `className de ${repere}`).toBeGreaterThan(-1);
  return source.slice(debut, source.indexOf("\n", classe));
}

/** Corps de la règle qui commence exactement par `selecteur`. */
function regle(css: string, selecteur: string): string {
  const i = css.indexOf(selecteur);
  expect(i, selecteur).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf("}", i));
}

describe("zones tactiles de 44 px au téléphone", () => {
  it.each([
    ["src/components/forms/JobApplicationForm.tsx", "button", '"Retirer le CV"'],
    ["src/components/forms/JobApplicationForm.tsx", "button", '"Retirer la photo"'],
    ["src/components/forms/DeposerVideos.tsx", "button", "void retirer(v.id)"],
    ["src/components/forms/UnifiedContactForm.tsx", "button", 'aria-controls="unified-advanced"'],
    ["src/components/qualiopi/BandeauDepotReclamation.tsx", "Link", 'href="/reclamations/deposer"'],
    ["src/components/pages-2027/offres/PliTel.tsx", "summary", "{libelle}</summary>"],
    ["src/components/careers/WidgetBuilder.tsx", "button", "setVariant(v.value)"],
    ["src/components/careers/WidgetBuilder.tsx", "button", "setTheme(th.value)"],
    ["src/components/careers/WidgetBuilder.tsx", "button", "onClick={onCopy}"],
  ])("%s : <%s> %s", (fichier, nom, repere) => {
    expect(balise(lire(fichier), nom, repere)).toMatch(/[\s"`]min-h-11[\s"`]/);
  });

  it("calendrier : jour de 44 × 44 px, et sept jours tiennent dans la boîte de 320 px, marge de 16 px dès 386 px", () => {
    const src = lire("src/components/booking/CalendlySlotPicker.tsx");
    const jour = balise(src, "a", 'data-cta="appel_cal_day"');
    expect(jour).toMatch(/ h-11 w-11 /);
    // 320 - 2 (bordures) - 2 × 4 (`px-1`) = 310 px pour 7 × 44 = 308 px, sans écart horizontal.
    // Seuil : 308 + 2 × 16 (`px-4`) + 2 (bordures) + 2 × 16 (page) + 2 × 6 (cadre autour du calendrier) = 386 px.
    expect(src).toContain('minWidth: "320px"');
    expect(src).toContain('className="border-sand-deep shrink-0 px-1 py-4 min-[386px]:px-4');
    expect(src).toContain('className="grid grid-cols-7 gap-y-1.5"');
  });

  it("glossaire lié et pied des espaces : liens de 44 px de haut, sans bleu", () => {
    const glossaire = lire("src/components/marketing/TermesGlossaireLies.tsx");
    expect(glossaire.match(/<a\s/g)).toHaveLength(2);
    expect(glossaire.match(/inline-flex min-h-11 items-center/g)).toHaveLength(2);
    expect(glossaire).not.toContain("text-primary");
    const chassis = lire("src/components/espace-ressources/v2027/Chassis.tsx");
    expect(chassis.match(/className="inline-flex min-h-11 items-center md:min-h-0"/g)).toHaveLength(
      2,
    );
  });

  it("feuilles de page : lien du simulateur, « Un échange », fil d'Ariane du livre", () => {
    const page = (f: string) => lire(`public/refonte/pages/${f}`);
    expect(regle(page("journee-ia.css"), ".p27 .repli .cont p>a:only-child{")).toContain(
      "min-height:44px",
    );
    // 24 px de texte au moins + 2 × 11 px.
    expect(regle(page("formations-listes.css"), "  .p27 .fl-trio a {")).toContain(
      "padding-block: 11px",
    );
    expect(regle(page("livre-fiche.css"), ".p27 .lvf-hero .p27-fil a {")).toContain(
      "min-width: 44px",
    );
  });

  it("partage d'article : chaque lien fait au moins 44 px de large, contenu centré", () => {
    const src = lire("src/components/pages-2027/socle/PartageArticle.tsx");
    expect(src).toContain('const CIBLE = "min-w-11 justify-center";');
    const liens = src.match(/<a\s/g) ?? [];
    expect(liens).toHaveLength(4);
    expect(src.match(/<a\s+className=\{CIBLE\}/g)).toHaveLength(liens.length);
  });
});

describe("boutons à la hauteur du socle", () => {
  it("le socle fixe la hauteur à 56 px", () => {
    expect(lire("public/refonte/socle-2027.css")).toContain("--btn-min-h: 56px;");
  });

  it.each([
    ["maillage.css", ".p27 .p27-mail-actions .p27-btn {"],
    ["aide.css", ".p27 .ai-btn {"],
    ["mise-en-place.css", ".p27 a.btn-p,.p27 .btn-p{"],
  ])("%s : %s", (feuille, selecteur) => {
    expect(regle(lire(`public/refonte/pages/${feuille}`), selecteur)).toMatch(
      /min-height:\s*var\(--btn-min-h\)/,
    );
  });
});

describe("aucun bleu dans les formulaires (charte § 5)", () => {
  it("pastille cochée et bouton de candidature", () => {
    const formulaire = lire("src/components/forms/UnifiedContactForm.tsx");
    expect(formulaire).toContain('  audit: "terracotta",');
    expect(formulaire).not.toContain("peer-checked:border-primary");
    expect(lire("src/components/forms/commercial-application/ui.tsx")).not.toContain("26,77,217");
    expect(lire("src/components/forms/commercial-application/ui.tsx")).not.toContain("bg-primary");
  });
});
