// [E9b] Fenêtre de 10 jours d'une demande venue d'une page : règle pure, lectures, ouverture réelle,
// inopposabilité des prises en charge de la Société et des devis. Un test par cas de la fiche.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
  };
});
vi.mock("@/server/equipe/interrupteurs", async (orig) => {
  const vrai = await orig<typeof import("@/server/equipe/interrupteurs")>();
  return { ...vrai, interrupteurEquipeActif: vi.fn(async () => true) };
});

import { decisionInformation } from "@/server/equipe/demandes/decision";
import { ouvrirFenetresPages } from "@/server/equipe/demandes/fenetre-page";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  lireAutresOccupants,
  lirePrisesEnChargeVivantes,
  priseEnChargeSocieteOccupe,
} from "../occupation";
import {
  fenetreDeLaLigne,
  lireFenetreDemande,
  lireFenetreDemandeDuSiret,
  lireFenetrePage,
  lireFenetrePageDuRendezVous,
  lireFenetresDesVisios,
} from "../fenetre-page";
import { presentationPourEtablissement } from "../passage-quotidien";
import {
  FENETRE_PAGE_JOURS,
  finFenetrePage,
  optionsFenetre,
  rendezVousRecevable,
  type FenetrePage,
} from "../regle-attribution";
import { libelleSignalement } from "../presentations";

const j = (jour: number, heure = 10) => new Date(Date.UTC(2026, 11, jour, heure, 0, 0)); // décembre 2026
const J0 = j(1);
const FIN = finFenetrePage(J0, null);
const FENETRE: FenetrePage = { ouverteAt: J0, finAt: FIN };
const MAINT = j(30);
const RESERVE_JUSQUA = j(30);

function recevable(o: {
  recueAt: Date;
  prisAt: Date;
  tenuAt: Date | null;
  fenetrePage?: FenetrePage | null;
  annuleParAxionAt?: Date | null;
  maintenant?: Date;
}) {
  return rendezVousRecevable({
    reserveeJusquAt: RESERVE_JUSQUA,
    maintenant: MAINT,
    ...o,
  });
}

describe("finFenetrePage", () => {
  it("le jour de l'envoi compte pour le premier ; fin le dixième jour à minuit, heure de Paris", () => {
    expect(FENETRE_PAGE_JOURS).toBe(10);
    // 1er décembre 11 h (Paris) → 10 décembre 23:59:59.999 Paris = 22:59:59.999 UTC.
    expect(FIN.toISOString()).toBe("2026-12-10T22:59:59.999Z");
  });
  it("une résiliation qui prend effet avant borne la fenêtre ; après, rien", () => {
    const effet = j(5);
    expect(finFenetrePage(J0, effet)).toEqual(effet);
    expect(finFenetrePage(J0, j(20))).toEqual(FIN);
    expect(finFenetrePage(J0, null)).toEqual(FIN);
  });
});

