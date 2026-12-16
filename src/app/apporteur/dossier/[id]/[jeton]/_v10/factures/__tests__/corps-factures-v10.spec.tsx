import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { dateEncaissementRetenue } from "@/features/apporteurs-reseau/autofacture-donnees";
import { PREFIXE_AUTOFACTURE } from "@/features/apporteurs-reseau/commissions";
import type { PieceVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";
import type { ContexteEspace } from "../../../_vues/contexte";
import { CorpsFacturesV10 } from "../CorpsFacturesV10";
import { phraseTva, TEXTES_FACTURES_V10 as T } from "../textes";

const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: "a1",
  jeton: "J",
  base: "/apporteur/dossier/a1/J",
};
const CONSOLE: ContexteEspace = { mode: "console", id: "a1", base: "/fr/x/apporteurs/a1/espace" };

// Un samedi : l'encaissement retenu est le lundi suivant.
const SAMEDI = new Date("2026-11-28T10:00:00Z");
const PIECES: PieceVue[] = [
  { numero: "AXI-APP-2026-0005", genre: "facture", le: SAMEDI },
  { numero: "AXI-APP-2026-0006-AV", genre: "avoir", le: null },
];
const RELEVES: ReleveDeLEspace[] = [
  {
    numero: "REL-2026-11-0001",
    periode: "2026-11",
    rang: 0,
    envoyeAt: new Date("2026-12-01T08:00:00Z"),
  },
];

const rendu = (
  contexte: ContexteEspace,
  regimeTva: "assujetti" | "franchise_293b" | null,
  pieces: PieceVue[] = PIECES,
  tronque = false,
) =>
  renderToStaticMarkup(
    <CorpsFacturesV10
      contexte={contexte}
      vue={{ pieces, tronque }}
      releves={RELEVES}
      regimeTva={regimeTva}
    />,
  );

describe("factures V10 : numéro, date d'encaissement, TVA", () => {
  it("le numéro AXI-APP- est celui de la source et la pièce est téléchargeable", () => {
    const h = rendu(APPORTEUR, "franchise_293b");
    expect(PREFIXE_AUTOFACTURE).toBe("AXI-APP");
    expect(h).toContain("Facture n° AXI-APP-2026-0005");
    expect(h).toContain("Avoir n° AXI-APP-2026-0006-AV");
    expect(h).toContain('href="/apporteur/dossier/a1/J/factures/AXI-APP-2026-0005"');
    expect(h).toContain(T.numeroSerie);
  });

  it("date d'encaissement : jamais recalculée depuis l'émission (le PDF prend le paiement intégral)", () => {
    // L'émission tombe un samedi : l'ancien rendu affichait « Date d'encaissement : 30 novembre »,
    // alors que le PDF imprime le paiement INTÉGRAL du client (souvent antérieur, parfois une plage).
    const retenue = dateEncaissementRetenue(SAMEDI);
    expect(retenue.getTime()).toBeGreaterThan(SAMEDI.getTime());
    const h = rendu(APPORTEUR, null);
    expect(h).toContain("Émise le 28 novembre 2026");
    expect(h).not.toContain("30 novembre 2026");
    expect(h).not.toMatch(/Date d&#x27;encaissement\s*:/);
    // La règle générale reste dite une fois, sans date.
    expect(h).toContain(T.dateEncaissement.replace(/'/g, "&#x27;"));
  });

  it("franchise : art. 293 B, sans TVA ; assujetti : TVA ; inconnu : rien sur la TVA des pièces", () => {
    expect(phraseTva("franchise_293b")).toBe(
      "Votre régime : franchise en base, art. 293 B du CGI. Vos autofactures ne portent pas de TVA.",
    );
    expect(phraseTva("assujetti")).toContain(
      "assujetti à la TVA. Vos autofactures portent la TVA.",
    );
    const inconnu = phraseTva(null);
    expect(inconnu).toBe("Votre régime : régime de TVA à confirmer.");
    expect(inconnu).not.toMatch(/portent|ne portent/);
    expect(rendu(APPORTEUR, "franchise_293b")).toContain("art. 293 B du CGI");
  });

  it("versement : libellé neutre, commission due à 100 %, aucun jour du mois ni date fixe", () => {
    const h = rendu(APPORTEUR, "assujetti");
    expect(h).toContain("par virement groupé, au plus tard 30 jours après l&#x27;encaissement");
    expect(h).toContain("payé la facture à 100 %");
    expect(h).not.toMatch(/le 5 du mois|chaque mois|un virement par encaissement/i);
    expect(h).not.toMatch(/non assujetti|Montants fictifs/i);
  });

  it("console : aucun lien portant le jeton", () => {
    const h = rendu(CONSOLE, "assujetti");
    expect(h).not.toContain("href=");
    expect(h).not.toContain("/J/");
    expect(h).toContain("Télécharger le PDF");
  });

  it("aucune pièce : phrase vide, jamais un chiffre ; liste tronquée : le dit", () => {
    expect(rendu(APPORTEUR, null, [])).toContain("Aucune facture pour l&#x27;instant.");
    expect(rendu(APPORTEUR, null, PIECES, true)).toContain(
      "Les plus anciennes ne sont pas affichées.",
    );
  });

  it("relevés : réutilise la section existante (un récapitulatif, pas une facture)", () => {
    const h = rendu(APPORTEUR, null);
    expect(h).toContain("Télécharger le relevé REL-2026-11-0001");
    expect(h).toContain("n&#x27;est pas une facture");
  });

  it("aucun « use client » dans le dossier et aucun bleu", () => {
    const dossier = join(__dirname, "..");
    for (const f of readdirSync(dossier).filter((n) => /\.(ts|tsx)$/.test(n))) {
      const src = readFileSync(join(dossier, f), "utf8");
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/\b(?:text|bg|border)-(?:blue|sky|indigo|primary)\b/);
    }
  });
});
