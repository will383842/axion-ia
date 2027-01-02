// C16 : après « Changer de compte », la carte dit le NOUVEAU numéro et où le message est parti.
// ⛔ Ce qui part au composant du navigateur ne contient aucune fonction (sinon la page répond 500).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  demande: vi.fn(async () => ({ ibanFin4: "4321" })),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../actions-compte", () => ({
  annulerChangementCompteAction: vi.fn(),
  demanderChangementCompteAction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurChangementIban: { findFirst: h.demande },
    apporteurReseau: { findUnique: async () => ({ email: "chiffre" }) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: () => "karim.exemple@exemple.invalid" }));

import { MonCompteBancaireB } from "../../MonCompteBancaireB";
import { lireNouveauCompte } from "../compte/lireNouveauCompte";
import { TEXTES_BANQUE_V10 } from "../textes-v10/fin";

const rendre = (
  etat: "a-confirmer" | "normal",
  nouveau?: { ligne: string; message: string | null },
) =>
  renderToStaticMarkup(
    <MonCompteBancaireB
      textes={TEXTES_BANQUE_V10}
      id="a1"
      jeton="jeton"
      vue={{ etat, fin4: "0189", demandeId: "d1" }}
      {...(nouveau ? { nouveau } : {})}
    />,
  );

describe("demande de changement de compte en cours", () => {
  it("le nouveau numéro et l'adresse masquée, jamais l'adresse entière", async () => {
    const nouveau = (await lireNouveauCompte("a1", "d1"))!;
    expect(h.demande).toHaveBeenCalledWith({
      where: { id: "d1", apporteurId: "a1" },
      select: { ibanFin4: true },
    });
    const html = rendre("a-confirmer", nouveau);
    expect(html).toContain("Nouveau compte demandé : se termine par 4321.");
    expect(html).toContain("Message envoyé à ");
    expect(html).not.toContain("karim.exemple@exemple.invalid");
  });

  it("sans demande en cours : rien de plus", () => {
    expect(rendre("normal", { ligne: "Nouveau compte", message: null })).not.toContain(
      "data-nouveau-compte",
    );
  });

  it("les mots passés au navigateur sont de simples valeurs", () => {
    for (const v of Object.values(TEXTES_BANQUE_V10)) expect(typeof v).not.toBe("function");
  });
});
