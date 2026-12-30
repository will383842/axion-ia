// Deux dates de virement selon le contrat, aucun « reprise » dans l'annonce d'une somme à déduire,
// et le choix sur le carnet à la fin du contrat (art. 7.9.6), seulement si le carnet est allumé.
import { render } from "@react-email/render";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApporteurCommandeSigneeEmail,
  ApporteurCommissionAvoirClientEmail,
  ApporteurContratSigneEmail,
  PHRASE_VIREMENT,
  apporteurCommissionAvoirClientSubject,
} from "../apporteur-demarrage";
import {
  ApporteurResiliationEffectiveEmail,
  CHOIX_CARNET_FIN_DE_CONTRAT,
} from "../apporteur-resiliation-effective";
import { ApporteurResiliationNotifieeEmail } from "../apporteur-resiliation-notifiee";

type Gabarit = (p: { locale: "fr"; payload: Record<string, unknown> }) => React.ReactElement;

async function texte(g: Gabarit, payload: Record<string, unknown> = {}): Promise<string> {
  const brut = await render(createElement(g, { locale: "fr", payload }), { plainText: true });
  return brut.replace(/\s+/g, " ").replace(/[’]/g, "'");
}

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["contrat signé", ApporteurContratSigneEmail as Gabarit],
  ["commande signée", ApporteurCommandeSigneeEmail as Gabarit],
])("date du virement, e-mail %s", (_nom, gabarit) => {
  it("sans indication du contrat : les deux cas, chacun avec sa condition", async () => {
    const t = await texte(gabarit);
    expect(t).toContain(PHRASE_VIREMENT.selonContrat);
    // En toutes lettres : le délai du contrat court du paiement du client, pas de la réception de la facture.
    expect(t).toContain("au plus tard 30 jours après ce paiement");
    expect(t).toContain("au plus tard le 10 du mois qui suit ce paiement");
    expect(t).not.toContain("reçu cette facture");
  });
  it("versement au 10 : jamais 30 jours", async () => {
    const t = await texte(gabarit, { auDix: true });
    expect(t).toContain(PHRASE_VIREMENT.dixDuMois);
    expect(t).not.toContain("30 jours après");
  });
  it("sans avenant : jamais le 10 du mois", async () => {
    const t = await texte(gabarit, { auDix: false });
    expect(t).toContain(PHRASE_VIREMENT.trenteJours);
    expect(t).not.toContain("le 10 du mois");
  });
});

it("somme à déduire : ni « reprise » ni « repris »", async () => {
  const payload = { variante: "reprise", repris: "12,00 €", annulationLe: "3 mars 2027" };
  const t = await texte(ApporteurCommissionAvoirClientEmail as Gabarit, payload);
  expect(`${apporteurCommissionAvoirClientSubject("fr", payload)} ${t}`).not.toMatch(/\brepris/i);
  expect(t).toContain("à déduire");
});

describe.each([
  ["prise d'effet", ApporteurResiliationEffectiveEmail as Gabarit, {}],
  ["notification", ApporteurResiliationNotifieeEmail as Gabarit, { fondement: "11.1-societe" }],
])("carnet à la fin du contrat : %s", (_nom, gabarit, payload) => {
  it("carnet éteint : rien n'en est dit", async () => {
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "");
    expect(await texte(gabarit, payload)).not.toContain("carnet");
  });
  it("carnet allumé : copie, effacement, ou les deux", async () => {
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
    expect(await texte(gabarit, payload)).toContain(CHOIX_CARNET_FIN_DE_CONTRAT);
  });
});
