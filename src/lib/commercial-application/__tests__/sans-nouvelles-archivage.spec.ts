// « Sans nouvelles » : rangé tout seul à 30 jours, rouvert dès un signe de vie.

import { describe, expect, it } from "vitest";

import type { EtapeSuivi } from "../etape-suivi-apporteur";
import {
  aArchiverSansNouvelles,
  dateReference,
  JOURS_ARCHIVAGE_SANS_NOUVELLES,
  signeDeVieDepuis,
} from "../sans-nouvelles-archivage";
import type { SuiviInvitation } from "../relance-invitation";

const MAINTENANT = new Date("2026-12-08T10:00:00Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);

const lien = (le: Date, annule = false): Extract<EtapeSuivi, { type: "lien-envoye" }> => ({
  type: "lien-envoye",
  le,
  annule,
});
const suivi = (p: Partial<SuiviInvitation> = {}): SuiviInvitation => ({
  invitation: null,
  relances: [],
  echange: null,
  ...p,
});

describe("l'archivage des « Sans nouvelles »", () => {
  it("le seuil est de 30 jours", () => {
    expect(JOURS_ARCHIVAGE_SANS_NOUVELLES).toBe(30);
  });

  it("29 jours : non ; 30 jours : oui", () => {
    expect(
      aArchiverSansNouvelles(lien(jours(29)), suivi({ invitation: jours(29) }), MAINTENANT),
    ).toBe(false);
    expect(
      aArchiverSansNouvelles(lien(jours(30)), suivi({ invitation: jours(30) }), MAINTENANT),
    ).toBe(true);
  });

  it("une relance récente remet le compteur à zéro", () => {
    const s = suivi({ invitation: jours(60), relances: [jours(10)] });
    expect(aArchiverSansNouvelles(lien(jours(60)), s, MAINTENANT)).toBe(false);
  });

  it("une réponse récente de la personne aussi (l'onglet ne la lisait pas)", () => {
    const s = suivi({ invitation: jours(60), reponse: jours(5) });
    expect(dateReference(lien(jours(60)), s).getTime()).toBe(jours(5).getTime());
    expect(aArchiverSansNouvelles(lien(jours(60)), s, MAINTENANT)).toBe(false);
  });

  it("un échange annulé n'est pas rangé", () => {
    expect(
      aArchiverSansNouvelles(lien(jours(90), true), suivi({ invitation: jours(90) }), MAINTENANT),
    ).toBe(false);
  });

  it("une autre étape n'est jamais rangée", () => {
    for (const e of [
      { type: "candidat", motif: null },
      { type: "echange-reserve", le: null },
      { type: "absent" },
      { type: "retenu" },
    ] as EtapeSuivi[]) {
      expect(aArchiverSansNouvelles(e, suivi(), MAINTENANT)).toBe(false);
    }
  });

  describe("signeDeVieDepuis", () => {
    const marque = jours(5);
    const ancien = suivi({ invitation: jours(40) });
    const base = lien(jours(40));

    it("rien de neuf : null", () => {
      expect(signeDeVieDepuis(marque, base, ancien, jours(40))).toBeNull();
    });
    it("une réservation : l'étape n'est plus « lien envoyé »", () => {
      expect(
        signeDeVieDepuis(marque, { type: "echange-reserve", le: null }, ancien, jours(40)),
      ).toBe("etape");
    });
    it("un dossier ouvert : l'étape change", () => {
      expect(signeDeVieDepuis(marque, { type: "retenu" }, ancien, jours(40))).toBe("etape");
    });
    it("un échange annulé", () => {
      expect(signeDeVieDepuis(marque, lien(jours(40), true), ancien, jours(40))).toBe("annule");
    });
    it("une réponse après la marque", () => {
      expect(
        signeDeVieDepuis(
          marque,
          base,
          suivi({ invitation: jours(40), reponse: jours(2) }),
          jours(40),
        ),
      ).toBe("action");
    });
    it("une relance ou un envoi après la marque", () => {
      expect(
        signeDeVieDepuis(
          marque,
          base,
          suivi({ invitation: jours(40), relances: [jours(1)] }),
          jours(40),
        ),
      ).toBe("action");
    });
    it("une réponse AVANT la marque ne compte pas", () => {
      expect(
        signeDeVieDepuis(
          marque,
          base,
          suivi({ invitation: jours(40), reponse: jours(20) }),
          jours(40),
        ),
      ).toBeNull();
    });
    it("une nouvelle candidature de la même personne après la marque", () => {
      expect(signeDeVieDepuis(marque, base, ancien, jours(1))).toBe("candidature");
    });
  });
});
