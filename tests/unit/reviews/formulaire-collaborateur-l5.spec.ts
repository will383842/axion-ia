// L5 — gardes statiques : page à jeton collaborateur, séparation stricte des deux tables.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { telegramGroupFor } from "@/server/notifications/routing";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const PAGE = "src/app/[locale]/avis/collaborateur/[id]/[jeton]/page.tsx";
/** Les champs : composant à part depuis le 24/12/2026 (la saisie revient après un refus du serveur). */
const FORMULAIRE = "src/components/reviews/FormulaireAvisCollaborateur.tsx";

function fichiers(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir)) {
    const abs = join(dir, e);
    if (statSync(abs).isDirectory()) out.push(...fichiers(abs));
    else if (/\.tsx?$/.test(abs) && !abs.includes("__tests__")) out.push(abs);
  }
  return out;
}

describe("page /avis/collaborateur/<id>/<jeton>", () => {
  it("existe, dynamique, noindex, rendue par le serveur, formulaire avec action", () => {
    expect(existsSync(join(process.cwd(), PAGE))).toBe(true);
    const s = lire(PAGE);
    expect(s).not.toMatch(/^\s*["']use client["']/m);
    expect(s).toContain('export const dynamic = "force-dynamic"');
    expect(s).toMatch(/robots:\s*\{[^}]*index:\s*false/);
    expect(s).toMatch(/action=\{/);
    // Marche aussi sans JavaScript : une vraie balise avec l'action serveur (React y pose l'envoi de fichier).
    const cadre = lire("src/components/reviews/CadreFormulaireAvis.tsx");
    expect(cadre).toMatch(/<form\s+action=\{/);
  });
  it("texte public : « collaborateur », jamais « apporteur d'affaires », consentement du plan", () => {
    const s = (lire(PAGE) + lire(FORMULAIRE)).replaceAll("&apos;", "'");
    expect(s).not.toMatch(/apporteur d.affaires/i);
    expect(s).toContain("Je suis collaborateur d'Axion-IA.");
    expect(s).toContain("Cet avis est libre, sans contrepartie");
    expect(s).toContain("aucun effet sur mon contrat ni mes commissions");
    expect(s).toContain("Pourquoi nous avoir rejoints ?");
    expect(s).toContain("Comment se passe la collaboration ?");
    expect(s).toContain("À qui la conseilleriez-vous ?");
  });
  it("aucun champ e-mail, aucune entreprise, pas de captcha", () => {
    const s = lire(PAGE) + lire(FORMULAIRE);
    expect(s).not.toContain('name="email"');
    expect(s).not.toContain('name="companyName"');
    expect(s).not.toMatch(/turnstile/i);
  });
  it("n'apparaît dans aucun sitemap", () => {
    for (const f of ["src/app/sitemap.ts", "src/app/sitemap-avis.xml/route.ts"]) {
      expect(lire(f)).not.toContain("avis/collaborateur");
    }
  });
});

describe("séparation stricte clients / collaborateurs", () => {
  it("aucun appel à prisma.customerReview dans le dossier des avis collaborateurs", () => {
    for (const f of fichiers(join(process.cwd(), "src/features/avis-collaborateurs"))) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/customerReview|CustomerReview/);
    }
  });
  it("la page ne lit jamais customer_reviews", () => {
    expect(lire(PAGE) + lire(FORMULAIRE)).not.toMatch(/customerReview/);
  });
});

describe("alerte à chaque nouvel avis collaborateur (M11)", () => {
  it("la catégorie existe et part au salon des avis", () => {
    expect(telegramGroupFor("COLLABORATOR_REVIEW_SUBMITTED")).toBe("avis");
  });
});
