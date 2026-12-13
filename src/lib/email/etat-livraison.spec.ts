/**
 * Lot L4b — la table des états de livraison d'une réponse écrite à la main (plan § 3.2) :
 * chaque ligne de la table, les bornes (72 h, 7 jours) et le changement d'heure.
 */

import { describe, it, expect } from "vitest";
import {
  dateHeureParis,
  DELAI_SANS_REFUS_MS,
  DELAI_WEBHOOK_MUET_MS,
  etatLivraison,
  masquerMotifLivraison,
  webhookVivant,
  type ReponseALire,
} from "./etat-livraison";
import { PREFIXE_ISSUE_INCONNUE } from "./reponse-manuelle-etat";

const MAINTENANT = new Date("2026-12-13T09:30:00Z");
const WEBHOOK_VIVANT = "2026-12-13T08:00:00Z";
/** Partie il y a 48 h : « 11/12 à 10 h 30 », heure de Paris (hiver, UTC+1). */
const PARTIE_RECENTE = new Date("2026-12-11T09:30:00Z");
const PARTIE_ANCIENNE = new Date("2026-12-09T09:30:00Z");

function lire(
  reponse: Partial<ReponseALire>,
  dernierAppelWebhook: string | Date | null = WEBHOOK_VIVANT,
) {
  return etatLivraison(
    { deliveryStatus: "sent", sentAt: PARTIE_RECENTE, errorMsg: null, ...reponse },
    { dernierAppelWebhook, maintenant: MAINTENANT },
  );
}

describe("etatLivraison — envoi en cours", () => {
  it("`pending`, pas d'erreur : « En attente d'envoi »", () => {
    expect(lire({ deliveryStatus: "pending", sentAt: null })).toMatchObject({
      code: "en-attente",
      libelle: "En attente d'envoi",
      ton: "neutre",
      symbole: "◌",
    });
  });

  it("`pending` + « Essai n/5 échoué » : nouvel essai automatique", () => {
    expect(
      lire({
        deliveryStatus: "pending",
        sentAt: null,
        errorMsg: "Essai 2/5 échoué, nouvel essai automatique : délai dépassé",
      }),
    ).toMatchObject({
      code: "nouvel-essai",
      libelle: "Envoi en cours, nouvel essai automatique",
      symbole: "◌",
    });
  });
});

describe("etatLivraison — réponse partie", () => {
  it("moins de 72 h, aucun événement : « Partie », acceptée le 11/12 à 10 h 30", () => {
    expect(lire({})).toEqual({
      code: "partie",
      libelle: "Partie",
      precision: "acceptée par notre service d'envoi le 11/12 à 10 h 30",
      avertissement: null,
      ton: "neutre",
      symbole: "✓",
    });
  });

  it("plus de 72 h, aucun refus, webhook vivant : « Aucun refus signalé »", () => {
    expect(lire({ sentAt: PARTIE_ANCIENNE })).toMatchObject({
      code: "aucun-refus",
      libelle: "Aucun refus signalé",
      precision: "elle est très probablement arrivée (boîte de réception ou indésirables)",
      avertissement: null,
      ton: "succes",
      symbole: "✓",
    });
  });

  it("borne des 72 h : à 72 h pile, « Aucun refus » ; une milliseconde avant, « Partie »", () => {
    const pile = new Date(MAINTENANT.getTime() - DELAI_SANS_REFUS_MS);
    const avant = new Date(MAINTENANT.getTime() - DELAI_SANS_REFUS_MS + 1);
    expect(lire({ sentAt: pile }).code).toBe("aucun-refus");
    expect(lire({ sentAt: avant }).code).toBe("partie");
  });

  it("la personne a RÉPONDU : « Reçue », la seule preuve", () => {
    expect(
      lire({ reponseDeLaPersonneLe: new Date("2026-12-12T08:00:00Z"), sentAt: PARTIE_ANCIENNE }),
    ).toMatchObject({
      code: "recue",
      libelle: "Reçue",
      precision: "la personne a répondu le 12/12 à 9 h 00",
      ton: "succes",
      symbole: "✓✓",
    });
  });

  it("« Reçue » l'emporte même si le suivi des refus est muet", () => {
    expect(lire({ reponseDeLaPersonneLe: new Date("2026-12-12T08:00:00Z") }, null).code).toBe(
      "recue",
    );
  });

  it("webhook muet depuis plus de 7 jours : « Partie » + avertissement, jamais « Aucun refus »", () => {
    const muet = new Date(MAINTENANT.getTime() - DELAI_WEBHOOK_MUET_MS - 1);
    const etat = lire({ sentAt: PARTIE_ANCIENNE }, muet);
    expect(etat).toMatchObject({
      code: "partie",
      libelle: "Partie",
      avertissement: "Suivi des refus indisponible en ce moment.",
    });
    expect(lire({}, muet).avertissement).not.toBeNull();
  });

  it("borne des 7 jours : à 7 jours pile, le suivi est encore vivant", () => {
    const pile = new Date(MAINTENANT.getTime() - DELAI_WEBHOOK_MUET_MS);
    expect(webhookVivant({ dernierAppelWebhook: pile, maintenant: MAINTENANT })).toBe(true);
    expect(
      webhookVivant({ dernierAppelWebhook: new Date(pile.getTime() - 1), maintenant: MAINTENANT }),
    ).toBe(false);
  });

  it("webhook jamais vu (`null`) ou date illisible : traité comme muet", () => {
    expect(lire({}, null).avertissement).not.toBeNull();
    expect(lire({}, "pas-une-date").avertissement).not.toBeNull();
  });

  it("webhook vivant : aucun avertissement", () => {
    expect(lire({}).avertissement).toBeNull();
    expect(lire({}, new Date(WEBHOOK_VIVANT)).avertissement).toBeNull();
  });

  it("rebond MOU : « Retardée », l'état de base reste `sent`", () => {
    expect(lire({ livraisonEvenement: "rebond-mou" })).toMatchObject({
      code: "retardee",
      libelle: "Retardée",
      precision: "boîte pleine ou serveur indisponible ; notre service réessaie",
      ton: "attention",
      symbole: "⏳",
    });
  });
});

