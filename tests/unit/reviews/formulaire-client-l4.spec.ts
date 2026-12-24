// L4 — garde statique sur le formulaire client et la page à jeton.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const PAGE = "src/app/[locale]/avis/donner/[id]/[jeton]/page.tsx";

describe("page d'arrivée par lien à jeton (/avis/donner/<id>/<jeton>)", () => {
  it("existe, est dynamique, noindex, rendue par le serveur", () => {
    expect(existsSync(join(process.cwd(), PAGE))).toBe(true);
    const s = lire(PAGE);
    expect(s).not.toMatch(/^\s*["']use client["']/m);
    expect(s).toContain('export const dynamic = "force-dynamic"');
    expect(s).toMatch(/robots:\s*\{[^}]*index:\s*false/);
    expect(s).toContain("FormulaireAvisClient");
    // Le formulaire marche aussi sans JavaScript : une vraie balise avec l'action serveur (React y pose l'envoi de fichier).
    const cadre = lire("src/components/reviews/CadreFormulaireAvis.tsx");
    expect(cadre).toContain("<form");
    expect(cadre).toMatch(/action=\{/);
  });
  it("pas de Turnstile (le jeton authentifie) et e-mail non redemandé", () => {
    const s = lire(PAGE);
    expect(s).not.toMatch(/turnstile/i);
    expect(s).not.toContain('name="email"');
  });
  it("n'apparaît dans aucun sitemap", () => {
    for (const f of ["src/app/sitemap.ts", "src/app/sitemap-avis.xml/route.ts"]) {
      expect(lire(f)).not.toContain("avis/donner");
    }
  });
});

describe("champs communs du formulaire client", () => {
  const champs = lire("src/components/reviews/ChampsAvisClient.tsx").replaceAll("&apos;", "'");
  it("les listes et cases du plan §3.5", () => {
    for (const n of [
      'name="offre"',
      'name="experienceMois"',
      'name="experienceAnnee"',
      'name="comment"',
      'name="entrepriseAffichee"',
      'name="authorRole"',
      'name="companySize"',
      'name="consent"',
    ]) {
      expect(champs).toContain(n);
    }
  });
  it("la photo facultative est un champ commun (ChampPhoto), visible, sans JS", () => {
    expect(champs).toContain("ChampPhoto");
    const photo = lire("src/components/reviews/ChampPhoto.tsx");
    expect(photo).toContain('name="photo"');
    expect(photo).toContain("sr-only"); // le contrôle natif est masqué dans un label stylé
    expect(photo).not.toMatch(/["']use client["']/);
  });
  it("la case « afficher mon entreprise » n'est PAS cochée par défaut", () => {
    const i = champs.indexOf('name="entrepriseAffichee"');
    const balise = champs.slice(Math.max(0, i - 200), i + 300);
    expect(balise).not.toMatch(/defaultChecked|checked=/);
  });
  it("trois questions d'aide dans une seule zone, 60 caractères minimum", () => {
    expect(champs).toContain("Quel problème aviez-vous avant ?");
    expect(champs).toContain("Qu'est-ce qui a changé ?");
    expect(champs).toContain("À qui le conseilleriez-vous ?");
    expect(champs).toContain("REVIEW_COMMENT_MIN");
  });
  it("consentement v2 : texte du plan, sans « client réel » seul", () => {
    expect(champs).toContain("J'ai vécu cette prestation.");
    expect(champs).toContain("Je n'ai reçu aucune contrepartie pour cet avis.");
    expect(champs).toContain("charte des avis");
  });
  it("sert les deux chemins : formulaire spontané ET page à jeton", () => {
    expect(lire("src/components/forms/ReviewSubmissionForm.tsx")).toContain("ChampsAvisClient");
    expect(lire("src/components/reviews/FormulaireAvisClient.tsx")).toContain("ChampsAvisClient");
  });
  it("la case entreprise est affichée seulement si la prestation à jeton n'exige pas l'e-mail", () => {
    expect(champs).toContain("avecEmail");
  });
});

describe("note en étoiles accessible sans JS (M16)", () => {
  const s = lire("src/components/reviews/NoteEtoiles.tsx");
  it("fieldset + radios natifs, aucun hook", () => {
    expect(s).not.toMatch(/["']use client["']/);
    expect(s).not.toMatch(/useState|useEffect/);
    expect(s).toContain("<fieldset");
    expect(s).toContain("<legend");
    expect(s).toContain('type="radio"');
    expect(s).toContain('name="rating"');
    expect(s).toContain("required");
  });
  it("focus visible au clavier", () => {
    expect(s).toMatch(/focus-visible/);
  });
});

describe("bouton « Publier aussi sur Google » (C5)", () => {
  it("lien en rel noreferrer, absent si le lien est vide", () => {
    const s = lire("src/components/reviews/BoutonGoogleAvis.tsx");
    expect(s).toContain("noreferrer");
    expect(s).toContain("Publier aussi sur Google");
    expect(s).toMatch(/if \(!lien\) return null/);
  });
});
