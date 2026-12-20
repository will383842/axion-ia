/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";

import { construireCarte, lireFileRappel, trierCartes, type EntreeCarte } from "../file-rappel";

const paris = (l: string) => new Date(`${l}:00+01:00`);
const MAINT = paris("2026-12-08T11:00"); // mardi

function entree(over: Partial<EntreeCarte> = {}): EntreeCarte {
  return {
    id: "d1",
    entreprise: "Atelier Test",
    prenom: "Marie",
    lieu: "Lyon",
    recueAt: paris("2026-12-08T09:30"),
    rappelSouhaite: true,
    telephone: "0102030405",
    emailNonRemis: false,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: paris("2026-12-08T09:30"),
      transmiseAt: paris("2026-12-08T09:31"),
      fenetreRappelFinAt: paris("2026-12-08T13:31"),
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
    },
    ...over,
  };
}

describe("cartes de la file [DEM-1i]", () => {
  it("fenêtre : étiquette, durée, gestes", () => {
    const c = construireCarte(entree(), MAINT);
    expect(c.phase).toBe("fenetre");
    expect(c.etiquette).toBe("À rappeler par Marie · encore 2 h 31");
    expect(c.gestes).toEqual({ reprendre: true, joint: true, pasJoint: true });
    expect(c.picto).toBe("horloge");
  });
  it("fenêtre finissant un autre jour : « jusqu'à demain/lundi HH h MM »", () => {
    const demain = construireCarte(
      entree({ ligne: { ...entree().ligne, fenetreRappelFinAt: paris("2026-12-09T10:00") } }),
      MAINT,
    );
    expect(demain.etiquette).toBe("À rappeler par Marie · jusqu'à demain 10 h 00");
    const lundi = construireCarte(
      entree({ ligne: { ...entree().ligne, fenetreRappelFinAt: paris("2026-12-14T10:00") } }),
      MAINT,
    );
    expect(lundi.etiquette).toBe("À rappeler par Marie · jusqu'à lundi 10 h 00");
  });
  it("Axion-IA.com maintenant : motifs mot pour mot", () => {
    const base = entree().ligne;
    const maintenantAvec = (l: Partial<typeof base>, e: Partial<EntreeCarte> = {}) =>
      construireCarte(entree({ ligne: { ...base, ...l }, ...e }), paris("2026-12-08T14:00"));
    const a = maintenantAvec({});
    expect(a.phase).toBe("axion_maintenant");
    expect(a.etiquette).toBe("Axion-IA.com doit rappeler MAINTENANT");
    expect(a.motif).toBe("Fin de la fenêtre de Marie");
    expect(
      maintenantAvec({ repriseAt: paris("2026-12-08T10:00"), repriseMotif: "will" }, {}).motif,
    ).toBe("Repris en main par vous");
    expect(
      maintenantAvec({
        fenetreRappelFinAt: null,
        repriseMotif: "sans_fenetre",
        repriseAt: base.creeAt,
      }).motif,
    ).toBe("Marie n'a pas reçu les coordonnées");
    expect(maintenantAvec({}, { emailNonRemis: true }).motif).toBe("E-mail à Marie non remis");
    expect(a.gestes).toEqual({ reprendre: false, joint: true, pasJoint: true });
  });
  it("alerte : « Client non recontacté depuis {durée} »", () => {
    const c = construireCarte(entree(), paris("2026-12-08T16:00")); // fin 13 h 31 + 2 h 29
    expect(c.phase).toBe("alerte");
    expect(c.etiquette).toBe("Client non recontacté depuis 2 h 29");
    expect(c.picto).toBe("triangle");
  });
  it("rappelé : par la personne sans durée ; par Axion-IA.com avec la mesure", () => {
    const p = construireCarte(
      entree({ ligne: { ...entree().ligne, rappelPersonneAt: paris("2026-12-08T10:00") } }),
      MAINT,
    );
    expect(p.etiquette).toBe("Rappelé par Marie");
    expect(p.duree).toBeNull();
    const a = construireCarte(
      entree({
        ligne: {
          ...entree().ligne,
          repriseAt: paris("2026-12-08T10:00"),
          repriseMotif: "will",
          rappelAxionAt: paris("2026-12-08T11:20"),
          rappelAxionIssue: "joint",
        },
      }),
      MAINT,
    );
    expect(a.etiquette).toBe("Rappelé par Axion-IA.com · joint");
    expect(a.duree).toBe("en 1 h 20");
  });
  it("relance et terminé", () => {
    const r = construireCarte(
      entree({
        ligne: {
          ...entree().ligne,
          rappelAxionAt: MAINT,
          rappelAxionIssue: "pas_joint",
          relance1At: MAINT,
        },
      }),
      MAINT,
    );
    expect(r.etiquette).toBe("Rappelé par Axion-IA.com · pas joint");
    expect(r.motif).toBe(`Relance J+2 envoyée le 08/12`);
    expect(r.gestes).toEqual({ reprendre: false, joint: true, pasJoint: false });
    const t = construireCarte(
      entree({ ligne: { ...entree().ligne, calendlyEventId: "ev" } }),
      MAINT,
    );
    expect(t.etiquette).toBe("Terminé · visio réservée");
    const i = construireCarte(entree({ ligne: { ...entree().ligne, issue: "devis" } }), MAINT);
    expect(i.etiquette).toBe("Terminé · devis");
    expect(i.gestes).toEqual({ reprendre: false, joint: false, pasJoint: false });
  });
  it("tri : alerte > maintenant > fenêtre > relance > rappelé > terminé", () => {
    const t = (id: string, l: Partial<EntreeCarte["ligne"]>) =>
      construireCarte(
        entree({ id, ligne: { ...entree().ligne, ...l } }),
        paris("2026-12-08T16:00"),
      );
    const cartes = [
      t("term", { calendlyEventId: "e" }),
      t("rapp", { rappelPersonneAt: paris("2026-12-08T10:00") }),
      t("rel", { rappelAxionAt: MAINT, rappelAxionIssue: "pas_joint" }),
      t("fen", { fenetreRappelFinAt: paris("2026-12-09T10:00") }),
      t("alerte", {}),
    ];
    expect(trierCartes(cartes).map((c) => c.id)).toEqual(["alerte", "fen", "rel", "rapp", "term"]);
  });
  it("jamais de clé interdite ni de durée de la personne", () => {
    const c = construireCarte(
      entree({ ligne: { ...entree().ligne, rappelPersonneAt: paris("2026-12-08T10:00") } }),
      MAINT,
    );
    expect(JSON.stringify(c)).not.toMatch(/"(moyenne|taux|rang|delaiCollaborateur)"/);
  });
});