describe("rendezVousRecevable avec fenêtre", () => {
  it("sans fenêtre : refus inchangé (pris avant la saisie)", () => {
    expect(recevable({ recueAt: j(8), prisAt: j(2), tenuAt: j(9) })).toEqual({
      ok: false,
      motif: "pris_avant_saisie",
    });
  });
  it("cas 5 : visio fixée au 5e jour, tenue au 9e, déclaration au 8e → recevable", () => {
    expect(recevable({ recueAt: j(8), prisAt: j(5), tenuAt: j(9), fenetrePage: FENETRE })).toEqual({
      ok: true,
    });
  });
  it("cas 1 : réservée dans la minute, tenue AVANT la déclaration → tenu_avant_declaration", () => {
    const pris = new Date(J0.getTime() + 60_000);
    expect(recevable({ recueAt: j(8), prisAt: pris, tenuAt: j(3), fenetrePage: FENETRE })).toEqual({
      ok: false,
      motif: "tenu_avant_declaration",
    });
  });
  it("tenue à la même minute que la prise → non fixée à l'avance", () => {
    expect(recevable({ recueAt: j(8), prisAt: j(5), tenuAt: j(5), fenetrePage: FENETRE })).toEqual({
      ok: false,
      motif: "non_fixe_a_l_avance",
    });
  });
  it("tenue après la prise mais avant la déclaration → tenu_avant_declaration", () => {
    expect(recevable({ recueAt: j(8), prisAt: j(5), tenuAt: j(7), fenetrePage: FENETRE })).toEqual({
      ok: false,
      motif: "tenu_avant_declaration",
    });
  });
  it("pas encore tenue → pas_encore_tenu", () => {
    expect(recevable({ recueAt: j(8), prisAt: j(5), tenuAt: j(31), fenetrePage: FENETRE })).toEqual(
      { ok: false, motif: "pas_encore_tenu" },
    );
    expect(recevable({ recueAt: j(8), prisAt: j(5), tenuAt: null, fenetrePage: FENETRE })).toEqual({
      ok: false,
      motif: "pas_encore_tenu",
    });
  });
  it("prise avant l'ouverture, ou après la fin, ou saisie hors fenêtre → droit commun", () => {
    const avant = new Date(J0.getTime() - 1);
    expect(recevable({ recueAt: j(8), prisAt: avant, tenuAt: j(9), fenetrePage: FENETRE })).toEqual(
      {
        ok: false,
        motif: "pris_avant_saisie",
      },
    );
    // déclaration au 11e jour : la fenêtre est close
    expect(
      recevable({ recueAt: j(12), prisAt: j(5), tenuAt: j(14), fenetrePage: FENETRE }),
    ).toEqual({ ok: false, motif: "pris_avant_saisie" });
  });
  it("rendez-vous annulé par Axion-IA.com : réputé tenu à sa date fixée", () => {
    expect(
      recevable({
        recueAt: j(8),
        prisAt: j(5),
        tenuAt: null,
        annuleParAxionAt: j(9),
        fenetrePage: FENETRE,
      }),
    ).toEqual({ ok: true });
  });
  it("prisAt >= recueAt : la fenêtre n'est pas lue", () => {
    expect(recevable({ recueAt: j(2), prisAt: j(5), tenuAt: j(9), fenetrePage: FENETRE })).toEqual({
      ok: true,
    });
    expect(recevable({ recueAt: j(2), prisAt: j(5), tenuAt: j(3), fenetrePage: FENETRE })).toEqual({
      ok: false,
      motif: "tenu_avant_prise",
    });
  });
  it("préavis : résiliation prise d'effet au 5e jour, visio tenue au 7e → sans effet", () => {
    const f: FenetrePage = { ouverteAt: J0, finAt: finFenetrePage(J0, j(5)) };
    expect(recevable({ recueAt: j(8), prisAt: j(2), tenuAt: j(9), fenetrePage: f })).toEqual({
      ok: false,
      motif: "pris_avant_saisie",
    });
    // pendant le préavis, une déclaration au 3e jour joue comme hors préavis
    expect(recevable({ recueAt: j(3), prisAt: j(2), tenuAt: j(4), fenetrePage: f })).toEqual({
      ok: true,
    });
  });
});

describe("optionsFenetre", () => {
  it("seulement si la saisie tombe dans la fenêtre, bornes incluses", () => {
    expect(optionsFenetre(FENETRE, J0)).toEqual({ ignorerEnregistreesApres: J0 });
    expect(optionsFenetre(FENETRE, FIN)).toEqual({ ignorerEnregistreesApres: J0 });
    expect(optionsFenetre(FENETRE, new Date(FIN.getTime() + 1))).toBeUndefined();
    expect(optionsFenetre(FENETRE, new Date(J0.getTime() - 1))).toBeUndefined();
    expect(optionsFenetre(null, J0)).toBeUndefined();
  });
});

// ── Prises en charge de la Société ────────────────────────────────────────────────────────────

function dbSociete(lignes: Array<{ enregistreeAt: Date }>) {
  return {
    priseEnChargeSociete: {
      findMany: vi.fn(async () =>
        lignes.map((l) => ({
          siret: null,
          enregistreeAt: l.enregistreeAt,
          reserveeJusquAt: new Date(l.enregistreeAt.getTime() + 60 * 86_400_000),
          protegeeJusquAt: null,
          echueAt: null,
          rendezVousPrisAt: null,
          termineeAt: null,
        })),
      ),
    },
  };
}
const PERIM = { siren: "123456782", siret: null, entreprise: true };

