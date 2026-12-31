/** Messages automatiques et lettres : visibles dans « Rangés automatiquement ». Avis d'administration : à traiter. */
import { describe, expect, it } from "vitest";

import { estAdministration } from "../administration";
import { classer, type MessageATrier, type Tri } from "../classer";

const msg = (p: Partial<MessageATrier> = {}): MessageATrier => ({
  fromAddress: "no-reply@exemple-fictif.fr",
  sender: "",
  toAddress: "contact@axion-ia.com",
  ccAddress: "",
  subject: "Votre commande fictive",
  summary: "Un récapitulatif fictif.",
  ...p,
});
const garde = (t: Tri) => {
  if (!("garde" in t)) throw new Error(`écarté : ${t.exclu}`);
  return t.garde;
};

describe("messages automatiques et lettres : rangés, pas seulement comptés", () => {
  it("robot : expéditeur et objet, jamais d'extrait", () => {
    const g = garde(classer(msg(), {}));
    expect(g.rangement).toBe("message-automatique");
    expect(g.objet).toBe("Votre commande fictive");
    expect(g.extrait).toBeNull();
  });

  it("en-têtes d'envoi automatique, expéditeur ordinaire", () => {
    const g = garde(
      classer(msg({ fromAddress: "a@exemple-fictif.fr" }), {
        "auto-submitted": ["auto-replied"],
      }),
    );
    expect(g.rangement).toBe("message-automatique");
  });

  it("lettre d'information", () => {
    const g = garde(
      classer(msg({ fromAddress: "lettre@exemple-fictif.fr" }), {
        "list-unsubscribe": ["<https://exemple-fictif.fr/d>"],
      }),
    );
    expect(g.rangement).toBe("lettre-information");
    expect(g.extrait).toBeNull();
  });

  it("code de connexion : ni objet ni extrait", () => {
    const g = garde(classer(msg({ subject: "Votre code de connexion : 482913" }), {}));
    expect(g.rangement).toBe("code-connexion");
    expect([g.objet, g.extrait]).toEqual([null, null]);
  });

  it("en-têtes illisibles : rangé sans texte", () => {
    const g = garde(classer(msg(), null));
    expect(g.rangement).toBe("message-automatique");
    expect([g.objet, g.extrait]).toEqual([null, null]);
  });

  it("un message ordinaire et une demande réservée ne sont jamais rangés", () => {
    expect(garde(classer(msg({ fromAddress: "a@exemple-fictif.fr" }), {})).rangement).toBeNull();
    expect(garde(classer(msg({ toAddress: "dpo@axion-ia.com" }), {})).rangement).toBeNull();
  });

  it("dans le Spam, automatiques et lettres restent seulement comptés", () => {
    expect(classer(msg(), {}, "spam")).toEqual({ exclu: "robot" });
    expect(
      classer(
        msg({ fromAddress: "l@exemple-fictif.fr" }),
        { "list-id": ["<x.exemple.fr>"] },
        "spam",
      ),
    ).toEqual({ exclu: "newsletter" });
    expect(classer(msg({ subject: "Votre code : 482913" }), {}, "spam")).toEqual({
      exclu: "code-connexion",
    });
  });

  it("notre domaine et expéditeur illisible restent comptés", () => {
    expect(classer(msg({ fromAddress: "noreply@axion-ia.com" }), {})).toEqual({
      exclu: "notre-domaine",
    });
    expect(classer(msg({ fromAddress: "" }), {})).toEqual({ exclu: "expediteur-illisible" });
  });
});

describe("avis d'administration, d'OPCO, d'URSSAF ou de banque envoyés par « noreply »", () => {
  it.each([
    "noreply@urssaf.fr",
    "ne-pas-repondre@dgfip.finances.gouv.fr",
    "no-reply@info.akto.fr",
    "noreply@qonto.com",
  ])("%s : à traiter, avec objet et extrait", (fromAddress) => {
    const g = garde(
      classer(msg({ fromAddress, subject: "Un avis pour votre entreprise" }), {
        "auto-submitted": ["auto-generated"],
        "list-unsubscribe": ["<https://exemple-fictif.fr/d>"],
      }),
    );
    expect(g.rangement).toBeNull();
    expect(g.categorie).toBe("autre");
    expect(g.objet).toBe("Un avis pour votre entreprise");
    expect(g.extrait).toBe("Un récapitulatif fictif.");
  });

  it("avec un lien de connexion : à traiter, sans texte", () => {
    const g = garde(
      classer(
        msg({
          fromAddress: "noreply@urssaf.fr",
          summary: "Consultez https://exemple-fictif.fr/connexion",
        }),
        {},
      ),
    );
    expect(g.rangement).toBeNull();
    expect([g.objet, g.extrait]).toEqual([null, null]);
  });

  it("un code de connexion d'une banque n'est pas un avis : rangé", () => {
    const g = garde(
      classer(
        msg({ fromAddress: "noreply@qonto.com", subject: "Votre code de sécurité : 482913" }),
        {},
      ),
    );
    expect(g.rangement).toBe("code-connexion");
  });

  it("dans le Spam : gardé à vérifier", () => {
    expect(
      garde(classer(msg({ fromAddress: "noreply@urssaf.fr" }), {}, "spam")).rangement,
    ).toBeNull();
  });

  it("un domaine qui imite n'est pas reconnu", () => {
    expect(estAdministration("a@urssaf.fr")).toBe(true);
    expect(estAdministration("a@faux-urssaf.fr")).toBe(false);
    expect(estAdministration("a@urssaf.fr.exemple-fictif.fr")).toBe(false);
    expect(estAdministration("illisible")).toBe(false);
  });
});