describe("etatLivraison — non remise", () => {
  it("rebond dur, motif « adresse inexistante » : « l'adresse n'existe pas »", () => {
    expect(
      lire({ deliveryStatus: "bounced", livraisonMotif: "550 5.1.1 p****@x.fr: user unknown" }),
    ).toMatchObject({
      code: "non-remise-adresse",
      libelle: "Non remise : l'adresse n'existe pas",
      ton: "danger",
      symbole: "✕",
    });
  });

  it("rebond dur, autre motif (5.7.x) : « refusée par la messagerie de la personne »", () => {
    expect(
      lire({ deliveryStatus: "bounced", livraisonMotif: "550 5.7.1 refused by policy" }),
    ).toMatchObject({
      code: "non-remise-refusee",
      libelle: "Non remise : refusée par la messagerie de la personne",
      ton: "danger",
      symbole: "✕",
    });
  });

  it("ancienne ligne `bounced` sans motif (avant L4a) : « refusée », jamais une affirmation sur l'adresse", () => {
    expect(lire({ deliveryStatus: "bounced" }).code).toBe("non-remise-refusee");
    expect(lire({ deliveryStatus: "bounced", livraisonMotif: null }).code).toBe(
      "non-remise-refusee",
    );
  });

  it("le rebond dur l'emporte sur un rebond mou antérieur", () => {
    expect(lire({ deliveryStatus: "bounced", livraisonEvenement: "rebond-mou" }).code).toBe(
      "non-remise-refusee",
    );
  });

  it("plainte : « Signalée comme indésirable par la personne »", () => {
    expect(lire({ deliveryStatus: "complained" })).toMatchObject({
      code: "indesirable",
      libelle: "Signalée comme indésirable par la personne",
      ton: "danger",
      symbole: "✕",
    });
  });
});

describe("etatLivraison — échecs", () => {
  it("`failed` sans préfixe : « Échec : rien n'est parti »", () => {
    expect(
      lire({ deliveryStatus: "failed", sentAt: null, errorMsg: "Envoi non abouti" }),
    ).toMatchObject({
      code: "echec",
      libelle: "Échec : rien n'est parti",
      ton: "danger",
      symbole: "✕",
    });
    expect(lire({ deliveryStatus: "failed", sentAt: null }).code).toBe("echec");
  });

  it("`failed` + `[issue-inconnue]` : « Envoi incertain », à vérifier avant de renvoyer", () => {
    expect(
      lire({
        deliveryStatus: "failed",
        sentAt: null,
        errorMsg: `${PREFIXE_ISSUE_INCONNUE}Envoi interrompu.`,
      }),
    ).toMatchObject({
      code: "incertain",
      libelle: "Envoi incertain : à vérifier dans ZeptoMail avant de renvoyer",
      ton: "attention",
      symbole: "?",
    });
  });

  it("`delivered` (aucun écrivain aujourd'hui) : n'est dit que si la base le porte", () => {
    expect(lire({ deliveryStatus: "delivered" }).code).toBe("remise");
    // Jamais « remise » pour une réponse simplement partie.
    expect(lire({}).code).not.toBe("remise");
  });

  it("un état inconnu ne plante pas", () => {
    expect(lire({ deliveryStatus: "inconnu" }).code).toBe("en-attente");
  });
});

