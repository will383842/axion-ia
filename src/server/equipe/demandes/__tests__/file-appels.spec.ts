/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

import type { LigneRappel } from "@/lib/equipe/etat-rappel";
import {
  causeAppel,
  construireFileAppels,
  libelleDelai,
  MESSAGE_TRONQUEE,
  lireFileAppels,
  PLAFOND_CARTES,
  type EntreeAppel,
} from "../file-appels";

// Décembre 2026 : heure d'hiver (UTC+1). Le 8 est un mardi, le 12 un samedi, le 25 un vendredi férié.
const paris = (l: string) => new Date(`${l}:00+01:00`);
const NOW = paris("2026-12-08T16:40");

function ligne(over: Partial<LigneRappel> = {}): LigneRappel {
  return {
    informe: "avec_coordonnees",
    creeAt: paris("2026-12-08T09:30"),
    transmiseAt: paris("2026-12-08T09:31"),
    fenetreRappelFinAt: null,
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
    regime: null,
    ...over,
  };
}

function entree(over: Partial<EntreeAppel> = {}, l: Partial<LigneRappel> = {}): EntreeAppel {
  return {
    id: "d1",
    entreprise: "Atelier Test",
    ville: "Lyon",
    siren: null,
    recueAt: paris("2026-12-08T09:30"),
    telephone: "01 02 03 04 05",
    test: false,
    prenom: "Marie",
    prenomAutre: null,
    informe: "avec_coordonnees",
    emailNonRemis: false,
    promesseClientAt: null,
    essais: 0,
    souhaits: [],
    ligne: ligne(l),
    ...over,
  };
}

const premiere = (e: EntreeAppel, maintenant = NOW) =>
  construireFileAppels([e], maintenant).aAppeler[0];

describe("délai promis [console appels]", () => {
  it("avant l'heure : « encore 1 h 20 »", () => {
    expect(libelleDelai(paris("2026-12-08T18:00"), NOW)).toEqual({
      texte: "Appel promis avant 18 h · encore 1 h 20",
      depasse: false,
    });
  });

  it("après l'heure : « dépassé de 40 min », en rouge", () => {
    expect(libelleDelai(paris("2026-12-08T18:00"), paris("2026-12-08T18:40"))).toEqual({
      texte: "Promis avant 18 h · dépassé de 40 min",
      depasse: true,
    });
  });

  it("une demi-heure s'écrit « 18 h 30 »", () => {
    expect(libelleDelai(paris("2026-12-08T18:30"), NOW)?.texte).toBe(
      "Appel promis avant 18 h 30 · encore 1 h 50",
    );
  });

  it("le soir : promesse du lendemain, sans compte à rebours", () => {
    expect(libelleDelai(paris("2026-12-09T09:30"), paris("2026-12-08T20:00"))).toEqual({
      texte: "Appel promis avant demain 9 h 30",
      depasse: false,
    });
  });

  it("le week-end : promesse du lundi", () => {
    expect(libelleDelai(paris("2026-12-14T09:00"), paris("2026-12-12T11:00"))).toEqual({
      texte: "Appel promis avant lundi 9 h",
      depasse: false,
    });
  });

  it("un jour férié : promesse du lundi, et le dépassement compte les heures ouvrées seulement", () => {
    expect(libelleDelai(paris("2026-12-28T09:00"), paris("2026-12-25T10:00"))?.texte).toBe(
      "Appel promis avant lundi 9 h",
    );
    expect(libelleDelai(paris("2026-12-24T18:00"), paris("2026-12-28T10:00"))).toEqual({
      texte: "Promis avant jeudi 18 h · dépassé de 2 h 00",
      depasse: true,
    });
  });

  it("dépassé le soir (aucune heure ouvrée écoulée) : « dépassé » sans durée", () => {
    expect(libelleDelai(paris("2026-12-08T18:50"), paris("2026-12-08T22:00"))?.texte).toBe(
      "Promis avant 18 h 50 · dépassé de 10 min",
    );
    expect(libelleDelai(paris("2026-12-08T19:10"), paris("2026-12-08T22:00"))?.texte).toBe(
      "Promis avant 19 h 10 · dépassé",
    );
  });

  it("aucune heure annoncée : aucune ligne de délai", () => {
    expect(libelleDelai(null, NOW)).toBeNull();
  });
});

