// @vitest-environment node

/**
 * Verrou — le préavis n'est plus une constante : il est LU dans `email_outbox`
 * (V1, décision de Will).
 *
 * - aucune ligne, ou une ligne encore à valider / approuvée non envoyée → `null`
 *   (refus de tout client actif) ;
 * - sinon `envoyeLe` = le plus récent `envoyeAt`, `finLe` = ce jour + 30 jours ;
 * - un client actif sans préavis ENVOYÉ à l'une de ses adresses (devenu actif
 *   après la campagne, ou préavis refusé) est traité comme SOUS préavis.
 *
 * `refusPourPreavis` reste la règle unique : ces tests passent par elle.
 */

import { describe, expect, it } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  blocagePreavis,
  clientAEuSonPreavis,
  lirePreavis,
  type LecteurRattachement,
} from "../preavis-clients-actifs";
import { refusPourPreavis } from "../visio-annonce";

const JOUR = 24 * 60 * 60 * 1000;
const T_ENVOI_1 = new Date("2026-12-01T10:00:00.000Z");
const T_ENVOI_2 = new Date("2026-12-03T15:30:00.000Z");

type Ligne = {
  statut: "a_valider" | "approuve" | "envoye" | "refuse";
  envoyeAt: Date | null;
  clientId: string | null;
  recipient: string;
};

function ligne(p: Partial<Ligne>): Ligne {
  return { statut: "envoye", envoyeAt: T_ENVOI_1, clientId: null, recipient: "x@exemple.fr", ...p };
}

function baseOutbox(lignes: Ligne[]) {
  return { emailOutbox: { findMany: async () => lignes } } as unknown as Parameters<
    typeof lirePreavis
  >[0];
}

describe("lirePreavis", () => {
  it("🔑 contre-témoin : aucune ligne → null (refus de tout client actif)", async () => {
    const p = await lirePreavis(baseOutbox([]));
    expect(p).toBeNull();
    expect(refusPourPreavis({ valide: true, actif: true }, new Date(), p).refuse).toBe(true);
  });

  it("🔴 préavis encore à valider = refus", async () => {
    const p = await lirePreavis(
      baseOutbox([ligne({}), ligne({ statut: "a_valider", envoyeAt: null })]),
    );
    expect(p).toBeNull();
  });

  it("🔴 préavis approuvé mais pas encore envoyé = refus", async () => {
    expect(
      await lirePreavis(baseOutbox([ligne({ statut: "approuve", envoyeAt: null })])),
    ).toBeNull();
  });

  it("🔴 fin = plus récent envoi + 30 jours", async () => {
    const p = await lirePreavis(
      baseOutbox([ligne({ envoyeAt: T_ENVOI_1 }), ligne({ envoyeAt: T_ENVOI_2 })]),
    );
    expect(p?.envoyeLe).toBe(T_ENVOI_2.toISOString());
    expect(p?.finLe).toBe(new Date(T_ENVOI_2.getTime() + 30 * JOUR).toISOString());
    // La règle unique en tire le refus avant la fin, et la libération après.
    const avant = new Date(T_ENVOI_2.getTime() + 29 * JOUR);
    const apres = new Date(T_ENVOI_2.getTime() + 31 * JOUR);
    expect(refusPourPreavis({ valide: true, actif: true }, avant, p).refuse).toBe(true);
    expect(refusPourPreavis({ valide: true, actif: true }, apres, p).refuse).toBe(false);
  });

  it("un préavis refusé par Will est ignoré (il ne retarde pas les autres)", async () => {
    const p = await lirePreavis(
      baseOutbox([ligne({}), ligne({ statut: "refuse", envoyeAt: null })]),
    );
    expect(p?.envoyeLe).toBe(T_ENVOI_1.toISOString());
  });

  it("seules des lignes refusées → null", async () => {
    expect(await lirePreavis(baseOutbox([ligne({ statut: "refuse", envoyeAt: null })]))).toBeNull();
  });
});

describe("clientAEuSonPreavis", () => {
  const CLIENT = { id: "c1", adresses: ["Marie@Exemple.fr"], empreintes: [] as string[] };

  it("par la fiche (clientId de la ligne)", () => {
    expect(clientAEuSonPreavis([{ clientId: "c1", recipient: "autre@x.fr" }], CLIENT)).toBe(true);
  });
  it("par l'adresse de la fiche, sans tenir compte de la casse", () => {
    expect(clientAEuSonPreavis([{ clientId: null, recipient: "marie@exemple.fr" }], CLIENT)).toBe(
      true,
    );
  });
  it("par l'adresse d'un contact (empreinte)", () => {
    const h = hashEmailForLookup("paul@exemple.fr") as string;
    expect(
      clientAEuSonPreavis([{ clientId: null, recipient: "Paul@exemple.fr" }], {
        ...CLIENT,
        empreintes: [h],
      }),
    ).toBe(true);
  });
  it("🔑 contre-témoin : le préavis d'un autre client ne compte pas", () => {
    expect(clientAEuSonPreavis([{ clientId: "c2", recipient: "z@x.fr" }], CLIENT)).toBe(false);
  });
});

describe("blocagePreavis : un client actif sans préavis à lui est refusé", () => {
  const MAINTENANT = new Date(T_ENVOI_1.getTime() + 60 * JOUR);
  const PREAVIS_ECHU = {
    envoyeLe: T_ENVOI_1.toISOString(),
    finLe: new Date(T_ENVOI_1.getTime() + 30 * JOUR).toISOString(),
  };

  function db(lignes: Ligne[], emailFiche = "marie@exemple.fr"): LecteurRattachement {
    return {
      rencontre: {
        findUnique: async () => ({ clientId: "c1", clientProposeId: null, calendlyEvent: null }),
      },
      rencontreParticipant: { findMany: async () => [] },
      clientContactAdresse: { findMany: async () => [] },
      clientContact: { findMany: async () => [] },
      client: {
        findUnique: async (a: { select: Record<string, unknown> }) =>
          "_count" in a.select ? { _count: { devis: 1 } } : { contactEmail: emailFiche },
      },
      emailOutbox: { findMany: async () => lignes },
    } as unknown as LecteurRattachement;
  }

  it("🔴 préavis échu, mais aucun préavis envoyé à ce client → refus", async () => {
    const lignes = [ligne({ clientId: "autre", recipient: "autre@exemple.fr" })];
    const b = await blocagePreavis(db(lignes), "r1", MAINTENANT, PREAVIS_ECHU, {
      propreExige: true,
    });
    expect(b).not.toBeNull();
    expect(b?.finLe).toBeNull();
  });

  it("🔑 contre-témoin : préavis envoyé à l'adresse du client et échu → libre", async () => {
    const lignes = [ligne({ clientId: null, recipient: "marie@exemple.fr" })];
    expect(
      await blocagePreavis(db(lignes), "r1", MAINTENANT, PREAVIS_ECHU, { propreExige: true }),
    ).toBeNull();
  });

  it("🔑 contre-témoin : préavis refusé pour ce client (ligne « refuse ») → refus", async () => {
    const lignes = [
      ligne({ clientId: "c1", statut: "refuse", envoyeAt: null, recipient: "marie@exemple.fr" }),
    ];
    expect(
      await blocagePreavis(db(lignes), "r1", MAINTENANT, PREAVIS_ECHU, { propreExige: true }),
    ).not.toBeNull();
  });

  it("sans `propreExige` (valeur injectée par un test), la règle d'avant s'applique", async () => {
    expect(await blocagePreavis(db([]), "r1", MAINTENANT, PREAVIS_ECHU)).toBeNull();
  });
});
