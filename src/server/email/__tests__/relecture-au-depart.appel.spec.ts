/**
 * Règle « appel réel » (lot S3) : les lecteurs au départ des gabarits dormants.
 *
 * Trois promesses, dans cet ordre :
 *  1. un ÉTAT vrai retient l'envoi (clos « annulé ») : interrupteur éteint, opposition, apporteur plus actif,
 *     et l'arrêt propre à chaque gabarit ;
 *  2. une lecture qui ÉCHOUE lève (réessai, échec visible) : jamais un arrêt silencieux, jamais un départ ;
 *  3. une charge inconnue ou ancienne lève aussi : pas de gabarit de repli.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const DEMANDE = "11111111-2222-4333-8444-555555555555";
const APPORTEUR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const LIGNE = "99999999-8888-4777-8666-555555555555";
const DANS_2H = new Date(Date.now() + 2 * 3_600_000);
const IL_Y_A_1H = new Date(Date.now() - 3_600_000);

const { etat, lire } = vi.hoisted(() => {
  const etat = {
    panne: null as null | string,
    interrupteur: null as null | { value: unknown },
    /** `equipe.appel_reception` : `undefined` = même valeur que `interrupteur`. */
    appelReception: undefined as undefined | null | { value: unknown },
    /** `equipe.e_mails_demande_appel` : e-mails de suivi (A2, A10a, A10b). */
    suivi: null as null | { value: unknown },
    /** `equipe.e_mail_reponse_client` : A8 « l'entreprise vous a répondu ». */
    reponse: null as null | { value: unknown },
    opposition: null as null | { id: string },
    apporteur: null as null | Record<string, unknown>,
    retrait: null as null | { remisLe: Date | null },
    preavis: null as null | { executeeAt: Date | null },
    demande: null as null | Record<string, unknown>,
    forcee: null as null | { id: string },
    ligne: null as null | { controle: string; controleAt: Date | null },
    lectures: [] as string[],
  };
  /** Chaque lecture se note, et lève si `panne` la désigne : on prouve que l'erreur remonte, pas qu'elle est avalée. */
  const lire =
    <T>(nom: string, valeur: () => T) =>
    async (): Promise<T> => {
      etat.lectures.push(nom);
      if (etat.panne === nom) throw new Error(`base muette : ${nom}`);
      return valeur();
    };
  return { etat, lire };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: {
      findUnique: async (a: { where: { key: string } }) =>
        a.where.key === "equipe.e_mail_reponse_client"
          ? lire("interrupteur-reponse", () => etat.reponse)()
          : a.where.key === "equipe.e_mails_demande_appel"
            ? lire("suivi", () => etat.suivi)()
            : lire("interrupteur", () =>
                a.where.key === "equipe.appel_reception" && etat.appelReception !== undefined
                  ? etat.appelReception
                  : etat.interrupteur,
              )(),
    },
    emailOpposition: { findUnique: lire("opposition", () => etat.opposition) },
    apporteurReseau: { findUnique: lire("apporteur", () => etat.apporteur) },
    apporteurReseauRetrait: { findUnique: lire("retrait", () => etat.retrait) },
    apporteurResiliation: { findUnique: lire("preavis", () => etat.preavis) },
    teamMemberDemande: { findUnique: lire("demande", () => etat.demande) },
    apporteurAffectationForcee: { findFirst: lire("forcee", () => etat.forcee) },
    teamMemberDemandeAppel: { findUnique: lire("ligne", () => etat.ligne) },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (a: string) => `h:${a}`,
}));
vi.mock("@/server/email/textes-valides-lecture", () => ({ lireTextesValides: async () => ({}) }));

import {
  NOM_APPEL_CLIENT_ESSAI,
  NOM_APPEL_DECISION_DECLARATION,
  NOM_APPEL_QUESTION_DECLARATION,
  NOMS_APPEL_APPORTEUR,
  NOMS_APPEL_TOUS,
} from "@/lib/email/templates/demande-appel-noms";
import { RELECTURES_AU_DEPART, type JobAuDepart } from "@/server/email/relecture-au-depart";

const N = NOMS_APPEL_APPORTEUR;
const A1_A9 = Object.values(N);
/** A9 annonce un fait acquis : elle est exemptée de l'interrupteur (tous les autres contrôles restent). */
const SOUS_INTERRUPTEUR = A1_A9.filter((n) => n !== N.attribuee);

const charge = (extra: Record<string, unknown> = {}) => ({
  v: 1,
  demandeId: DEMANDE,
  entreprise: "Atelier Démo",
  limiteAt: DANS_2H.toISOString(),
  ...extra,
});