describe("inopposabilité des prises en charge de la Société", () => {
  it("sans l'option : comportement identique", async () => {
    const db = dbSociete([{ enregistreeAt: j(3) }]);
    expect(await lirePrisesEnChargeVivantes("123456782", j(8), db)).toHaveLength(1);
    expect(await priseEnChargeSocieteOccupe(PERIM, j(8), db)).toBe(true);
  });
  it("enregistrée APRÈS l'ouverture : ignorée", async () => {
    const db = dbSociete([{ enregistreeAt: j(3) }]);
    const opt = { ignorerEnregistreesApres: J0 };
    expect(await lirePrisesEnChargeVivantes("123456782", j(8), db, opt)).toHaveLength(0);
    expect(await priseEnChargeSocieteOccupe(PERIM, j(8), db, opt)).toBe(false);
  });
  it("enregistrée AVANT l'ouverture : reste opposable", async () => {
    const db = dbSociete([{ enregistreeAt: new Date(J0.getTime() - 3_600_000) }]);
    expect(
      await priseEnChargeSocieteOccupe(PERIM, j(8), db, { ignorerEnregistreesApres: J0 }),
    ).toBe(true);
  });
  it("cas 2 : l'antériorité d'un AUTRE apporteur reste opposable (A transmise J0, B J1 ; B déclare J3, A J4)", async () => {
    const lignes = [
      {
        id: "B",
        apporteurId: "APP-B",
        statut: "reservee",
        contactEnvoyeAt: j(3),
        recueAt: j(3),
        protegeeJusquAt: null,
      },
    ];
    const db = {
      presentationReservation: { findMany: vi.fn(async () => []) },
      presentationEntreprise: {
        findMany: vi.fn(async (a: { where: { recueAt?: { lt: Date } } }) =>
          lignes.filter(
            (l) => !a.where.recueAt || l.recueAt.getTime() < a.where.recueAt.lt.getTime(),
          ),
        ),
      },
    };
    const { autres } = await lireAutresOccupants(db as never, {
      siren: "123456782",
      perimetre: { siret: null, entreprise: true, exclus: [] },
      recuesAvant: j(4),
    });
    expect([...new Set(autres.map((a) => a.id))]).toEqual(["B"]); // B prime : A (J4) est en file
  });
});

// ── Lectures ───────────────────────────────────────────────────────────────────────────────────

const LIGNE = {
  transmiseAt: J0,
  avenantPageId: "av1",
  fenetreFinAt: FIN,
  fenetreRetireeAt: null,
  calendlyEventId: "ev1",
};
const dbDemande = (
  l: Record<string, unknown> | null,
  liste: Array<Record<string, unknown>> = [],
) => ({
  teamMemberDemande: {
    findFirst: vi.fn(async () => l),
    findMany: vi.fn(async () => liste),
  },
});

describe("lecture de la fenêtre", () => {
  it("ouverte seulement avec avenant, transmission, fin posée et sans retrait", async () => {
    expect(await lireFenetrePage("p1", dbDemande(LIGNE) as never)).toEqual(FENETRE);
    for (const retrait of [
      { avenantPageId: null },
      { fenetreFinAt: null },
      { transmiseAt: null },
      { fenetreRetireeAt: j(6) }, // cas 9 : Will retire la fenêtre
    ])
      expect(fenetreDeLaLigne({ ...LIGNE, ...retrait })).toBeNull();
    expect(await lireFenetrePage("p1", dbDemande(null) as never)).toBeNull();
  });
  it("table absente (P2021) : aucune fenêtre", async () => {
    const db = {
      teamMemberDemande: {
        findFirst: vi.fn(async () => {
          throw Object.assign(new Error("x"), { code: "P2021" });
        }),
        findMany: vi.fn(),
      },
    };
    expect(await lireFenetrePage("p1", db as never)).toBeNull();
    expect(await lireFenetreDemande("d1", "a1", db as never)).toBeNull();
  });
  it("par demande : l'apporteur est dans la condition de lecture", async () => {
    const db = dbDemande(LIGNE);
    await lireFenetreDemande("d1", "a1", db as never);
    expect(db.teamMemberDemande.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "d1", apporteurId: "a1" } }),
    );
    expect(await lireFenetreDemande("d1", "autre", dbDemande(null) as never)).toBeNull();
  });
  it("la levée ne vaut que pour la visio Calendly rattachée à la demande", async () => {
    const db = dbDemande(LIGNE);
    expect(await lireFenetrePageDuRendezVous("p1", "calendly:ev1", db as never)).toEqual(FENETRE);
    expect(await lireFenetrePageDuRendezVous("p1", "calendly:autre", db as never)).toBeNull();
    expect(await lireFenetrePageDuRendezVous("p1", "rencontre:ev1", db as never)).toBeNull();
    expect(await lireFenetrePageDuRendezVous("p1", undefined, db as never)).toBeNull();
  });
  it("rapprochement : les fenêtres des visios rattachées", async () => {
    const db = dbDemande(null, [{ presentationId: "p1", ...LIGNE }]);
    const m = await lireFenetresDesVisios(["p1", "p2"], "calendly:ev1", db as never);
    expect([...m.keys()]).toEqual(["p1"]);
    expect((await lireFenetresDesVisios(["p1"], "rencontre:x", db as never)).size).toBe(0);
  });
  it("sans `demandeId` : la demande la plus ancienne encore ouverte, jamais une fermée", async () => {
    const db = dbDemande(null, [
      { id: "d0", ...LIGNE },
      { id: "d4", ...LIGNE, transmiseAt: j(5), fenetreFinAt: finFenetrePage(j(5), null) },
    ]);
    const r = await lireFenetreDemandeDuSiret("a1", "12345678200010", j(8), db as never);
    expect(r?.demandeId).toBe("d0");
    expect(r?.fenetre.finAt).toEqual(FIN); // fin = J0 + 10 jours, la seconde ne prolonge rien
    expect(
      await lireFenetreDemandeDuSiret("a1", "12345678200010", j(8), dbDemande(null, []) as never),
    ).toBeNull();
  });
});