describe("etatLivraison — la forme et le libellé, jamais la couleur seule", () => {
  it("chaque état porte un symbole ET un libellé non vides", () => {
    const cas: Array<Partial<ReponseALire>> = [
      { deliveryStatus: "pending", sentAt: null },
      { deliveryStatus: "failed", sentAt: null },
      { deliveryStatus: "failed", sentAt: null, errorMsg: `${PREFIXE_ISSUE_INCONNUE}x` },
      {},
      { sentAt: PARTIE_ANCIENNE },
      { livraisonEvenement: "rebond-mou" },
      { reponseDeLaPersonneLe: new Date("2026-12-12T08:00:00Z") },
      { deliveryStatus: "bounced" },
      { deliveryStatus: "bounced", livraisonMotif: "user unknown" },
      { deliveryStatus: "complained" },
      { deliveryStatus: "delivered" },
    ];
    const codes = new Set<string>();
    for (const c of cas) {
      const e = lire(c);
      expect(e.symbole, e.code).not.toBe("");
      expect(e.libelle, e.code).not.toBe("");
      codes.add(e.code);
    }
    expect(codes.size).toBe(cas.length);
  });
});

describe("dateHeureParis — heure de Paris, changement d'heure compris", () => {
  it("hiver (UTC+1) et été (UTC+2)", () => {
    expect(dateHeureParis(new Date("2026-12-11T09:30:00Z"))).toBe("le 11/12 à 10 h 30");
    expect(dateHeureParis(new Date("2026-07-10T08:05:00Z"))).toBe("le 10/07 à 10 h 05");
  });

  it("fin mars : 00:59 UTC = 1 h 59, 01:00 UTC = 3 h 00 (l'heure de 2 h n'existe pas)", () => {
    expect(dateHeureParis(new Date("2026-03-29T00:59:00Z"))).toBe("le 29/03 à 1 h 59");
    expect(dateHeureParis(new Date("2026-03-29T01:00:00Z"))).toBe("le 29/03 à 3 h 00");
  });

  it("fin octobre : 2 h 30 existe deux fois, à une heure d'écart", () => {
    expect(dateHeureParis(new Date("2026-10-25T00:30:00Z"))).toBe("le 25/10 à 2 h 30");
    expect(dateHeureParis(new Date("2026-10-25T01:30:00Z"))).toBe("le 25/10 à 2 h 30");
  });

  it("les fenêtres sont des DURÉES : 72 h sur le changement d'heure restent 72 h", () => {
    // Partie le 24/10 à 12 h UTC ; 72 h plus tard c'est le 27/10 à 11 h UTC (le 25 a duré 25 h).
    const partie = new Date("2026-10-24T12:00:00Z");
    const maintenant = new Date(partie.getTime() + DELAI_SANS_REFUS_MS);
    const etat = etatLivraison(
      { deliveryStatus: "sent", sentAt: partie, errorMsg: null },
      { dernierAppelWebhook: maintenant, maintenant },
    );
    expect(etat.code).toBe("aucun-refus");
  });
});

describe("masquerMotifLivraison — jamais d'adresse en base", () => {
  it("masque l'adresse citée par le serveur distant", () => {
    const m = masquerMotifLivraison("550 5.1.1 <jean.dupont@exemple.fr>: user unknown");
    expect(m).toBe("550 5.1.1 <j****@exemple.fr>: user unknown");
    expect(m).not.toContain("jean.dupont");
  });

  it("masque toutes les adresses du motif", () => {
    const m = masquerMotifLivraison("a@b.fr refused, relay c.d@e.com denied")!;
    expect(m).not.toContain("c.d@");
    expect(m).not.toContain("a@");
  });

  it("vide ou absent : `null`", () => {
    expect(masquerMotifLivraison(null)).toBeNull();
    expect(masquerMotifLivraison(undefined)).toBeNull();
    expect(masquerMotifLivraison("   ")).toBeNull();
  });

  it("borné à 300 caractères", () => {
    expect(masquerMotifLivraison("x".repeat(1000))!.length).toBe(300);
  });

  it("un motif sans adresse reste intact", () => {
    expect(masquerMotifLivraison("550 5.7.1 message refused by policy")).toBe(
      "550 5.7.1 message refused by policy",
    );
  });
});
