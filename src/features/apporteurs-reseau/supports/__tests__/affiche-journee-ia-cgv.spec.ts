// L'affiche Journée IA ne promet jamais plus que les CGV (art. 47) et l'offre publique : elle est comparée ici,
// phrase par phrase, aux CGV, au barème (`pricing.ts`), à la déduction commune et au texte public du Bras droit IA.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import {
  CONDITIONS_DEDUCTION_COURT,
  DEDUCTION_JOURNEE_IA,
  DELAI_DEDUCTION_JOURS,
  SEUIL_DEVIS_DEDUCTION_EUR,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

import * as AFFICHE from "../affiche-journee-ia";

function chaines(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(chaines);
  if (v && typeof v === "object") return [Object.values(v).flatMap(chaines).join("")];
  return [];
}
const norm = (t: string) => t.replace(/[  ]/g, " ").replace(/\s+/g, " ");
const TEXTE = norm(
  chaines(
    Object.entries(AFFICHE)
      .filter(([k]) => /^[A-Z_]+$/.test(k) && k !== "NB" && k !== "CLE_AFFICHE_JOURNEE_IA")
      .map(([, v]) => v),
  ).join("\n"),
);
const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n).replace(/ /g, " ");

describe("affiche Journée IA : jamais plus que les CGV et l'offre publique", () => {
  it("les deux prix sont ceux du barème (CGV 47.5) et aucune phrase n'annonce le prix métropole pour l'outre-mer", () => {
    expect(TEXTE).toContain(`${fmt(JOURNEE_IA_TIER.priceFlat ?? 0)} € HT en France métropolitaine`);
    expect(TEXTE).toContain("sur devis outre-mer et hors de France");
    expect(TEXTE).toContain("CGV art. 47.5");
    // Minimum et prix outre-mer : CGV seulement, jamais sur l'affiche.
    expect(TEXTE).not.toMatch(/1[\s\u00a0\u202f]?690/);
    expect(TEXTE).not.toMatch(/7 interventions/);
    expect(TEXTE).not.toMatch(/outre-mer compris/i);
    const legal = readFileSync(join(process.cwd(), "src/content/legal.ts"), "utf8");
    expect(legal).toContain("47.5 Déplacement et lieu");
    expect(legal).toContain("PRIX_OUTRE_MER");
  });

  it("le Bras droit IA : jamais gratuit, offert, 12 mois inclus ni durée ; la formule est celle de l'offre publique", () => {
    expect(TEXTE).not.toMatch(/gratuit 1|GRATUIT 1|offert|12 mois|pendant 1 an/i);
    expect(BRAS_DROIT_IA.ligne).toContain("mis à votre disposition dès la fin de votre Journée IA");
    // Le badge reprend la formule de l'offre publique ; le tableau du verso le reprend aussi.
    expect(norm(AFFICHE.BRAS_DROIT.badge)).toBe("Dès la fin de votre Journée IA");
    expect(AFFICHE.TABLEAU_VERSO.badge).toBe(AFFICHE.BRAS_DROIT.badge);
    expect(BRAS_DROIT_IA.ligne.toLowerCase()).toContain(
      norm(AFFICHE.BRAS_DROIT.badge).toLowerCase(),
    );
    expect(AFFICHE.BRAS_DROIT.sous).toContain("mis à votre disposition");
    expect(AFFICHE.BRAS_DROIT.pGras).toBe("plus de productivité, plus de rentabilité");
    expect(BRAS_DROIT_IA.ligne.toLowerCase()).toContain(AFFICHE.BRAS_DROIT.pGras);
  });

  it("la déduction porte les conditions de la CGV 47.7, depuis la source commune, et le non-cumul avec le remboursement", () => {
    const m = norm(AFFICHE.MENTION_RECTO.corps2) + norm(AFFICHE.MENTION_VERSO.corps2);
    expect(m).toContain(norm(CONDITIONS_DEDUCTION_COURT));
    for (const t of [
      "recommandée dans le rapport",
      "hors abonnements",
      "déduit une seule fois",
      "jamais si la journée est remboursée",
      `signé sous ${DELAI_DEDUCTION_JOURS} jours`,
      `${fmt(SEUIL_DEVIS_DEDUCTION_EUR)} € HT`,
      "CGV art. 47.7",
    ])
      expect(norm(CONDITIONS_DEDUCTION_COURT)).toContain(t);
    // Même substance que la phrase publique : mêmes délai, seuil et exclusions.
    const publique = norm(remplacerJetons(DEDUCTION_JOURNEE_IA));
    for (const t of [
      `${DELAI_DEDUCTION_JOURS} jours`,
      `${fmt(SEUIL_DEVIS_DEDUCTION_EUR)} € HT`,
      "hors abonnements",
      "Une seule fois",
      "Pas de déduction si la journée vous a été remboursée",
    ])
      expect(publique).toContain(t);
    // Aucune déduction chiffrée en dehors de ce cadre : jamais « vos 1 490 € HT sont déduits ».
    expect(TEXTE).not.toMatch(/vos [\d  ]+ € HT sont (alors )?déduits/);
  });

  it("le kit conformité IA n'est plus promis ; aucun « N fois le prix » ; aucune promesse chiffrée hors catalogue", () => {
    expect(TEXTE).not.toMatch(/kit conformité|kit de conformité/i);
    expect(TEXTE).not.toMatch(/\d+ fois/i);
  });

  it("les mentions lisent SIREN, raison sociale et greffe dans IDENTITE_LEGALE", () => {
    const m = norm(AFFICHE.MENTION_RECTO.corps3) + norm(AFFICHE.MENTION_VERSO.corps2);
    const siren = IDENTITE_LEGALE.siren.replace(/(\d{3})(?=\d)/g, "$1 ");
    expect(m).toContain(`${IDENTITE_LEGALE.legalName}, RCS ${IDENTITE_LEGALE.ville} ${siren}`);
  });

  it("aucun texte en dur dans le rendu : le titre de la pile et le chiffre phare viennent du module de texte", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/supports/affiche-journee-ia-pdf.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/\{t\("(Au|moins|Rien qu|vous gagnez)/);
    expect(src).not.toMatch(/t\(`10[\s  ]000`\)/);
    expect(AFFICHE.TITRE_PILE.gras).toBe("Rien qu'en prenant la journée, ");
  });

  it("la marge blanche du QR est de 4 modules", async () => {
    const { MARGE_QR_MODULES } = await import("../affiche-journee-ia-pdf");
    expect(MARGE_QR_MODULES).toBe(4);
  });
});

describe("le prix du héros dit sa zone (relecture PR 3810, point B)", () => {
  it("« Vous payez 1 490 € HT » porte « en métropole », lu dans PROMESSE", async () => {
    const { PROMESSE } = await import("../affiche-journee-ia");
    expect(PROMESSE.prixBas).toBe("une fois, en métropole");
  });
});