// ── Ouverture réelle ───────────────────────────────────────────────────────────────────────────

function dbOuverture(logs: Array<Record<string, unknown>>, effetLe: Date | null = null) {
  const maj = vi.fn(async () => ({ count: 1 }));
  return {
    maj,
    db: {
      teamMemberDemande: {
        findMany: vi.fn(async () => [
          { id: "d1", memberId: "m1", apporteurId: "a1", creeAt: j(1) },
        ]),
        updateMany: maj,
      },
      emailLog: { findMany: vi.fn(async () => logs) },
      teamMemberEvent: { create: vi.fn(async () => ({})) },
      apporteurResiliation: {
        findUnique: vi.fn(async () => (effetLe ? { effetLe, executeeAt: null } : null)),
      },
    },
  };
}
const log = (status: string, sentAt: Date | null, bouncedAt: Date | null = null) => ({
  status,
  sentAt,
  createdAt: j(1),
  bouncedAt,
});

describe("ouverture réelle de la fenêtre (envoi effectif de l'e-mail)", () => {
  it("e-mail remis : transmiseAt = sentAt de la plus ancienne ligne remise, fin = 10e jour", async () => {
    const { db, maj } = dbOuverture([log("sent", j(2)), log("sent", j(1, 12))]);
    const r = await ouvrirFenetresPages(j(3), db as never);
    expect(r.ouvertes).toBe(1);
    expect(maj).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { transmiseAt: j(1, 12), fenetreFinAt: finFenetrePage(j(1, 12), null) },
      }),
    );
  });
  it("e-mail rebondi, en échec ou annulé : aucune fenêtre", async () => {
    for (const s of ["failed", "bounced", "cancelled"]) {
      const { db, maj } = dbOuverture([log(s, null)]);
      const r = await ouvrirFenetresPages(j(3), db as never);
      expect(r.ouvertes).toBe(0);
      expect(maj).not.toHaveBeenCalled();
    }
  });
  it("e-mail encore en attente : rien, passage suivant", async () => {
    const { db, maj } = dbOuverture([log("pending", null)]);
    expect((await ouvrirFenetresPages(j(2), db as never)).ouvertes).toBe(0);
    expect(maj).not.toHaveBeenCalled();
  });
  it("remis puis rebondi avant constat : aucune fenêtre", async () => {
    const { db, maj } = dbOuverture([log("sent", j(2), j(2, 11))]);
    expect((await ouvrirFenetresPages(j(3), db as never)).ouvertes).toBe(0);
    expect(maj).not.toHaveBeenCalled();
  });
  it("résiliation prise d'effet : fenêtre bornée ; déjà effective : aucune fenêtre", async () => {
    const borne = dbOuverture([log("sent", j(2))], j(5));
    await ouvrirFenetresPages(j(3), borne.db as never);
    expect(borne.maj).toHaveBeenCalledWith(
      expect.objectContaining({ data: { transmiseAt: j(2), fenetreFinAt: j(5) } }),
    );
    const passee = dbOuverture([log("sent", j(6))], j(5));
    expect((await ouvrirFenetresPages(j(7), passee.db as never)).ouvertes).toBe(0);
  });
  it("interrupteur éteint : aucune NOUVELLE fenêtre, aucune lecture", async () => {
    vi.mocked(interrupteurEquipeActif).mockResolvedValueOnce(false);
    const { db, maj } = dbOuverture([log("sent", j(2))]);
    expect((await ouvrirFenetresPages(j(3), db as never)).ouvertes).toBe(0);
    expect(db.teamMemberDemande.findMany).not.toHaveBeenCalled();
    expect(maj).not.toHaveBeenCalled();
  });
});

