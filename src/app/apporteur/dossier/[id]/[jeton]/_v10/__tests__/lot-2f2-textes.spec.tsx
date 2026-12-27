// Lot 2-F2 : les phrases corrigées par les deux recettes (aucune donnée réelle, montants inventés).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { CommissionVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { LigneCommission, texteDeLaLigne } from "../commissions/LigneCommission";
import { messageEtat } from "../photo/EtatsPhoto";
import { TEXTES_AIDE_V10 } from "../textes-v10/aide";
import { TEXTES_FACTURES_V10 } from "../textes-v10/commissions";
import { TEXTES_COMPTE_V10 } from "../textes-v10/compte";
import { CompteEtat } from "../../_vues/CompteEtat";

vi.mock("server-only", () => ({}));

const commission = (plus: Partial<CommissionVue>): CommissionVue =>
  ({
    etat: "facturee",
    numeroFacture: "F-INVENTEE",
    factureLe: new Date("2026-12-20T10:00:00Z"),
    echeanceLe: new Date("2027-01-15T10:00:00Z"),
    verseeLe: null,
    numeroAvoir: null,
    montantCents: 1234,
    ...plus,
  }) as CommissionVue;

describe("prime : une seule date, celle du règlement", () => {
  it("la ligne d'une prime ne porte pas l'échéance de la facture", () => {
    expect(texteDeLaLigne(commission({}))).toContain("15 janvier 2027");
    expect(texteDeLaLigne(commission({ prime: true }))).not.toContain("15 janvier 2027");
  });
});

describe("contrat signé dont le fichier n'est pas rangé", () => {
  it("ne dit jamais que le contrat reste à signer", () => {
    expect(TEXTES_COMPTE_V10.contrat.absent).toMatch(/^Votre contrat est signé\./);
    expect(TEXTES_COMPTE_V10.contrat.absent).not.toMatch(/dès qu'il aura été signé/);
  });
});

describe("factures et aide : phrases de la relecture", () => {
  it("la facture attend aussi un dossier complet", () => {
    expect(TEXTES_FACTURES_V10.intro).toContain("et que votre dossier est complet");
  });
  it("« Retrouver mon espace » est un vrai lien", () => {
    const lien = TEXTES_AIDE_V10.questions.flatMap((q) => ("lien" in q ? [q.lien] : []));
    expect(lien).toEqual([{ href: "/apporteur/dossier/retrouver", texte: "Retrouver mon espace" }]);
  });
});

describe("commission annulée", () => {
  it("« Annulée » n'est écrit qu'une fois", () => {
    const html = renderToStaticMarkup(
      <LigneCommission
        c={commission({ cle: "c", etat: "annulee", numeroFacture: null })}
        entreprise={null}
        contexte={{ mode: "apporteur", id: "i", jeton: "j", base: "/b" }}
      />,
    );
    expect(html.match(/Annulée/g)).toHaveLength(1);
  });
});

describe("photo : « reste en place » seulement à qui a une photo", () => {
  const etats = ["verification_en_cours", "a_refaire", "verification_indisponible"] as const;
  it.each(etats)("%s", (etat) => {
    for (const motif of [null, "floue"] as const) {
      const base = { etat, motif, note: null, pagePubliee: false };
      expect(messageEtat(base)).toContain("reste en place");
      expect(messageEtat({ ...base, aPhoto: false })).not.toContain("reste en place");
    }
  });
});

describe("changement de compte en attente : on dit quoi confirmer", () => {
  const vue = { etat: "a-confirmer", fin4: "0000", demandeId: "d" } as const;
  it("nouvel espace", () => {
    const html = renderToStaticMarkup(
      <CompteEtat vue={vue} aConfirmer={TEXTES_COMPTE_V10.compteBancaire.aConfirmer} />,
    );
    expect(html).toContain("Confirmez votre nouveau compte bancaire");
    expect(html).not.toContain("Regardez vos e-mails");
  });
  it("sans la propriété : les textes d'origine", () => {
    expect(renderToStaticMarkup(<CompteEtat vue={vue} />)).toContain("Regardez vos e-mails");
  });
});