const jobApporteur = (template: string, extra: Record<string, unknown> = {}): JobAuDepart => ({
  template,
  to: "dominique@exemple.fr",
  entityType: "ApporteurReseau",
  entityId: APPORTEUR,
  payload: charge(extra),
});

const lancer = (job: JobAuDepart) => {
  const lecteur = RELECTURES_AU_DEPART.get(job.template);
  if (lecteur === undefined) throw new Error(`aucun lecteur pour ${job.template}`);
  return lecteur(job);
};

/** Une demande sur laquelle aucune offre n'est posée (les interrupteurs seuls décident). */
const sansOffre = () => {
  etat.demande = {
    ...(etat.demande as object),
    appelEtat: null,
    gardeJusquAt: null,
    repriseAt: null,
  };
};

/** Un état propre à chaque gabarit : celui qui laisse partir. */
const laissePartir = (nom: string) => {
  etat.demande = {
    ...(etat.demande as object),
    appelEtat:
      nom === N.rappeler
        ? "essai"
        : nom === N.coordonnees
          ? "option"
          : nom === N.delaiFini
            ? "echue"
            : null,
    repriseAt: nom === N.delaiFini ? IL_Y_A_1H : null,
    appelPrisAt: nom === N.coordonnees || nom === N.reponse ? IL_Y_A_1H : null,
    appelJusquAt: nom === N.rappeler || nom === N.coordonnees ? DANS_2H : null,
    appelContactId: nom === N.reservee ? "c0c0c0c0-0000-4000-8000-000000000000" : null,
    affectation: nom === N.reservee ? "gardee" : null,
  };
};

/** L'état « tout va bien » d'une demande d'appel en cours, du point de vue de A1. */
beforeEach(() => {
  etat.panne = null;
  etat.lectures = [];
  etat.interrupteur = { value: { actif: true, depuis: "2026-12-18T10:00:00.000Z" } };
  etat.appelReception = undefined;
  etat.suivi = { value: { actif: true, depuis: "2026-12-18T10:00:00.000Z" } };
  etat.reponse = { value: { actif: true, depuis: "2026-12-26T00:00:00.000Z" } };
  etat.opposition = null;
  etat.apporteur = { statut: "signe", resilieAt: null, effaceLe: null };
  etat.retrait = null;
  etat.preavis = null;
  etat.forcee = null;
  etat.ligne = { controle: "coherent", controleAt: null };
  etat.demande = {
    apporteurId: APPORTEUR,
    appelEtat: null,
    appelJusquAt: null,
    appelContactId: null,
    appelPrisAt: null,
    gardeJusquAt: DANS_2H,
    repriseAt: null,
    affectation: null,
  };
});

describe("le registre porte un lecteur pour chaque gabarit relu", () => {
  it("les onze gabarits ont un lecteur", () => {
    for (const nom of NOMS_APPEL_TOUS) {
      expect(RELECTURES_AU_DEPART.has(nom), nom).toBe(true);
    }
    expect(NOMS_APPEL_TOUS).toHaveLength(11);
  });
});