// ── Cas de l'étude : décision d'informer (aucune fenêtre sans avenant ni #7 avec coordonnées) ───

describe("cas 3, 4, 6, 10 : aucune fenêtre quand l'entreprise n'est pas libre ou sans SIRET", () => {
  const base = {
    interrupteurInformer: true,
    reglage: "active" as const,
    accordV2: true,
    opposeCollaborateur: false,
    siret: "12345678200010",
    entrepriseLibre: true,
  };
  it("entreprise suivie par un autre (3), cliente (4), client avec devis (6) → #17, sans coordonnées", () => {
    expect(decisionInformation({ ...base, entrepriseLibre: false })).toEqual({
      motif: "sans_coordonnees_deja_suivie",
      avecCoordonnees: false,
    });
    expect(decisionInformation({ ...base, entrepriseLibre: null }).avecCoordonnees).toBe(false);
  });
  it("concurrent ou particulier sans SIRET (10) → #17, sans coordonnées", () => {
    expect(decisionInformation({ ...base, siret: null })).toEqual({
      motif: "sans_coordonnees_sans_siret",
      avecCoordonnees: false,
    });
  });
});

// ── Commande, devis ────────────────────────────────────────────────────────────────────────────

describe("commande signée et devis d'Axion-IA.com", () => {
  const p = {
    id: "p1",
    apporteurId: "a1",
    siren: "123456782",
    denomination: "X",
    recueAt: j(8),
    confirmeeAt: null,
    protegeeJusquAt: null,
    statut: "reservee",
    reservation: { reserveeJusquAt: j(30), statut: "reservee" },
  };
  const etabs = new Map();
  it("devis au 4e jour, déclaration au 8e, signé au 12e : couverte si le devis est inopposable", () => {
    // droit commun : devis émis avant la saisie → refusée
    expect(presentationPourEtablissement([p], etabs, j(12), null, j(4))).toBeNull();
    // fenêtre : devis inopposable → couverte
    expect(presentationPourEtablissement([p], etabs, j(12), null, j(4), new Set(["p1"]))).toEqual({
      presentation: p,
    });
  });
  it("commande signée AVANT la déclaration : jamais couverte (art. 3.2)", () => {
    expect(presentationPourEtablissement([p], etabs, j(6), null, j(4), new Set(["p1"]))).toBeNull();
  });
  it("signalements : le postérieur à la transmission est affiché, marqué inopposable", () => {
    const l = libelleSignalement({ type: "devis_recent", nombre: 1, posterieurA: J0 });
    expect(l).toContain("postérieur à la transmission du 01/12 : inopposable");
    expect(l).toContain("avenant Demandes reçues par votre page");
    expect(libelleSignalement({ type: "devis_recent", nombre: 1 })).not.toContain("inopposable");
  });
});

describe("cas 7 et 8 : ni appel sans déclaration, ni rappel d'Axion-IA.com ne valident rien", () => {
  const dossier = join(__dirname, "..");
  it("`rappelAxion` n'apparaît dans aucune fonction d'attribution", () => {
    for (const f of [
      "regle-attribution.ts",
      "validation-rendez-vous.ts",
      "rapprochement-rendez-vous.ts",
      "prise-en-charge-societe.ts",
      "occupation.ts",
      "presentations.ts",
      "fenetre-page.ts",
    ])
      expect(readFileSync(join(dossier, f), "utf8"), f).not.toContain("rappelAxion");
  });
  it("`prise-en-charge-societe.ts` ne passe aucune fenêtre (règle de la Société)", () => {
    expect(readFileSync(join(dossier, "prise-en-charge-societe.ts"), "utf8")).not.toMatch(
      /fenetrePage|lireFenetre/,
    );
  });
  it("la règle ne s'applique jamais sans présentation : sans demande liée, aucune fenêtre (cas 7)", async () => {
    expect(await lireFenetrePage("sans-demande", dbDemande(null) as never)).toBeNull();
  });
});

describe("relecture E9b : la console branche la fenêtre sur les signalements (étape 6)", () => {
  it("la liste des entreprises passe la fenêtre de la présentation à `lireSignalements`", () => {
    const page = readFileSync(
      join(
        __dirname,
        "../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page.tsx",
      ),
      "utf8",
    );
    expect(page).toContain("lireFenetrePage(p.id)");
    expect(page).toMatch(
      /lireSignalements\(\s*p\.siren,\s*maintenant,\s*p\.id,\s*p\.etablissement,\s*fenetre/,
    );
  });
});
