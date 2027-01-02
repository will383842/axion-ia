// La prime du mois comprise : les phrases de la facture, de l'e-mail et de « Pourquoi ce montant ? ».
// Montants et mois INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TiroirPourquoi } from "../TiroirPourquoi";
import { renderEmailTemplate } from "@/lib/email/templates";

import { precisionDePrime } from "@/features/apporteurs-reseau/prime-challenge";

const plat = (s: string) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");

const PRIME = {
  titre: "Démarrage",
  debutLe: "2031-03-01",
  finLe: "2031-06-30",
  seuil: 12,
  montantPalierCents: 170_000,
  complement: true,
  dejaCompteCents: 44_000,
};

describe("la facture et le relevé (une seule phrase)", () => {
  it("dit le total, la prime du mois comprise, puis ce qui est déjà compté", () => {
    expect(
      plat(precisionDePrime({ ...PRIME, compriseCents: 47_000, compriseMois: "mars 2031" })),
    ).toBe(
      "du 01/03/2031 au 30/06/2031, niveau de 12 Journées : 1 700,00 € HT en tout, prime de mars 2031 comprise (470,00 €), moins 440,00 € HT déjà comptés",
    );
  });

  it("première somme, et « d'avril » devant une voyelle", () => {
    expect(
      plat(
        precisionDePrime({
          ...PRIME,
          complement: false,
          dejaCompteCents: null,
          compriseCents: 47_000,
          compriseMois: "avril 2031",
        }),
      ),
    ).toContain("1 700,00 € HT en tout, prime d'avril 2031 comprise (470,00 €)");
  });

  it("sans prime comprise : la phrase d'avant, mot pour mot", () => {
    expect(plat(precisionDePrime(PRIME))).toBe(
      "du 01/03/2031 au 30/06/2031, niveau de 12 Journées : 1 700,00 € HT en tout, moins 440,00 € HT déjà comptés",
    );
  });
});

describe("l'e-mail « prime validée »", () => {
  const charge = {
    contactName: "Alex Essai",
    titre: "Démarrage",
    montant: "790,00 €",
    surFacture: false,
  };
  const rendu = async (payload: Record<string, unknown>) =>
    plat((await renderEmailTemplate("apporteur-prime-validee", "fr", payload)).text);

  it("dit le total des deux challenges", async () => {
    expect(
      await rendu({ ...charge, primeComprise: { mois: "mars 2031", total: "1 700 €" } }),
    ).toContain(
      "Votre total pour ces deux challenges est de 1 700 € hors taxes, prime de mars 2031 comprise.",
    );
  });

  it("champ absent : l'e-mail d'aujourd'hui", async () => {
    const sans = await rendu(charge);
    expect(sans).not.toMatch(/deux challenges|comprise/);
  });
});

describe("« Pourquoi ce montant ? » dans l'espace", () => {
  const ligne = { etat: "facturee", montantCents: 79_000, prime: true } as never;
  const prime = { titre: "Démarrage", montantHtCents: 123_000, niveau: null, journees: null };
  const rendu = (p: Record<string, unknown>) =>
    plat(
      renderToStaticMarkup(
        <TiroirPourquoi c={ligne} entreprise={null} prime={p as never} />,
      ).replace(/<[^>]+>/g, " "),
    );

  it("ajoute la ligne de la prime du mois", () => {
    expect(
      rendu({ ...prime, primeComprise: { mois: "mars 2031", montantHtCents: 47_000 } }),
    ).toContain("Prime de mars comprise 470 € hors taxes.");
  });

  it("sans elle : aucune mention", () => {
    expect(rendu(prime)).not.toContain("comprise");
  });
});