describe("cause de l'appel : textes exacts, jamais devinés", () => {
  const cause = (e: EntreeAppel) => premiere(e)?.cause;

  it("heure limite exacte : à la seconde près c'est « pas pris à temps » ; une milliseconde avant, pas encore", () => {
    const e = (limite: Date) =>
      entree({}, { regime: "appel_v4", gardeJusquAt: limite, appelEtat: null });
    expect(causeAppel(e(NOW), NOW)).toBe("Marie n'a pas pris la demande à temps.");
    expect(causeAppel(e(new Date(NOW.getTime() - 1)), NOW)).toBe(
      "Marie n'a pas pris la demande à temps.",
    );
    expect(causeAppel(e(new Date(NOW.getTime() + 1)), NOW)).toBe("Raison non connue.");
  });

  it("« n'a pas pris la demande à temps »", () => {
    expect(
      cause(
        entree(
          {},
          { regime: "appel_v4", gardeJusquAt: paris("2026-12-08T12:00"), appelEtat: null },
        ),
      ),
    ).toBe("Marie n'a pas pris la demande à temps.");
    expect(
      cause(
        entree(
          {},
          {
            regime: "garde_v3",
            repriseAt: paris("2026-12-08T12:00"),
            repriseMotif: "garde_echue",
            gardeJusquAt: paris("2026-12-08T12:00"),
          },
        ),
      ),
    ).toBe("Marie n'a pas pris la demande à temps.");
  });

  it("« n'a pas joint le client à temps »", () => {
    expect(
      cause(
        entree(
          {},
          {
            regime: "appel_v4",
            appelEtat: "option",
            appelPrisAt: paris("2026-12-08T10:00"),
            appelJusquAt: paris("2026-12-08T12:00"),
          },
        ),
      ),
    ).toBe("Marie n'a pas joint le client à temps.");
    expect(
      cause(
        entree(
          {},
          {
            regime: "appel_v4",
            appelPrisAt: paris("2026-12-08T10:00"),
            repriseAt: paris("2026-12-08T12:00"),
            repriseMotif: "garde_echue",
          },
        ),
      ),
    ).toBe("Marie n'a pas joint le client à temps.");
  });

  it("« est en pause »", () => {
    expect(cause(entree({ informe: "non_envoye_pause" }))).toBe(
      "Marie est en pause : c'est à nous d'appeler.",
    );
  });

  it("« Numéro SIRET à trouver »", () => {
    expect(cause(entree({ informe: "sans_coordonnees_sans_siret" }))).toBe(
      "Numéro SIRET à trouver.",
    );
  });

  it("dossier plus actif, entreprise du collaborateur : c'est à l'équipe d'appeler", () => {
    expect(cause(entree({ informe: "non_envoye_dossier_inactif" }))).toBe(
      "Le dossier de Marie n'est plus actif : c'est à nous d'appeler.",
    );
    expect(cause(entree({ informe: "non_envoye_meme_entreprise" }))).toBe(
      "Entreprise de Marie : rien ne lui a été transmis, c'est à nous d'appeler.",
    );
  });

  it("« Déjà suivie par … » (le prénom de l'autre) ; sans prénom lisible : « Raison non connue. »", () => {
    expect(cause(entree({ informe: "sans_coordonnees_deja_suivie", prenomAutre: "Paul" }))).toBe(
      "Déjà suivie par Paul : prévenez-le avant d'appeler.",
    );
    expect(cause(entree({ informe: "sans_coordonnees_deja_suivie", prenomAutre: null }))).toBe(
      "Raison non connue.",
    );
  });

  it("« L'e-mail à … n'est pas arrivé »", () => {
    expect(cause(entree({ emailNonRemis: true }))).toBe("L'e-mail à Marie n'est pas arrivé.");
    expect(
      cause(entree({}, { repriseAt: paris("2026-12-08T10:00"), repriseMotif: "email_non_remis" })),
    ).toBe("L'e-mail à Marie n'est pas arrivé.");
  });

  it("« Reprise par l'équipe »", () => {
    expect(cause(entree({}, { repriseAt: paris("2026-12-08T10:00"), repriseMotif: "will" }))).toBe(
      "Reprise par l'équipe.",
    );
  });

  it("motif illisible : « Raison non connue. »", () => {
    expect(cause(entree())).toBe("Raison non connue.");
    expect(
      cause(entree({}, { repriseAt: paris("2026-12-08T10:00"), repriseMotif: "indisponible" })),
    ).toBe("Raison non connue.");
    expect(causeAppel(entree(), NOW)).toBe("Raison non connue.");
  });
});

