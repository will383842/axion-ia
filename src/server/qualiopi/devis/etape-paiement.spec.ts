import { describe, it, expect } from "vitest";
import { etapePaiementDevis, livraisonAutorisee } from "./etape-paiement";

const ac = (statut: string) => ({ libelle: "Acompte de 30 % — devis X", statut });
const solde = (statut: string) => ({ libelle: "Solde — devis X", statut });

describe("etapePaiementDevis", () => {
  it.each([
    ["aucune facture, acompte présumé", {}, [], "acompte_a_facturer"],
    ["aucune facture, aucun acompte prévu", { acomptePrevu: false }, [], "sans_acompte"],
    ["acompte émis", {}, [ac("emise")], "acompte_attendu"],
    ["acompte partiellement payé", {}, [ac("partiellement_payee")], "acompte_attendu"],
    ["acompte en retard", {}, [ac("en_retard")], "acompte_attendu"],
    ["acompte payé", {}, [ac("payee")], "reserve"],
    ["acompte annulé ignoré", {}, [ac("annulee")], "acompte_a_facturer"],
    ["acompte annulé + nouveau émis", {}, [ac("annulee"), ac("emise")], "acompte_attendu"],
    ["solde payé ≠ acompte", {}, [solde("payee")], "acompte_a_facturer"],
    ["acompte payé + solde émis", {}, [ac("payee"), solde("emise")], "reserve"],
  ] as const)("%s → %s", (_n, devis, factures, attendu) => {
    expect(etapePaiementDevis(devis, factures)).toBe(attendu);
  });
  it("livraison autorisée seulement si reserve ou sans_acompte", () => {
    expect(livraisonAutorisee("reserve")).toBe(true);
    expect(livraisonAutorisee("sans_acompte")).toBe(true);
    expect(livraisonAutorisee("acompte_attendu")).toBe(false);
    expect(livraisonAutorisee("acompte_a_facturer")).toBe(false);
  });
});