describe("A1 à A9 : contrôles communs", () => {
  it.each(A1_A9)(
    "%s : tout va bien, ou l'état propre au gabarit, mais jamais une exception",
    async (nom) => {
      laissePartir(nom);
      expect(await lancer(jobApporteur(nom))).toBeNull();
    },
  );

  it.each(SOUS_INTERRUPTEUR)(
    "%s : interrupteur equipe.garde_demandes ÉTEINT et aucune offre posée → retenu, sans autre lecture",
    async (nom) => {
      etat.interrupteur = { value: { actif: false, depuis: null } };
      sansOffre();
      expect(await lancer(jobApporteur(nom))).toMatch(
        /interrupteur « equipe\.garde_demandes » ou « equipe\.appel_reception » éteint/,
      );
      expect(etat.lectures).toEqual(["interrupteur", "demande"]);
    },
  );

  it.each(SOUS_INTERRUPTEUR)(
    "%s : `equipe.appel_reception` éteint (garde allumé) et aucune offre posée → retenu",
    async (nom) => {
      etat.appelReception = { value: { actif: false, depuis: null } };
      sansOffre();
      expect(await lancer(jobApporteur(nom))).toMatch(/éteint/);
    },
  );

  it.each([N.offre, N.rappelOffre])(
    "%s : offre déjà posée → elle garde ses e-mails même si l'un des deux interrupteurs est éteint",
    async (nom) => {
      for (const cas of [
        () => (etat.interrupteur = { value: { actif: false, depuis: null } }),
        () => (etat.appelReception = { value: { actif: false, depuis: null } }),
        () => (etat.interrupteur = null),
      ]) {
        etat.interrupteur = { value: { actif: true, depuis: "2026-12-18T10:00:00.000Z" } };
        etat.appelReception = undefined;
        cas();
        etat.demande = { ...(etat.demande as object), gardeJusquAt: DANS_2H };
        expect(await lancer(jobApporteur(nom)), nom).toBeNull();
      }
    },
  );

  it.each(SOUS_INTERRUPTEUR)("%s : interrupteur absent de la base → éteint", async (nom) => {
    etat.interrupteur = null;
    sansOffre();
    expect(await lancer(jobApporteur(nom))).toMatch(/éteint/);
  });

  it.each(SOUS_INTERRUPTEUR)(
    "%s : « actif: true » sans date n'allume rien (même règle que l'équipe)",
    async (nom) => {
      etat.interrupteur = { value: { actif: true } };
      sansOffre();
      expect(await lancer(jobApporteur(nom))).toMatch(/éteint/);
    },
  );

  it("A9 : interrupteur éteint ou absent → elle part quand même (fait acquis), sans lire l'interrupteur", async () => {
    etat.interrupteur = { value: { actif: false, depuis: null } };
    expect(await lancer(jobApporteur(N.attribuee))).toBeNull();
    expect(etat.lectures).not.toContain("interrupteur");
    etat.interrupteur = null;
    expect(await lancer(jobApporteur(N.attribuee))).toBeNull();
  });

  it("A9 : interrupteur éteint, mais apporteur opposé ou plus actif → retenu quand même", async () => {
    etat.interrupteur = { value: { actif: false, depuis: null } };
    etat.opposition = { id: "o1" };
    expect(await lancer(jobApporteur(N.attribuee))).toMatch(/opposé/);
    etat.opposition = null;
    etat.apporteur = { statut: "resilie", resilieAt: null, effaceLe: null };
    expect(await lancer(jobApporteur(N.attribuee))).toMatch(/n'est plus actif/);
  });

  it.each(A1_A9)("%s : apporteur opposé aux e-mails → retenu", async (nom) => {
    etat.opposition = { id: "o1" };
    expect(await lancer(jobApporteur(nom))).toMatch(/opposé/);
  });

  it.each(A1_A9)(
    "%s : apporteur résilié, non signé, effacé ou en retrait → retenu",
    async (nom) => {
      for (const cas of [
        () => (etat.apporteur = { statut: "resilie", resilieAt: null, effaceLe: null }),
        () => (etat.apporteur = { statut: "signe", resilieAt: IL_Y_A_1H, effaceLe: null }),
        () => (etat.apporteur = { statut: "signe", resilieAt: null, effaceLe: IL_Y_A_1H }),
        () => (etat.apporteur = null),
        () => (etat.retrait = { remisLe: null }),
      ]) {
        etat.apporteur = { statut: "signe", resilieAt: null, effaceLe: null };
        etat.retrait = null;
        etat.preavis = null;
        cas();
        expect(await lancer(jobApporteur(nom)), nom).toMatch(/n'est plus actif/);
      }
    },
  );

  it.each(A1_A9)(
    "%s : apporteur en préavis de résiliation → PART (l'avenant d'appel vaut pendant le préavis) ; fin effective → retenu",
    async (nom) => {
      laissePartir(nom);
      etat.preavis = { executeeAt: null };
      expect(await lancer(jobApporteur(nom))).toBeNull();
      expect(etat.lectures).not.toContain("preavis");
      etat.apporteur = { statut: "signe", resilieAt: IL_Y_A_1H, effaceLe: null };
      expect(await lancer(jobApporteur(nom))).toMatch(/n'est plus actif/);
      etat.apporteur = { statut: "resilie", resilieAt: null, effaceLe: null };
      expect(await lancer(jobApporteur(nom))).toMatch(/n'est plus actif/);
    },
  );

  it.each(
    A1_A9.flatMap((nom) =>
      ["interrupteur", "opposition", "apporteur", "retrait", "demande"]
        .filter((lecture) => !(nom === N.attribuee && lecture === "interrupteur"))
        .map((lecture) => [nom, lecture] as const),
    ),
  )(
    "%s : si la lecture « %s » échoue, le lecteur LÈVE (réessai), il ne retient ni ne laisse partir",
    async (nom, lecture) => {
      // `attribuee` n'a pas de règle propre mais lit quand même la demande : on exige l'échec partout.
      etat.panne = lecture;
      await expect(lancer(jobApporteur(nom))).rejects.toThrow(/base muette/);
    },
  );

  it.each(A1_A9)(
    "%s : l'adresse du destinataire manquante lève (opposition invérifiable)",
    async (nom) => {
      await expect(lancer({ ...jobApporteur(nom), to: undefined })).rejects.toThrow(/invérifiable/);
    },
  );
});

describe("A8 : son interrupteur `equipe.e_mail_reponse_client`, relu au départ", () => {
  it("allumé → part ; éteint, absent ou sans date → retenu avec la clé dans le motif", async () => {
    laissePartir(N.reponse);
    expect(await lancer(jobApporteur(N.reponse))).toBeNull();
    for (const valeur of [
      { value: { actif: false, depuis: null } },
      null,
      { value: { actif: true } },
    ]) {
      etat.reponse = valeur;
      expect(await lancer(jobApporteur(N.reponse))).toBe(
        "interrupteur « equipe.e_mail_reponse_client » éteint",
      );
    }
  });

  it("lecture en échec → LÈVE (réessai)", async () => {
    laissePartir(N.reponse);
    etat.panne = "interrupteur-reponse";
    await expect(lancer(jobApporteur(N.reponse))).rejects.toThrow(/base muette/);
  });

  it.each(A1_A9.filter((n) => n !== N.reponse))(
    "%s : ne dépend pas de cet interrupteur",
    async (nom) => {
      laissePartir(nom);
      etat.reponse = null;
      expect(await lancer(jobApporteur(nom))).toBeNull();
      expect(etat.lectures).not.toContain("interrupteur-reponse");
    },
  );
});

describe("A1 et A2 : prise, reprise, heure limite", () => {
  it.each([N.offre, N.rappelOffre])("%s : demande prise → retenu", async (nom) => {
    etat.demande = { ...(etat.demande as object), appelEtat: "option" };
    expect(await lancer(jobApporteur(nom))).toMatch(/déjà été prise/);
    etat.demande = { ...(etat.demande as object), appelEtat: null, appelPrisAt: IL_Y_A_1H };
    expect(await lancer(jobApporteur(nom))).toMatch(/déjà été prise/);
  });

  it.each([N.offre, N.rappelOffre])("%s : reprise par Axion-IA.com → retenu", async (nom) => {
    etat.demande = { ...(etat.demande as object), repriseAt: IL_Y_A_1H };
    expect(await lancer(jobApporteur(nom))).toMatch(/reprise par Axion-IA\.com/);
  });

  it.each([N.offre, N.rappelOffre])("%s : heure limite passée → retenu", async (nom) => {
    etat.demande = { ...(etat.demande as object), gardeJusquAt: IL_Y_A_1H };
    expect(await lancer(jobApporteur(nom))).toMatch(/heure limite/);
  });

  it("la colonne l'emporte sur la charge : une limite prolongée en base laisse partir", async () => {
    etat.demande = { ...(etat.demande as object), gardeJusquAt: DANS_2H };
    expect(await lancer(jobApporteur(N.offre, { limiteAt: IL_Y_A_1H.toISOString() }))).toBeNull();
  });

  it("sans limite ni en base ni dans la charge : échec franc", async () => {
    etat.demande = { ...(etat.demande as object), gardeJusquAt: null };
    await expect(lancer(jobApporteur(N.offre, { limiteAt: undefined }))).rejects.toThrow(
      /heure limite absente/,
    );
  });

  it("la demande a disparu → retenu (état vrai, pas une panne)", async () => {
    etat.demande = null;
    expect(await lancer(jobApporteur(N.offre))).toMatch(/n'existe plus/);
  });
});

describe("A3 : délai fini", () => {
  it("délai fini → retenu ; délai en cours → part", async () => {
    etat.demande = {
      ...(etat.demande as object),
      appelEtat: "option",
      appelPrisAt: IL_Y_A_1H,
      appelJusquAt: IL_Y_A_1H,
    };
    expect(await lancer(jobApporteur(N.coordonnees))).toMatch(/délai est fini/);
    etat.demande = { ...(etat.demande as object), appelJusquAt: DANS_2H };
    expect(await lancer(jobApporteur(N.coordonnees))).toBeNull();
  });
  it("demande d'un autre apporteur, non prise ou reprise par Axion-IA.com → retenu, délai ouvert", async () => {
    const prete = {
      ...(etat.demande as object),
      appelEtat: "option",
      appelPrisAt: IL_Y_A_1H,
      appelJusquAt: DANS_2H,
    };
    etat.demande = { ...prete, apporteurId: "ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
    expect(await lancer(jobApporteur(N.coordonnees))).toMatch(/n'est plus chargé/);
    etat.demande = { ...prete, appelPrisAt: null };
    expect(await lancer(jobApporteur(N.coordonnees))).toMatch(/n'est pas prise/);
    etat.demande = { ...prete, repriseAt: IL_Y_A_1H };
    expect(await lancer(jobApporteur(N.coordonnees))).toMatch(/reprise par Axion-IA\.com/);
    etat.demande = prete;
    expect(await lancer(jobApporteur(N.coordonnees))).toBeNull();
  });
});

describe("A5 : contact, reprise, limite changée ou passée", () => {
  const essai = (extra: Record<string, unknown> = {}) => {
    etat.demande = {
      ...(etat.demande as object),
      appelEtat: "essai",
      appelJusquAt: DANS_2H,
      ...extra,
    };
  };

  it("part quand l'essai court toujours avec la limite annoncée", async () => {
    essai();
    expect(await lancer(jobApporteur(N.rappeler))).toBeNull();
  });

  it("contact déclaré → retenu", async () => {
    essai({ appelContactId: "c0c0c0c0-0000-4000-8000-000000000000" });
    expect(await lancer(jobApporteur(N.rappeler))).toMatch(/contact est déclaré/);
  });

  it("demande reprise → retenu", async () => {
    essai({ repriseAt: IL_Y_A_1H });
    expect(await lancer(jobApporteur(N.rappeler))).toMatch(/reprise/);
  });

  it("limite changée en base → retenu", async () => {
    essai({ appelJusquAt: new Date(DANS_2H.getTime() + 24 * 3_600_000) });
    expect(await lancer(jobApporteur(N.rappeler))).toMatch(/a changé/);
  });

  it("limite passée → retenu", async () => {
    essai({ appelJusquAt: IL_Y_A_1H });
    expect(await lancer(jobApporteur(N.rappeler, { limiteAt: IL_Y_A_1H.toISOString() }))).toMatch(
      /passée/,
    );
  });

  it("l'essai n'est plus en cours → retenu", async () => {
    essai({ appelEtat: "option" });
    expect(await lancer(jobApporteur(N.rappeler))).toMatch(/n'est plus en cours/);
  });

  it("charge sans heure limite : échec franc", async () => {
    essai();
    await expect(lancer(jobApporteur(N.rappeler, { limiteAt: undefined }))).rejects.toThrow(
      /heure limite absente/,
    );
  });
});

describe("A6 : contact ou attribution forcée", () => {
  beforeEach(() => {
    // A6 exige la reprise ET l'option échue.
    etat.demande = { ...(etat.demande as object), repriseAt: IL_Y_A_1H, appelEtat: "echue" };
  });

  it("sans reprise → retenu ; option non échue (ou sans état) → retenu", async () => {
    etat.demande = { ...(etat.demande as object), repriseAt: null };
    expect(await lancer(jobApporteur(N.delaiFini))).toMatch(/pas été reprise/);
    for (const appelEtat of ["option", "essai", null]) {
      etat.demande = { ...(etat.demande as object), repriseAt: IL_Y_A_1H, appelEtat };
      expect(await lancer(jobApporteur(N.delaiFini)), String(appelEtat)).toMatch(/pas échue/);
    }
  });

  it("part sinon ; contact déclaré → retenu ; attribution forcée → retenu", async () => {
    expect(await lancer(jobApporteur(N.delaiFini))).toBeNull();
    etat.demande = {
      ...(etat.demande as object),
      appelContactId: "c0c0c0c0-0000-4000-8000-000000000000",
    };
    expect(await lancer(jobApporteur(N.delaiFini))).toMatch(/contact est déclaré/);
    etat.demande = { ...(etat.demande as object), appelContactId: null };
    etat.forcee = { id: "f1" };
    expect(await lancer(jobApporteur(N.delaiFini))).toMatch(/attribuée par Axion-IA\.com/);
  });

  it("une panne de lecture de l'attribution forcée lève", async () => {
    etat.panne = "forcee";
    await expect(lancer(jobApporteur(N.delaiFini))).rejects.toThrow(/base muette/);
  });
});

describe("A7 : réservation absente", () => {
  it("sans contact ou sans affectation gardée → retenu ; réservée → part", async () => {
    expect(await lancer(jobApporteur(N.reservee))).toMatch(/réservation n'existe pas/);
    etat.demande = {
      ...(etat.demande as object),
      appelContactId: "c0c0c0c0-0000-4000-8000-000000000000",
      affectation: "perdue",
    };
    expect(await lancer(jobApporteur(N.reservee))).toMatch(/réservation n'existe pas/);
    etat.demande = { ...(etat.demande as object), affectation: "gardee" };
    expect(await lancer(jobApporteur(N.reservee))).toBeNull();
  });
  it("réservation gardée par un autre apporteur → retenu", async () => {
    etat.demande = {
      ...(etat.demande as object),
      apporteurId: "ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      appelContactId: "c0c0c0c0-0000-4000-8000-000000000000",
      affectation: "gardee",
    };
    expect(await lancer(jobApporteur(N.reservee))).toMatch(/n'est plus chargé/);
  });
});

describe("A8 : l'apporteur n'est plus chargé de la demande", () => {
  it("demande reprise par Axion-IA.com, ou pas encore prise → retenu ; prise et non reprise → part", async () => {
    etat.demande = { ...(etat.demande as object), appelPrisAt: null };
    expect(await lancer(jobApporteur(N.reponse))).toMatch(/n'est pas prise/);
    etat.demande = { ...(etat.demande as object), appelPrisAt: IL_Y_A_1H, repriseAt: IL_Y_A_1H };
    expect(await lancer(jobApporteur(N.reponse))).toMatch(/reprise par Axion-IA\.com/);
    etat.demande = { ...(etat.demande as object), appelPrisAt: IL_Y_A_1H, repriseAt: null };
    expect(await lancer(jobApporteur(N.reponse))).toBeNull();
  });

  it("autre apporteur ou affectation perdue → retenu ; sinon part", async () => {
    etat.demande = { ...(etat.demande as object), appelPrisAt: IL_Y_A_1H };
    expect(await lancer(jobApporteur(N.reponse))).toBeNull();
    etat.demande = { ...(etat.demande as object), apporteurId: "autre" };
    expect(await lancer(jobApporteur(N.reponse))).toMatch(/plus chargé/);
    etat.demande = { ...(etat.demande as object), apporteurId: APPORTEUR, affectation: "perdue" };
    expect(await lancer(jobApporteur(N.reponse))).toMatch(/plus chargé/);
  });
});

describe("A1 : l'offre doit rester pour le même apporteur", () => {
  it.each([N.offre, N.rappelOffre])(
    "%s : offre passée à un autre apporteur → retenu",
    async (nom) => {
      expect(await lancer(jobApporteur(nom))).toBeNull();
      etat.demande = {
        ...(etat.demande as object),
        apporteurId: "ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      };
      expect(await lancer(jobApporteur(nom))).toMatch(/plus pour cet apporteur/);
    },
  );
});

describe("A9 : aucun arrêt propre, mais les contrôles communs", () => {
  it("part même si la demande a été reprise ou prise (l'attribution est la fin du circuit)", async () => {
    etat.demande = { ...(etat.demande as object), repriseAt: IL_Y_A_1H, appelEtat: "option" };
    expect(await lancer(jobApporteur(N.attribuee))).toBeNull();
  });
});

const jobDeclaration = (template: string, extra: Record<string, unknown> = {}): JobAuDepart => ({
  template,
  to: "dominique@exemple.fr",
  entityType: "ApporteurReseau",
  entityId: APPORTEUR,
  payload: charge({ appelId: LIGNE, ...extra }),
});
const DECLARATIONS = [NOM_APPEL_QUESTION_DECLARATION, NOM_APPEL_DECISION_DECLARATION];

describe("A2, A10a, A10b : interrupteur des e-mails de suivi relu au départ", () => {
  const SUIVI = [N.rappelOffre, ...DECLARATIONS];

  it.each(SUIVI)(
    "%s : allumé → part ; éteint ou absent après la mise en file → retenu",
    async (nom) => {
      expect(await lancer(jobDeclaration(nom))).toBeNull();
      for (const suivi of [{ value: { actif: false, depuis: null } }, null]) {
        etat.suivi = suivi;
        expect(await lancer(jobDeclaration(nom))).toMatch(/equipe\.e_mails_demande_appel » éteint/);
      }
    },
  );

  it.each(SUIVI)("%s : interrupteur illisible → LÈVE, jamais « éteint »", async (nom) => {
    etat.panne = "suivi";
    await expect(lancer(jobDeclaration(nom))).rejects.toThrow(/base muette/);
  });

  it("les autres e-mails d'appel ne dépendent pas de cet interrupteur", async () => {
    etat.suivi = null;
    expect(await lancer(jobApporteur(N.offre))).toBeNull();
    expect(etat.lectures).not.toContain("suivi");
  });
});

describe("A10a et A10b : contrôles au départ", () => {
  it.each(DECLARATIONS)(
    "%s : apporteur opposé ou plus actif, ligne disparue → retenu",
    async (nom) => {
      etat.opposition = { id: "o1" };
      expect(await lancer(jobDeclaration(nom))).toMatch(/opposé/);
      etat.opposition = null;
      etat.apporteur = { statut: "resilie", resilieAt: null, effaceLe: null };
      expect(await lancer(jobDeclaration(nom))).toMatch(/n'est plus actif/);
      etat.apporteur = { statut: "signe", resilieAt: null, effaceLe: null };
      etat.retrait = { remisLe: null };
      expect(await lancer(jobDeclaration(nom))).toMatch(/retrait/);
      etat.retrait = null;
      etat.ligne = null;
      expect(await lancer(jobDeclaration(nom))).toMatch(/n'existe plus/);
    },
  );

  it("ligne tranchée : la question est retenue, la décision part ; examen seulement ouvert : les deux partent", async () => {
    for (const controle of ["coherent", "non_retenue"]) {
      etat.ligne = { controle, controleAt: IL_Y_A_1H };
      expect(await lancer(jobDeclaration(NOM_APPEL_QUESTION_DECLARATION))).toMatch(/déjà tranchée/);
      expect(await lancer(jobDeclaration(NOM_APPEL_DECISION_DECLARATION))).toBeNull();
    }
    etat.ligne = { controle: "doute", controleAt: IL_Y_A_1H };
    for (const nom of DECLARATIONS) expect(await lancer(jobDeclaration(nom)), nom).toBeNull();
  });

  it.each(
    DECLARATIONS.flatMap((nom) =>
      ["opposition", "apporteur", "retrait", "ligne"].map((lecture) => [nom, lecture] as const),
    ),
  )("%s : lecture « %s » en panne → lève", async (nom, lecture) => {
    etat.panne = lecture;
    await expect(lancer(jobDeclaration(nom))).rejects.toThrow(/base muette/);
  });

  it.each(DECLARATIONS)(
    "%s : ligne du journal ou apporteur non désigné → échec franc",
    async (nom) => {
      await expect(lancer(jobDeclaration(nom, { appelId: undefined }))).rejects.toThrow(
        /ligne du journal absente/,
      );
      await expect(lancer({ ...jobDeclaration(nom), entityId: undefined })).rejects.toThrow(
        /apporteur absent/,
      );
    },
  );
});

describe("C2 : contact, délai fini, client opposé, demande reprise", () => {
  const job = (extra: Record<string, unknown> = {}): JobAuDepart => ({
    template: NOM_APPEL_CLIENT_ESSAI,
    to: "client@exemple.fr",
    entityType: "TeamMemberDemande",
    entityId: DEMANDE,
    payload: charge(extra),
  });
  const essai = (extra: Record<string, unknown> = {}) => {
    etat.demande = {
      ...(etat.demande as object),
      appelEtat: "essai",
      appelJusquAt: DANS_2H,
      appelContactId: null,
      repriseAt: null,
      ...extra,
    };
  };

  it("part quand rien n'est arrivé", async () => {
    essai();
    expect(await lancer(job())).toBeNull();
  });

  it("client opposé → retenu, sans lire la demande", async () => {
    essai();
    etat.opposition = { id: "o1" };
    expect(await lancer(job())).toMatch(/opposé/);
    expect(etat.lectures).not.toContain("demande");
  });

  it("contact déclaré, demande reprise, délai fini → retenu", async () => {
    essai({ appelContactId: "c0c0c0c0-0000-4000-8000-000000000000" });
    expect(await lancer(job())).toMatch(/contact est déclaré/);
    essai({ repriseAt: IL_Y_A_1H });
    expect(await lancer(job())).toMatch(/reprise/);
    essai({ appelJusquAt: IL_Y_A_1H });
    expect(await lancer(job())).toMatch(/délai est fini/);
  });

  it("l'option n'est plus à l'essai (option seule, échue, vide) → retenu", async () => {
    for (const appelEtat of ["option", "echue", null]) {
      essai({ appelEtat });
      expect(await lancer(job()), String(appelEtat)).toMatch(/essai n'est plus en cours/);
    }
  });

  it("apporteur chargé de la demande : absent, résilié, effacé ou en retrait → retenu ; en préavis → part", async () => {
    essai({ apporteurId: null });
    expect(await lancer(job())).toMatch(/aucun apporteur/);
    essai({ apporteurId: APPORTEUR });
    etat.apporteur = { statut: "resilie", resilieAt: IL_Y_A_1H, effaceLe: null };
    expect(await lancer(job())).toMatch(/plus actif/);
    etat.apporteur = { statut: "signe", resilieAt: null, effaceLe: IL_Y_A_1H };
    expect(await lancer(job())).toMatch(/plus actif/);
    etat.apporteur = { statut: "signe", resilieAt: null, effaceLe: null };
    etat.retrait = { remisLe: null };
    expect(await lancer(job())).toMatch(/retrait/);
    etat.retrait = null;
    // Préavis de résiliation : l'avenant d'appel vaut encore, l'e-mail part.
    etat.preavis = { executeeAt: null };
    expect(await lancer(job())).toBeNull();
    etat.preavis = null;
    expect(await lancer(job())).toBeNull();
  });

  it("interrupteur « equipe.garde_demandes » éteint ou absent → l'e-mail du client ne part pas", async () => {
    essai({ appelEtat: null, gardeJusquAt: null, repriseAt: null });
    etat.interrupteur = { value: { actif: false, depuis: null } };
    expect(await lancer(job())).toMatch(/éteint/);
    etat.interrupteur = null;
    expect(await lancer(job())).toMatch(/éteint/);
    // Offre déjà posée (essai en cours) : l'e-mail du client part malgré l'interrupteur éteint.
    essai();
    expect(await lancer(job())).toBeNull();
  });

  it.each(["interrupteur", "opposition", "demande"])(
    "lecture « %s » en panne : lève",
    async (lecture) => {
      essai();
      etat.panne = lecture;
      await expect(lancer(job())).rejects.toThrow(/base muette/);
    },
  );
});

describe("charge inconnue ou ancienne : échec franc, pas de repli", () => {
  const A_RELIRE = [...NOMS_APPEL_TOUS];

  it.each(A_RELIRE)("%s : ancienne charge (sans `v`) → lève, avant toute lecture", async (nom) => {
    const job = jobApporteur(nom, { appelId: LIGNE });
    const ancienne = { ...job, payload: { entreprise: "Atelier Démo", demandeId: DEMANDE } };
    await expect(lancer(ancienne)).rejects.toThrow(/charge inconnue ou ancienne/);
    expect(etat.lectures).toEqual([]);
  });

  it.each(A_RELIRE)("%s : charge d'une version future (`v: 2`) → lève", async (nom) => {
    await expect(lancer(jobApporteur(nom, { v: 2 }))).rejects.toThrow(/charge inconnue/);
  });

  it.each(A_RELIRE)("%s : identifiant de demande illisible → lève", async (nom) => {
    await expect(lancer(jobApporteur(nom, { demandeId: "pas-un-uuid" }))).rejects.toThrow(
      /demande absente/,
    );
  });

  it.each(A1_A9)("%s : sans apporteur lié → lève", async (nom) => {
    await expect(lancer({ ...jobApporteur(nom), entityId: undefined })).rejects.toThrow(
      /apporteur absent/,
    );
  });
});

describe("annonce et rappel de garde : retenus après une reprise", () => {
  const lire = (g: string, payload: Record<string, unknown>, repriseAt: Date | null) => {
    etat.demande = { ...(etat.demande ?? {}), repriseAt };
    return lancer({ template: g, entityType: "ApporteurReseau", entityId: APPORTEUR, payload });
  };
  it("rappel de garde : retenu si reprise, part sinon", async () => {
    const p = { demandeId: DEMANDE };
    expect(await lire("garde-collaborateur-rappel", p, new Date())).toMatch(/reprise/);
    expect(await lire("garde-collaborateur-rappel", p, null)).toBeNull();
  });
  it("offre de garde (gardeJusqu) : retenue si reprise", async () => {
    const p = { demandeId: DEMANDE, gardeJusqu: "18 h 00" };
    expect(await lire("apporteur-demande-via-page", p, new Date())).toMatch(/reprise/);
    expect(await lire("apporteur-demande-via-page", p, null)).toBeNull();
  });
  it("annonce « coordonnées dans votre espace » : retenue si reprise ou demande terminée, part sinon", async () => {
    const p = { demandeId: DEMANDE, avecCoordonnees: true };
    expect(await lire("apporteur-demande-via-page", p, new Date())).toMatch(/reprise/);
    expect(await lire("apporteur-demande-via-page", p, null)).toBeNull();
    etat.demande = { ...(etat.demande as object), repriseAt: null, issue: "retenu" };
    expect(
      await lancer({
        template: "apporteur-demande-via-page",
        entityType: "ApporteurReseau",
        entityId: APPORTEUR,
        payload: p,
      }),
    ).toMatch(/terminée/);
    etat.demande = { ...(etat.demande as object), issue: "en_cours" };
  });
  it("annonce sans coordonnées ou « sans boutons » : part encore après la reprise", async () => {
    expect(await lire("apporteur-demande-via-page", { demandeId: DEMANDE }, new Date())).toBeNull();
    expect(
      await lire(
        "apporteur-demande-via-page",
        { demandeId: DEMANDE, avecCoordonnees: false },
        new Date(),
      ),
    ).toBeNull();
    const sansBoutons = { demandeId: DEMANDE, repriseGarde: true, repriseMotif: "occupee" };
    expect(await lire("apporteur-demande-via-page", sansBoutons, new Date())).toBeNull();
  });
  it("charge sans identifiant de demande : part comme avant", async () => {
    expect(await lire("garde-collaborateur-rappel", {}, new Date())).toBeNull();
  });
});