describe("sections et cartes", () => {
  it("à appeler : entreprise, ville, date de réception, essais, téléphone, délai", () => {
    const c = premiere(
      entree({ promesseClientAt: paris("2026-12-08T18:00"), essais: 2 }, { regime: "appel_v4" }),
    );
    expect(c).toMatchObject({
      id: "d1",
      section: "a_appeler",
      entreprise: "Atelier Test",
      ville: "Lyon",
      recueLe: "08/12 à 09 h 30",
      essais: 2,
      telephone: "01 02 03 04 05",
      demandes: 1,
      test: false,
    });
    expect(c?.delai?.texte).toBe("Appel promis avant 18 h · encore 1 h 20");
  });

  it("chez un apporteur : la fenêtre de la personne court encore, pas de téléphone ni de cause", () => {
    const f = construireFileAppels(
      [entree({}, { fenetreRappelFinAt: paris("2026-12-08T13:31") })],
      paris("2026-12-08T11:00"),
    );
    expect(f.aAppeler).toEqual([]);
    expect(f.chezApporteur[0]).toMatchObject({
      section: "chez_apporteur",
      chez: "Chez Marie · jusqu'à 13 h 31",
      telephone: null,
      cause: null,
    });
    expect(f.nombreAAppeler).toBe(0);
  });

  it("régime appel : une option en cours est chez l'apporteur, échue elle revient à nous", () => {
    const l = {
      regime: "appel_v4",
      appelEtat: "option",
      appelPrisAt: paris("2026-12-08T10:00"),
      appelJusquAt: paris("2026-12-08T18:00"),
    };
    expect(construireFileAppels([entree({}, l)], NOW).chezApporteur).toHaveLength(1);
    expect(construireFileAppels([entree({}, l)], paris("2026-12-08T18:30")).aAppeler).toHaveLength(
      1,
    );
  });

  it("une demande terminée ou déjà rappelée n'est dans aucune section", () => {
    const f = construireFileAppels(
      [
        entree({ id: "a" }, { issue: "devis" }),
        entree({ id: "b" }, { calendlyEventId: "ev" }),
        entree({ id: "c" }, { rappelPersonneAt: paris("2026-12-08T10:00") }),
        entree({ id: "d" }, { rappelAxionIssue: "joint" }),
      ],
      NOW,
    );
    expect(f.aAppeler).toEqual([]);
    expect(f.chezApporteur).toEqual([]);
  });

  it("contact déclaré avec suite : aussi dans « À appeler », « Le client souhaite : … »", () => {
    const rappele = { rappelPersonneAt: paris("2026-12-08T10:00") };
    const c = premiere(entree({ souhaits: ["rendez_vous", "documentation", "inconnue"] }, rappele));
    expect(c?.souhait).toBe("Le client souhaite : un rendez-vous, de la documentation.");
    expect(c?.cause).toBeNull();
    expect(premiere(entree({ souhaits: ["rappel"] }, rappele))?.souhait).toBe(
      "Le client souhaite : un rappel.",
    );
    // Une suite inconnue ne fait rien entrer : jamais devinée.
    expect(premiere(entree({ souhaits: ["inconnue"] }, rappele))).toBeUndefined();
    // Sans suite : le contact est fait, rien à appeler.
    expect(premiere(entree({ souhaits: [] }, rappele))).toBeUndefined();
  });

  it("une suite se montre aussi quand c'est déjà à nous d'appeler", () => {
    const c = premiere(entree({ souhaits: ["rappel"] }));
    expect(c?.cause).toBe("Raison non connue.");
    expect(c?.souhait).toBe("Le client souhaite : un rappel.");
  });

  it("même client : une carte, « 2 demandes de cette entreprise » (la plus urgente porte la carte)", () => {
    const f = construireFileAppels(
      [
        entree({ id: "tard", siren: "123456782", promesseClientAt: paris("2026-12-08T18:00") }),
        entree({ id: "tot", siren: "123456782", promesseClientAt: paris("2026-12-08T17:00") }),
        entree({
          id: "autre",
          siren: "987654321",
          entreprise: "Autre",
          promesseClientAt: paris("2026-12-08T18:30"),
        }),
      ],
      NOW,
    );
    expect(f.aAppeler.map((c) => [c.id, c.demandes])).toEqual([
      ["tot", 2],
      ["autre", 1],
    ]);
    expect(f.nombreAAppeler).toBe(2);
  });

  it("sans SIREN, le même nom d'entreprise rassemble ; sans nom, jamais", () => {
    const f = construireFileAppels(
      [
        entree({ id: "a", entreprise: "Atelier  Test" }),
        entree({ id: "b", entreprise: "atelier test" }),
        entree({ id: "c", entreprise: null }),
        entree({ id: "d", entreprise: null }),
      ],
      NOW,
    );
    expect(f.aAppeler).toHaveLength(3);
    expect(f.aAppeler.find((c) => c.id === "a")?.demandes).toBe(2);
  });

  it("une demande à appeler et une autre chez un apporteur : une seule carte, dans « À appeler »", () => {
    const f = construireFileAppels(
      [
        entree(
          { id: "chez", siren: "123456782" },
          { fenetreRappelFinAt: paris("2026-12-08T18:00") },
        ),
        entree({ id: "nous", siren: "123456782" }),
      ],
      NOW,
    );
    expect(f.chezApporteur).toEqual([]);
    expect(f.aAppeler.map((c) => [c.id, c.demandes])).toEqual([["nous", 2]]);
  });

  it("demande de test : visible avec « Test », hors du compteur de la pastille", () => {
    const f = construireFileAppels(
      [
        entree({ id: "t", entreprise: "Essai", test: true }),
        entree({ id: "v", entreprise: "Vraie" }),
      ],
      NOW,
    );
    expect(f.aAppeler.map((c) => [c.id, c.test])).toEqual(
      expect.arrayContaining([
        ["t", true],
        ["v", false],
      ]),
    );
    expect(f.nombreAAppeler).toBe(1);
  });

  it("une demande de test ne se rassemble jamais avec une vraie de la même entreprise", () => {
    const f = construireFileAppels(
      [
        entree({
          id: "t",
          entreprise: "Atelier",
          test: true,
          promesseClientAt: paris("2026-12-08T15:00"),
        }),
        entree({ id: "v", entreprise: "Atelier", promesseClientAt: paris("2026-12-08T17:40") }),
      ],
      NOW,
    );
    expect(f.aAppeler.map((c) => [c.id, c.test, c.demandes])).toEqual([
      ["t", true, 1],
      ["v", false, 1],
    ]);
    expect(f.nombreAAppeler).toBe(1);
  });

  it("le plus en retard d'abord ; le compteur de la pastille ne compte que les heures dépassées parmi les vraies", () => {
    const f = construireFileAppels(
      [
        entree({ id: "dans-1h", entreprise: "A", promesseClientAt: paris("2026-12-08T17:40") }),
        entree({ id: "depasse", entreprise: "B", promesseClientAt: paris("2026-12-08T15:00") }),
      ],
      NOW,
    );
    expect(f.aAppeler.map((c) => c.id)).toEqual(["depasse", "dans-1h"]);
    expect(f.aAppeler[0]?.delai?.depasse).toBe(true);
    expect(f.nombreDepasses).toBe(1);
  });

  it("plus de 500 : les 500 plus urgentes, le compteur reste exact", () => {
    const entrees = Array.from({ length: PLAFOND_CARTES + 1 }, (_, i) =>
      entree({
        id: `d${i}`,
        entreprise: `Entreprise ${i}`,
        promesseClientAt: new Date(paris("2026-12-08T10:00").getTime() + i * 60_000),
      }),
    );
    const f = construireFileAppels(entrees, NOW);
    expect(f.aAppeler).toHaveLength(PLAFOND_CARTES);
    expect(f.aAppeler[0]?.id).toBe("d0");
    expect(f.tronquee).toBe(true);
    expect(f.nombreAAppeler).toBe(PLAFOND_CARTES + 1);
    expect(construireFileAppels(entrees.slice(0, 5), NOW).tronquee).toBe(false);
  });

  it("aucun classement par apporteur : deux demandes de même heure gardent l'ordre de réception", () => {
    const f = construireFileAppels(
      [
        entree({ id: "z", entreprise: "Z", prenom: "Zoé", recueAt: paris("2026-12-08T09:00") }),
        entree({ id: "a", entreprise: "A", prenom: "Anna", recueAt: paris("2026-12-08T09:10") }),
      ],
      NOW,
    );
    expect(f.aAppeler.map((c) => c.id)).toEqual(["z", "a"]);
  });
});

