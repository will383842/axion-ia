/**
 * Lot S6 — les e-mails « pièces et argent » ne saluent plus jamais par le nom
 * complet ni par la raison sociale : civilité + nom, sinon prénom, sinon
 * « Bonjour, ». Une ancienne charge (sans clé `salutation`) reste acceptée.
 */

import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const CHARGE: Record<string, unknown> = {
  contactName: "Zoé Sentinelle",
  clientNom: "Zoé Sentinelle",
  signataireNom: "Zoé Sentinelle",
  destinataireNom: "Zoé Sentinelle",
  contactNom: "Zoé Sentinelle",
  raisonSociale: "Société Témoin",
  numero: "N-1",
  numeroFacture: "N-1",
  montantDu: "10,00 € TTC",
};

/** `en` : `false` quand le corps n'existe qu'en français. */
const CAS: ReadonlyArray<{ gabarit: string; en: boolean; extra?: Record<string, unknown> }> = [
  { gabarit: "payment-link", en: true },
  { gabarit: "payment-receipt", en: true },
  { gabarit: "payment-failed", en: true },
  { gabarit: "force-majeure-notice", en: true },
  { gabarit: "cancellation-confirmed-by-user", en: true },
  { gabarit: "devis-commande-confirmation", en: true },
  { gabarit: "convention-envoi", en: true },
  { gabarit: "facture-envoi", en: true },
  { gabarit: "qualiopi-relance-impayee", en: false },
  { gabarit: "qualiopi-relance-impayee", en: false, extra: { ton: "ferme" } },
  { gabarit: "qualiopi-relance-impayee", en: false, extra: { ton: "mise_en_demeure" } },
];

const rendre = async (
  gabarit: string,
  locale: "fr" | "en",
  charge: Record<string, unknown>,
): Promise<string> => {
  const r = await renderEmailTemplate(
    gabarit as Parameters<typeof renderEmailTemplate>[0],
    locale,
    charge,
  );
  return r.text.replace(/\s+/g, " ");
};

describe.each(CAS)("S6 — salutation de $gabarit $extra", ({ gabarit, en, extra }) => {
  const charge = { ...CHARGE, ...extra };

  it("ancienne charge (aucune clé salutation) : « Bonjour, », aucun nom", async () => {
    const texte = await rendre(gabarit, "fr", charge);
    expect(texte).toContain("Bonjour,");
    expect(texte).not.toMatch(/(Bonjour|Hello) [^,.]*(Zoé|Sentinelle)/);
  });

  it("civilité et nom de famille, puis prénom seul", async () => {
    const civil = await rendre(gabarit, "fr", {
      ...charge,
      salutation: { civilite: "madame", nomFamille: "Sentinelle" },
    });
    expect(civil).toContain("Bonjour Madame Sentinelle,");
    const prenom = await rendre(gabarit, "fr", { ...charge, salutation: { prenom: "Zoé" } });
    expect(prenom).toContain("Bonjour Zoé,");
  });

  it.runIf(en)("en anglais : « Hello, » puis « Hello Ms … »", async () => {
    expect(await rendre(gabarit, "en", charge)).toContain("Hello,");
    const civil = await rendre(gabarit, "en", {
      ...charge,
      salutation: { civilite: "madame", nomFamille: "Sentinelle" },
    });
    expect(civil).toContain("Hello Ms Sentinelle,");
  });
});