describe("lecture [DEM-1i]", () => {
  it("compte les tuiles et trie ; erreur de table → vide", async () => {
    const db = {
      teamMemberDemande: {
        findMany: async () => [
          {
            id: "d1",
            submissionId: "s1",
            memberId: "m1",
            rappelSouhaite: true,
            informe: "avec_coordonnees",
            creeAt: paris("2026-12-08T09:30"),
            transmiseAt: paris("2026-12-08T09:31"),
            fenetreRappelFinAt: paris("2026-12-08T13:31"),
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
          },
        ],
      },
      submission: {
        findMany: async () => [
          {
            id: "s1",
            companyName: "Atelier",
            submittedAt: paris("2026-12-08T09:30"),
            contactPhone: "0102030405",
          },
        ],
      },
      teamMember: {
        findMany: async () => [{ id: "m1", firstName: "Marie", locationLabel: "Lyon" }],
      },
      emailLog: { findMany: async () => [] },
      apporteurAffectationForcee: { findMany: async () => [] },
    } as never;
    const r = await lireFileRappel(MAINT, db);
    expect(r.tuiles).toEqual({ maintenant: 0, nonRecontactes: 0, fenetres: 1 });
    expect(r.cartes).toHaveLength(1);
    const vide = await lireFileRappel(MAINT, {
      teamMemberDemande: {
        findMany: async () => {
          throw Object.assign(new Error("x"), { code: "P2021" });
        },
      },
    } as never);
    expect(vide.cartes).toEqual([]);
  });
});

describe("régime appel : motifs de reprise lisibles dans la file", () => {
  it.each(["appel_echu", "appel_sans_offre"] as const)(
    "le motif %s ne s'affiche jamais tel quel",
    (motif) => {
      const base = entree().ligne;
      const c = construireCarte(
        entree({
          ligne: {
            ...base,
            regime: "appel_v4",
            fenetreRappelFinAt: null,
            repriseAt: paris("2026-12-08T10:00"),
            repriseMotif: motif,
          },
        }),
        MAINT,
      );
      expect(c.motif).toBe("Appel non pris");
      expect(JSON.stringify(c)).not.toContain("appel_");
    },
  );

  it("appel_sans_offre sur une ligne hors régime appel : « Demande à traiter », jamais le motif brut", () => {
    const base = entree().ligne;
    const c = construireCarte(
      entree({
        ligne: {
          ...base,
          regime: "garde_v3",
          fenetreRappelFinAt: paris("2026-12-08T09:00"),
          repriseAt: paris("2026-12-08T10:00"),
          repriseMotif: "appel_sans_offre",
        },
      }),
      MAINT,
    );
    expect(c.motif).toBe("Demande à traiter");
    expect(JSON.stringify(c)).not.toContain("appel_");
  });
});