describe("lecture [console appels]", () => {
  const ligneBase = {
    id: "d1",
    submissionId: "s1",
    memberId: "m1",
    apporteurId: "a1",
    siren: null,
    informe: "non_envoye_pause",
    creeAt: paris("2026-12-08T09:30"),
    transmiseAt: null,
    fenetreRappelFinAt: null,
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
    regime: null,
    appelPrisAt: null,
    appelJusquAt: null,
    appelEtat: null,
    gardeJusquAt: null,
    promesseClientAt: paris("2026-12-08T18:00"),
  };

  function db(over: Record<string, unknown> = {}) {
    return {
      teamMemberDemande: { findMany: async () => [ligneBase] },
      submission: {
        findMany: async () => [
          {
            id: "s1",
            companyName: "Atelier Test",
            submittedAt: paris("2026-12-08T09:29"),
            contactPhone: "01 02 03 04 05",
            contactName: "Jean Dupont",
            contactEmail: "jean@societe.fr",
            details: { ville: "Lyon", message: "texte libre qui ne sort jamais" },
          },
        ],
      },
      teamMember: { findMany: async () => [{ id: "m1", firstName: "Marie" }] },
      emailLog: { findMany: async () => [] },
      teamMemberDemandeAppel: {
        findMany: async () => [
          { id: "x1", demandeId: "d1", nature: "essai", suite: null, remplaceId: null },
          { id: "x2", demandeId: "d1", nature: "essai", suite: null, remplaceId: null },
          { id: "x3", demandeId: "d1", nature: "essai", suite: null, remplaceId: "x2" },
          { id: "x4", demandeId: "d1", nature: "contact", suite: "rappel", remplaceId: null },
        ],
      },
      presentationEntreprise: { findMany: async () => [] },
      apporteurReseau: { findMany: async () => [] },
      ...over,
    } as never;
  }

  it("une demande lue de bout en bout : cause, délai, essais (déclarations remplacées écartées), suite", async () => {
    const f = await lireFileAppels(NOW, db());
    expect(f.aAppeler).toHaveLength(1);
    expect(f.aAppeler[0]).toMatchObject({
      id: "d1",
      entreprise: "Atelier Test",
      ville: "Lyon",
      cause: "Marie est en pause : c'est à nous d'appeler.",
      essais: 2,
      souhait: "Le client souhaite : un rappel.",
      telephone: "01 02 03 04 05",
      test: false,
    });
    expect(f.aAppeler[0]?.delai?.texte).toBe("Appel promis avant 18 h · encore 1 h 20");
    expect(JSON.stringify(f)).not.toContain("texte libre");
  });

  it("une demande de test est vue et marquée", async () => {
    const f = await lireFileAppels(
      NOW,
      db({
        submission: {
          findMany: async () => [
            {
              id: "s1",
              companyName: "Essai",
              submittedAt: paris("2026-12-08T09:29"),
              contactPhone: null,
              contactName: "Test Test",
              contactEmail: "test@exemple.test",
              details: {},
            },
          ],
        },
      }),
    );
    expect(f.aAppeler[0]?.test).toBe(true);
    expect(f.nombreAAppeler).toBe(0);
  });

  it("« Déjà suivie par … » : le prénom de l'autre apporteur, jamais celui de la page", async () => {
    const f = await lireFileAppels(
      NOW,
      db({
        teamMemberDemande: {
          findMany: async () => [
            { ...ligneBase, informe: "sans_coordonnees_deja_suivie", siren: "123456782" },
          ],
        },
        presentationEntreprise: {
          findMany: async () => [
            { siren: "123456782", apporteurId: "a1" },
            { siren: "123456782", apporteurId: "a2" },
          ],
        },
        apporteurReseau: { findMany: async () => [{ id: "a2", prenom: "Paul" }] },
      }),
    );
    expect(f.aAppeler[0]?.cause).toBe("Déjà suivie par Paul : prévenez-le avant d'appeler.");
  });

  it("aucune demande : liste vide (zéro partout)", async () => {
    const f = await lireFileAppels(NOW, db({ teamMemberDemande: { findMany: async () => [] } }));
    expect(f).toEqual({
      aAppeler: [],
      chezApporteur: [],
      tronquee: false,
      nombreAAppeler: 0,
      nombreDepasses: 0,
    });
  });

  it("une erreur de lecture est relancée : elle ne ressemble jamais à une liste vide", async () => {
    await expect(
      lireFileAppels(
        NOW,
        db({
          teamMemberDemande: {
            findMany: async () => {
              throw new Error("base indisponible");
            },
          },
        }),
      ),
    ).rejects.toThrow("base indisponible");
    await expect(
      lireFileAppels(
        NOW,
        db({
          emailLog: {
            findMany: async () => {
              throw new Error("journal illisible");
            },
          },
        }),
      ),
    ).rejects.toThrow("journal illisible");
  });

  it("seule la table du journal d'appels, absente, vaut « aucune déclaration »", async () => {
    const f = await lireFileAppels(
      NOW,
      db({
        teamMemberDemandeAppel: {
          findMany: async () => {
            throw Object.assign(new Error("absente"), { code: "P2021" });
          },
        },
      }),
    );
    expect(f.aAppeler[0]).toMatchObject({ essais: 0, souhait: null });
  });

  it("plus de 1 500 lignes lues : la file se dit tronquée", async () => {
    const lignes = Array.from({ length: 1501 }, (_, i) => ({
      ...ligneBase,
      id: `d${i}`,
      submissionId: `s${i}`,
    }));
    const f = await lireFileAppels(
      NOW,
      db({
        teamMemberDemande: { findMany: async () => lignes },
        submission: { findMany: async () => [] },
        teamMember: { findMany: async () => [] },
        teamMemberDemandeAppel: { findMany: async () => [] },
      }),
    );
    expect(f.tronquee).toBe(true);
  });

  it("lecture coupée : la demande urgente de la queue est écartée, et la file le dit (les plus anciennes seules)", async () => {
    const lignes = Array.from({ length: 1501 }, (_, i) => ({
      ...ligneBase,
      id: `d${i}`,
      submissionId: `s${i}`,
    }));
    const urgente = lignes[1500]!;
    const demandes = vi.fn(async () => lignes);
    const f = await lireFileAppels(
      NOW,
      db({
        teamMemberDemande: { findMany: demandes },
        submission: { findMany: async () => [] },
        teamMember: { findMany: async () => [] },
        teamMemberDemandeAppel: { findMany: async () => [] },
      }),
    );
    expect(f.tronquee).toBe(true);
    expect(f.aAppeler.map((c) => c.id)).not.toContain(urgente.id);
    const a = (demandes.mock.calls[0] as unknown as [{ orderBy: unknown; take: number }])[0];
    expect(a.orderBy).toEqual({ creeAt: "asc" });
    expect(a.take).toBe(1501);
    expect(MESSAGE_TRONQUEE).toMatch(/plus anciennes/);
    expect(MESSAGE_TRONQUEE).not.toMatch(/plus urgentes/);
  });

  it("journal des déclarations coupé à 5 000 : tri fixe et la file se dit tronquée", async () => {
    const declarations = Array.from({ length: 5000 }, (_, i) => ({
      id: `x${i}`,
      demandeId: "d1",
      nature: "essai",
      suite: null,
      remplaceId: null,
    }));
    const journal = vi.fn(async () => declarations);
    const f = await lireFileAppels(NOW, db({ teamMemberDemandeAppel: { findMany: journal } }));
    expect(f.tronquee).toBe(true);
    const a = (journal.mock.calls[0] as unknown as [{ orderBy: unknown }])[0];
    expect(a.orderBy).toEqual({ id: "asc" });
    expect((await lireFileAppels(NOW, db())).tronquee).toBe(false);
  });
});
