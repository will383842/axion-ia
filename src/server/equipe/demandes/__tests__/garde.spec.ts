/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const sig = vi.hoisted(() => ({ signaler: vi.fn() }));
const etat = vi.hoisted(() => ({
  allume: true,
  interrupteurErreur: false,
  occupee: false,
  abonnes: ["a1"] as string[],
  identiteErreur: false,
  dejaFirst: null as null | { id: string },
  demandesFirstWhere: [] as Array<Record<string, unknown>>,
  demandesFirstOrdre: [] as unknown[],
  submissionsEmpreinte: [] as Array<{ id: string; contactName?: string; contactEmail?: string }>,
  /** Date d'acceptation de l'avenant de l'apporteur (null = pas accepté). */
  avenantAccepteAt: null as Date | null,
  /** Version de l'avenant accepté (par défaut celle de l'offre de priorité ; « demandes-page-v1 » = E9a). */
  avenantVersion: "offre-priorite-v1",
  /** La lecture de l'avenant lève (coupure base). */
  avenantErreur: false,
  /** Appels à `teamPageAvenant.findFirst`. */
  avenantLectures: 0,
  avenantWhere: [] as Array<Record<string, unknown>>,
  /** Apporteur désigné par le réglage de recette (null = réglage absent). */
  recetteId: null as string | null,
  apporteurEmail: "a@exemple.invalid",
}));
vi.mock("../garde-occupation", () => ({
  occupeeParUnAutre: async () => etat.occupee,
}));
vi.mock("../rappel-garde", () => ({ apporteursAvecRappel: async () => etat.abonnes }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => {
    if (etat.interrupteurErreur) throw new Error("lecture en échec");
    return etat.allume;
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: sig.signaler }));
vi.mock("../emails-garde", () => ({ envoyerEmailApporteurGarde: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));

import {
  libelleLimite,
  lireDemiJourneesFermees,
  passerGardes,
  poserGarde,
  regimeDemande,
  VERSION_AVENANT_OFFRE_PRIORITE,
  type DependancesGardes,
} from "../garde";

type Ligne = {
  id: string;
  memberId: string;
  apporteurId: string | null;
  submissionId: string;
  siren: string | null;
  regime: string | null;
  gardeJusquAt: Date | null;
  promesseClientAt: Date | null;
  rappelGardeEnvoyeAt: Date | null;
  rappelPersonneAt: Date | null;
  rappelAxionAt: Date | null;
  repriseAt: Date | null;
  repriseMotif: string | null;
  reprisePar: string | null;
  creeAt: Date;
};

const LIMITE = new Date("2026-12-16T17:00:00.000Z"); // 18 h 00 à Paris
const h = {
  lignes: [] as Ligne[],
  evenements: [] as Array<Record<string, unknown>>,
  erreur: null as unknown,
};

function ligne(p: Partial<Ligne> = {}): Ligne {
  return {
    id: "d1",
    memberId: "m1",
    apporteurId: "a1",
    submissionId: "s1",
    siren: "123456789",
    regime: "garde_v3",
    gardeJusquAt: LIMITE,
    promesseClientAt: new Date("2026-12-17T10:00:00.000Z"),
    rappelGardeEnvoyeAt: null,
    rappelPersonneAt: null,
    rappelAxionAt: null,
    repriseAt: null,
    repriseMotif: null,
    reprisePar: null,
    creeAt: new Date("2026-12-16T10:00:00.000Z"),
    ...p,
  };
}

function colle(l: Ligne, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    const x = (l as Record<string, unknown>)[k];
    if (v !== null && typeof v === "object" && !(v instanceof Date)) {
      const o = v as { gt?: Date; lte?: Date; not?: unknown };
      if (o.gt) return x instanceof Date && x.getTime() > o.gt.getTime();
      if (o.lte) return x instanceof Date && x.getTime() <= o.lte.getTime();
      if ("not" in o) return x !== o.not;
      return true;
    }
    return x === v;
  });
}

function db() {
  return {
    teamMemberDemande: {
      findMany: async (a: { where: Record<string, unknown> }) => {
        if (h.erreur) throw h.erreur;
        const w = { ...a.where } as Record<string, unknown>;
        const g = w.gardeJusquAt as { gt?: Date; lte?: Date } | null | undefined;
        delete w.gardeJusquAt;
        if (g === null) return h.lignes.filter((l) => l.gardeJusquAt === null && colle(l, w));
        return h.lignes.filter((l) => {
          if (!colle(l, w)) return false;
          if (!g || !l.gardeJusquAt) return !g;
          if (g.gt && l.gardeJusquAt.getTime() <= g.gt.getTime()) return false;
          if (g.lte && l.gardeJusquAt.getTime() > (g.lte as Date).getTime()) return false;
          return true;
        });
      },
      updateMany: async (a: { where: Record<string, unknown>; data: Partial<Ligne> }) => {
        const cible = h.lignes.filter((l) => colle(l, a.where));
        for (const l of cible) Object.assign(l, a.data);
        return { count: cible.length };
      },
      findFirst: async (a: { where: Record<string, unknown>; orderBy?: unknown }) => {
        etat.demandesFirstWhere.push(a.where);
        etat.demandesFirstOrdre.push(a.orderBy);
        return etat.dejaFirst;
      },
    },
    teamMemberEvent: {
      create: async (a: { data: Record<string, unknown> }) => {
        h.evenements.push(a.data);
        return {};
      },
    },
    submission: {
      findUnique: async () => {
        if (etat.identiteErreur) throw new Error("déchiffrement");
        return {
          companyName: "Atelier Démo",
          contactName: "Camille Démo",
          contactEmailHash: "h".repeat(64),
        };
      },
      findMany: async () => etat.submissionsEmpreinte,
    },
    teamMember: { findUnique: async () => ({ firstName: "Camille" }) },
    apporteurReseau: {
      findUnique: async () => ({
        prenom: "Dominique",
        nom: "Martin",
        email: etat.apporteurEmail,
      }),
    },
    teamPageAvenant: {
      findFirst: async (a: {
        where: { version?: string; statut?: string; accepteAt?: { lte: Date } };
      }) => {
        etat.avenantLectures += 1;
        if (etat.avenantErreur) throw new Error("Can't reach database server");
        etat.avenantWhere.push(a.where);
        // Comme la base : un filtre absent ne filtre pas. La ligne rangée porte `etat.avenantVersion`, statut « accepte ».
        if (a.where.version !== undefined && a.where.version !== etat.avenantVersion) return null;
        if (a.where.statut !== undefined && a.where.statut !== "accepte") return null;
        const lim = a.where.accepteAt?.lte;
        return etat.avenantAccepteAt && lim && etat.avenantAccepteAt.getTime() <= lim.getTime()
          ? { id: "av1" }
          : null;
      },
    },
    siteSetting: {
      findUnique: async (a: { where: { key: string } }) =>
        a.where.key === "equipe.demandes.apporteur_recette" && etat.recetteId
          ? { value: { apporteurId: etat.recetteId } }
          : null,
    },
  } as unknown as Parameters<typeof passerGardes>[1];
}

function dep() {
  return {
    envoyer: vi.fn(async () => "envoye"),
    alerter: vi.fn(async () => "envoye"),
    priseEnCharge: vi.fn(async () => ({ ok: true })),
  } as unknown as DependancesGardes & {
    envoyer: ReturnType<typeof vi.fn>;
    alerter: ReturnType<typeof vi.fn>;
    priseEnCharge: ReturnType<typeof vi.fn>;
  };
}

beforeEach(() => {
  sig.signaler.mockClear();
  etat.allume = true;
  etat.avenantAccepteAt = null;
  etat.avenantVersion = "offre-priorite-v1";
  etat.avenantErreur = false;
  etat.avenantLectures = 0;
  etat.avenantWhere = [];
  etat.recetteId = null;
  etat.apporteurEmail = "a@exemple.invalid";
  etat.interrupteurErreur = false;
  etat.occupee = false;
  etat.abonnes = ["a1"];
  etat.identiteErreur = false;
  etat.dejaFirst = null;
  etat.demandesFirstWhere = [];
  etat.demandesFirstOrdre = [];
  etat.submissionsEmpreinte = [];
  h.lignes = [];
  h.evenements = [];
  h.erreur = null;
});

describe("passerGardes : interrupteur éteint", () => {
  it("ferme quand même les offres échues, SANS e-mail à l'apporteur mais AVEC l'alerte interne (la demande revient à la Société)", async () => {
    etat.allume = false;
    h.lignes = [ligne({ gardeJusquAt: new Date("2026-12-16T09:00:00.000Z") })];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:30:00.000Z"), db(), d);
    expect(r).toEqual({ rappels: 0, reprises: 1 });
    expect(h.lignes[0]!.repriseAt).toEqual(new Date("2026-12-16T09:00:00.000Z"));
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("reprend aussi une demande orpheline (sans heure limite, plus de 10 min), sans e-mail, avec l'alerte interne", async () => {
    etat.allume = false;
    h.lignes = [ligne({ gardeJusquAt: null, promesseClientAt: null })];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:30:00.000Z"), db(), d);
    expect(r.reprises).toBe(1);
    expect(h.lignes[0]!.repriseAt).not.toBeNull();
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("décision A : offre posée, interrupteur coupé, acceptée avant l'heure limite → à l'échéance, AUCUNE prise en charge ni caducité", async () => {
    etat.allume = false;
    // L'acceptation a eu lieu interrupteur éteint (le clic n'est plus refusé pour cette raison, cf. garde-clic.spec).
    h.lignes = [ligne({ rappelPersonneAt: new Date("2026-12-16T16:00:00.000Z") })];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:30:00.000Z"), db(), d);
    expect(r).toEqual({ rappels: 0, reprises: 0 });
    expect(h.lignes[0]!.repriseAt).toBeNull();
    expect(h.lignes[0]!.repriseMotif).toBeNull();
    expect(d.priseEnCharge).not.toHaveBeenCalled();
    expect(d.alerter).not.toHaveBeenCalled();
  });

  it("n'envoie aucun rappel, même à un apporteur abonné et pour une offre qui court encore", async () => {
    etat.allume = false;
    // L'apporteur a demandé le rappel et l'offre est dans sa fenêtre (limite 17 h 30, il est 17 h) : seul l'interrupteur
    // empêche l'envoi. Sans abonné, `passerRappels` rendrait 0 avant toute lecture et le test ne prouverait rien.
    etat.abonnes = ["a1"];
    h.lignes = [ligne({ gardeJusquAt: new Date("2026-12-16T17:30:00.000Z") })];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:00:00.000Z"), db(), d);
    expect(r).toEqual({ rappels: 0, reprises: 0 });
    expect(h.lignes[0]!.repriseAt).toBeNull();
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).toBeNull();
    expect(d.envoyer).not.toHaveBeenCalled();
  });
});

describe("demandes de TEST : pas d'alerte Telegram", () => {
  const apres = new Date("2026-12-16T17:30:00.000Z");
  it("une offre caduque de test est reprise (rien n'est supprimé) mais n'alerte pas", async () => {
    etat.submissionsEmpreinte = [
      { id: "s1", contactName: "Prénom Fictif", contactEmail: "prenom.fictif@axion-ia.com" },
    ];
    h.lignes = [ligne()];
    const d = dep();
    const r = await passerGardes(apres, db(), d);
    expect(r.reprises).toBe(1);
    expect(h.lignes[0]!.repriseAt).not.toBeNull();
    expect(d.alerter).not.toHaveBeenCalled();
  });
  it("une vraie demande alerte toujours", async () => {
    etat.submissionsEmpreinte = [
      { id: "s1", contactName: "Marie Durand", contactEmail: "marie@client.fr" },
    ];
    h.lignes = [ligne()];
    const d = dep();
    await passerGardes(apres, db(), d);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });
  it("une orpheline de test n'alerte pas non plus", async () => {
    etat.submissionsEmpreinte = [{ id: "s1", contactName: "test", contactEmail: "a@b.fr" }];
    h.lignes = [ligne({ gardeJusquAt: null, promesseClientAt: null })];
    const d = dep();
    const r = await passerGardes(apres, db(), d);
    expect(r.reprises).toBe(1);
    expect(d.alerter).not.toHaveBeenCalled();
  });
});

describe("rappel une heure avant (choix de l'apporteur, non coché par défaut)", () => {
  it("n'est jamais envoyé à un apporteur qui ne l'a pas demandé", async () => {
    etat.abonnes = [];
    h.lignes = [ligne()];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T16:30:00.000Z"), db(), d)).rappels).toBe(0);
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).toBeNull();
  });

  it("part une fois, 1 h avant l'heure limite, et pas avant", async () => {
    h.lignes = [ligne()];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T15:59:00.000Z"), db(), d)).rappels).toBe(0);
    expect(d.envoyer).not.toHaveBeenCalled();
    expect((await passerGardes(new Date("2026-12-16T16:00:00.000Z"), db(), d)).rappels).toBe(1);
    expect(d.envoyer).toHaveBeenCalledTimes(1);
    expect(d.envoyer.mock.calls[0]![0]).toMatchObject({
      etape: "rappel",
      demandeId: "d1",
      limite: "18 h 00",
    });
    // Passage lancé une seconde fois : mêmes écritures, aucun e-mail de plus.
    await passerGardes(new Date("2026-12-16T16:05:00.000Z"), db(), d);
    expect(d.envoyer).toHaveBeenCalledTimes(1);
  });

  it("ne part pas si l'apporteur a déjà accepté", async () => {
    h.lignes = [ligne({ rappelPersonneAt: new Date("2026-12-16T11:00:00.000Z") })];
    const d = dep();
    await passerGardes(new Date("2026-12-16T16:30:00.000Z"), db(), d);
    expect(d.envoyer).not.toHaveBeenCalled();
  });

  it("libère la ligne si la mise en file échoue, pour réessayer au passage suivant", async () => {
    h.lignes = [ligne()];
    const d = dep();
    d.envoyer.mockResolvedValueOnce("indisponible");
    await passerGardes(new Date("2026-12-16T16:10:00.000Z"), db(), d);
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).toBeNull();
    await passerGardes(new Date("2026-12-16T16:15:00.000Z"), db(), d);
    expect(d.envoyer).toHaveBeenCalledTimes(2);
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).not.toBeNull();
  });
});

describe("offre caduque à l'heure limite", () => {
  it("prend en charge à l'heure limite (pas à l'heure du passage) : prise en charge 3.5 datée de l'heure limite, aucun e-mail, une alerte interne", async () => {
    h.lignes = [ligne()];
    const d = dep();
    const r = await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(r.reprises).toBe(1);
    const l = h.lignes[0]!;
    expect(l.repriseAt?.toISOString()).toBe(LIMITE.toISOString());
    expect(l.repriseMotif).toBe("garde_echue");
    expect(l.reprisePar).toBe("systeme");
    // Verdict G2 / T3 (b) : la caducité CRÉE la prise en charge de l'article 3.5, datée de l'heure limite (et non de
    // l'heure du passage), pour l'entreprise de la demande ; elle ne vise personne (auteur « systeme »).
    expect(d.priseEnCharge).toHaveBeenCalledTimes(1);
    const [siren, siret, quand] = d.priseEnCharge.mock.calls[0]!;
    expect(siren).toBe("123456789");
    expect(siret ?? null).toBeNull();
    expect((quand as Date).toISOString()).toBe(LIMITE.toISOString());
    // Pas une pénalité : ni e-mail à l'apporteur ni écriture sur ses autres droits.
    expect(d.envoyer).not.toHaveBeenCalled();
    expect(d.alerter).toHaveBeenCalledTimes(1);
    expect(d.alerter.mock.calls[0]![0]).toMatchObject({ etape: "reprise", motif: "garde_echue" });
    // RGPD C7 : l'alerte Telegram ne reçoit ni prénom ni entreprise.
    expect(d.alerter.mock.calls[0]![0]).not.toHaveProperty("prenomPersonne");
    expect(d.alerter.mock.calls[0]![0]).not.toHaveProperty("entreprise");
    expect(h.evenements.some((e) => e.action === "demande.reprise")).toBe(true);
  });

  it("est idempotent : un second passage ne refait ni écriture ni alerte", async () => {
    h.lignes = [ligne()];
    const d = dep();
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    const r = await passerGardes(new Date("2026-12-16T17:10:00.000Z"), db(), d);
    expect(r.reprises).toBe(0);
    expect(d.alerter).toHaveBeenCalledTimes(1);
    expect(d.priseEnCharge).toHaveBeenCalledTimes(1);
  });

  it("acceptation et caducité ne se cumulent jamais : une demande acceptée ne crée AUCUNE prise en charge", async () => {
    h.lignes = [ligne({ rappelPersonneAt: new Date("2026-12-16T16:59:59.000Z") })];
    const d = dep();
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(d.priseEnCharge).not.toHaveBeenCalled();
  });

  it("sans SIREN : pas de prise en charge possible, la demande reste « à traiter » avec une trace pour la console", async () => {
    h.lignes = [ligne({ siren: null })];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(1);
    expect(d.priseEnCharge).not.toHaveBeenCalled();
    expect(h.evenements.some((e) => e.action === "demande.prise_en_charge_sans_siren")).toBe(true);
  });

  it("si la prise en charge ne peut pas s'écrire : la caducité est défaite, le passage suivant réessaie (jamais une reprise sans blocage)", async () => {
    h.lignes = [ligne()];
    const d = dep();
    d.priseEnCharge.mockRejectedValueOnce(new Error("panne"));
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(0);
    expect(h.lignes[0]!.repriseAt).toBeNull();
    expect((await passerGardes(new Date("2026-12-16T17:10:00.000Z"), db(), d)).reprises).toBe(1);
    expect(d.priseEnCharge).toHaveBeenCalledTimes(2);
  });

  // Verdict n° 2 : une prise en charge qui échoue sans cesse n'est plus silencieuse (alerte dès le 2e échec).
  it("alerte à partir du 2e échec de la prise en charge, pas au 1er, sans identité ; remise à zéro après un succès", async () => {
    h.lignes = [ligne({ id: "dAlerte" })];
    const d = dep();
    d.priseEnCharge.mockRejectedValue(new Error("panne"));
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(sig.signaler).not.toHaveBeenCalled();
    await passerGardes(new Date("2026-12-16T17:10:00.000Z"), db(), d);
    expect(sig.signaler).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(sig.signaler.mock.calls[0])).not.toMatch(/Camille|exemple\.invalid/);
    await passerGardes(new Date("2026-12-16T17:15:00.000Z"), db(), d);
    expect(sig.signaler).toHaveBeenCalledTimes(2);
    // Succès : la ligne passe, le compteur repart de zéro.
    d.priseEnCharge.mockResolvedValue({ ok: true });
    expect((await passerGardes(new Date("2026-12-16T17:20:00.000Z"), db(), d)).reprises).toBe(1);
    h.lignes = [ligne({ id: "dAlerte" })];
    d.priseEnCharge.mockRejectedValueOnce(new Error("panne"));
    await passerGardes(new Date("2026-12-16T17:25:00.000Z"), db(), d);
    expect(sig.signaler).toHaveBeenCalledTimes(2);
  });

  it("un refus autre que « occupee » (ex. fenetre_premier_rang) laisse une trace pour la console", async () => {
    h.lignes = [ligne({ id: "dRefus" })];
    const d = dep();
    d.priseEnCharge.mockResolvedValue({ ok: false, motif: "fenetre_premier_rang" });
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(
      h.evenements.some(
        (e) =>
          e.action === "demande.prise_en_charge_refusee" &&
          (e.details as { motif?: string }).motif === "fenetre_premier_rang",
      ),
    ).toBe(true);
  });

  it("« occupee » : aucune trace de refus (la règle s'applique déjà)", async () => {
    h.lignes = [ligne({ id: "dOccupee" })];
    const d = dep();
    d.priseEnCharge.mockResolvedValue({ ok: false, motif: "occupee" });
    await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d);
    expect(h.evenements.some((e) => e.action === "demande.prise_en_charge_refusee")).toBe(false);
  });

  it("ne dépend pas de l'identité : l'alerte part même si la fiche ne se lit pas", async () => {
    etat.identiteErreur = true;
    h.lignes = [ligne()];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(1);
    expect(d.alerter).toHaveBeenCalledTimes(1);
  });

  it("ne reprend jamais une demande déjà acceptée", async () => {
    h.lignes = [ligne({ rappelPersonneAt: new Date("2026-12-16T16:59:59.000Z") })];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(0);
    expect(h.lignes[0]!.repriseAt).toBeNull();
  });

  it("ne touche pas une demande hors du régime", async () => {
    h.lignes = [ligne({ regime: null })];
    const d = dep();
    expect((await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), d)).reprises).toBe(0);
  });

  it("tolère une colonne absente (P2022) : sortie silencieuse", async () => {
    h.erreur = Object.assign(new Error("absent"), { code: "P2022" });
    const r = await passerGardes(new Date("2026-12-16T17:05:00.000Z"), db(), dep());
    expect(r).toEqual({ rappels: 0, reprises: 0 });
  });
});

describe("poserGarde et régime", () => {
  it("sans avenant accepté : jamais de régime, même interrupteur allumé", async () => {
    expect(await regimeDemande("a1", new Date(), db())).toBe(false);
    h.lignes = [ligne({ regime: null, gardeJusquAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      new Date("2026-12-16T09:30:00.000Z"),
      null,
      db(),
    );
    expect(r).toEqual({ statut: "hors_regime" });
    expect(h.lignes[0]!.regime).toBeNull();
  });

  it("interrupteur allumé : régime vrai seulement si l'avenant est accepté AVANT la réception", async () => {
    etat.allume = true;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", new Date("2026-12-16T09:30:00.000Z"), db())).toBe(true);
    expect(await regimeDemande("a1", new Date("2026-12-16T08:59:00.000Z"), db())).toBe(false);
    expect(await regimeDemande(null, new Date("2026-12-16T09:30:00.000Z"), db())).toBe(false);
  });

  it("interrupteur éteint : régime faux pour un apporteur réel, même avenant accepté", async () => {
    etat.allume = false;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(false);
    // Désigné par le réglage mais pas un essai : refusé.
    etat.recetteId = "a1";
    expect(await regimeDemande("a1", RECUE, db())).toBe(false);
  });

  it("interrupteur éteint : l'apporteur de recette (désigné ET essai) ayant accepté l'avenant entre dans le régime", async () => {
    etat.allume = false;
    etat.recetteId = "a1";
    etat.apporteurEmail = "recette@axion-ia.com";
    expect(await regimeDemande("a1", RECUE, db())).toBe(false); // avenant pas accepté
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(true);
    // Un autre apporteur, même essai : non (un seul désigné).
    expect(await regimeDemande("a2", RECUE, db())).toBe(false);
  });

  it("la requête de l'avenant filtre sur SA version (offre de priorité) ET sur le statut « accepte »", async () => {
    etat.allume = true;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(true);
    expect(VERSION_AVENANT_OFFRE_PRIORITE).toBe("offre-priorite-v1");
    expect(etat.avenantWhere[0]).toMatchObject({
      apporteurId: "a1",
      version: VERSION_AVENANT_OFFRE_PRIORITE,
      statut: "accepte",
    });
  });

  it("avenant E9a (« demandes-page-v1 ») accepté + interrupteur allumé : régime FAUX (autre contrat, art. 13.1)", async () => {
    etat.allume = true;
    etat.avenantVersion = "demandes-page-v1";
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(false);
  });

  it("interrupteur ÉTEINT + lecture de l'avenant en erreur (coupure base) : faux, sans exception", async () => {
    etat.allume = false;
    etat.avenantErreur = true;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    await expect(regimeDemande("a1", RECUE, db())).resolves.toBe(false);
    // Même pour l'apporteur de recette.
    etat.recetteId = "a1";
    etat.apporteurEmail = "recette@axion-ia.com";
    await expect(regimeDemande("a1", RECUE, db())).resolves.toBe(false);
  });

  it("interrupteur ALLUMÉ + lecture de l'avenant en erreur : faux, sans exception", async () => {
    etat.allume = true;
    etat.avenantErreur = true;
    await expect(regimeDemande("a1", RECUE, db())).resolves.toBe(false);
  });

  it("interrupteur éteint, apporteur réel : l'avenant n'est même pas lu (l'interrupteur d'abord)", async () => {
    etat.allume = false;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(false);
    expect(etat.avenantLectures).toBe(0);
  });

  it("interrupteur illisible : comme éteint pour un vrai apporteur (hors régime)", async () => {
    etat.interrupteurErreur = true;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(false);
  });

  it("interrupteur illisible : refus aussi pour l'apporteur de recette (échec fermé)", async () => {
    etat.interrupteurErreur = true;
    etat.recetteId = "a1";
    etat.apporteurEmail = "recette@axion-ia.com";
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    expect(await regimeDemande("a1", RECUE, db())).toBe(false);
    h.lignes = [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
    );
    expect(r).toEqual({ statut: "hors_regime" });
    expect(h.lignes[0]!.regime).toBeNull();
  });

  it("recette sans SIREN : hors_regime, rien d'écrit", async () => {
    etat.allume = false;
    etat.recetteId = "a1";
    etat.apporteurEmail = "recette@axion-ia.com";
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    h.lignes = [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: null },
      RECUE,
      null,
      db(),
    );
    expect(r).toEqual({ statut: "hors_regime" });
    expect(h.lignes[0]!.regime).toBeNull();
  });

  it("avenant accepté exactement à l'heure de réception : le régime vaut", async () => {
    etat.allume = true;
    etat.avenantAccepteAt = RECUE;
    expect(await regimeDemande("a1", RECUE, db())).toBe(true);
    expect(await regimeDemande("a1", new Date(RECUE.getTime() - 1), db())).toBe(false);
  });

  it("samedi : l'offre court jusqu'au lundi 11 h (Paris) dans poserGarde", async () => {
    etat.allume = true;
    etat.avenantAccepteAt = new Date("2026-12-01T09:00:00.000Z");
    h.lignes = PAS_GARDEE();
    const samedi = new Date("2026-12-19T10:00:00.000Z");
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      samedi,
      null,
      db(),
    );
    expect(r.statut).toBe("garde");
    expect(h.lignes[0]!.gardeJusquAt?.toISOString()).toBe("2026-12-21T10:00:00.000Z");
  });

  it("heure d'été (juillet) : 18 h Paris = 16 h UTC le jour même", async () => {
    etat.allume = true;
    etat.avenantAccepteAt = new Date("2026-06-01T09:00:00.000Z");
    h.lignes = PAS_GARDEE();
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      new Date("2026-07-15T08:30:00.000Z"), // 10 h 30 à Paris
      null,
      db(),
    );
    expect(r.statut).toBe("garde");
    expect(h.lignes[0]!.gardeJusquAt?.toISOString()).toBe("2026-07-15T16:00:00.000Z");
  });

  it("recette, interrupteur éteint : l'offre est posée (18 h le jour même) au lieu d'une reprise", async () => {
    etat.allume = false;
    etat.recetteId = "a1";
    etat.apporteurEmail = "recette@axion-ia.com";
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    h.lignes = [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
    );
    expect(r.statut).toBe("garde");
  });

  it("apporteur réel, interrupteur éteint : jamais d'offre posée", async () => {
    etat.allume = false;
    etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
    h.lignes = [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
    );
    expect(r.statut).toBe("hors_regime");
  });

  it("avant 9 h un jour ouvré : limite le lendemain 11 h (jour ouvré suivant, Paris)", async () => {
    etat.allume = true;
    etat.avenantAccepteAt = new Date("2026-12-16T05:00:00.000Z");
    h.lignes = [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      new Date("2026-12-16T07:30:00.000Z"), // 8 h 30 à Paris
      null,
      db(),
    );
    expect(r.statut).toBe("garde");
    if (r.statut === "garde") {
      expect(r.gardeJusquAt.toISOString()).toBe("2026-12-17T10:00:00.000Z"); // 11 h à Paris
    }
  });

  it("interrupteur éteint : hors régime, rien d'écrit", async () => {
    etat.allume = false;
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: null },
      new Date(),
      null,
      db(),
    );
    expect(r.statut).toBe("hors_regime");
  });
});

describe("libellés", () => {
  it("heure du jour, ou jour et heure", () => {
    const l = new Date("2026-12-17T10:00:00.000Z");
    expect(libelleLimite(l, new Date("2026-12-17T08:00:00.000Z"))).toBe("11 h 00");
    expect(libelleLimite(l, new Date("2026-12-16T15:00:00.000Z"))).toBe(
      "jeudi 17 décembre à 11 h 00",
    );
  });

  it("demi-journées fermées : seules les dates bien formées", async () => {
    const base = {
      siteSetting: {
        findUnique: async () => ({
          value: { demiJourneesFermees: ["2026-12-24", "pas une date", 3, "2026-12-31"] },
        }),
      },
    } as unknown as Parameters<typeof lireDemiJourneesFermees>[0];
    expect(await lireDemiJourneesFermees(base)).toEqual(["2026-12-24", "2026-12-31"]);
  });
});

const OUI = async () => true;
const RECUE = new Date("2026-12-16T09:30:00.000Z");
const PAS_GARDEE = () => [ligne({ regime: null, gardeJusquAt: null, promesseClientAt: null })];

describe("correction 2 : doublons bornés, avec échéance, SIREN sinon empreinte", () => {
  it("la recherche d'un doublon est BORNÉE : garde en cours ou réservation de moins de 60 jours", async () => {
    h.lignes = PAS_GARDEE();
    await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    const w = etat.demandesFirstWhere[0] as { OR: Array<Record<string, { gt: Date }>> };
    expect(w.OR[0]!.gardeJusquAt!.gt.getTime()).toBe(RECUE.getTime());
    expect(w.OR[1]!.rappelPersonneAt!.gt.getTime()).toBe(RECUE.getTime() - 60 * 86_400_000);
    // La BORNE porte sur le OU (« promesseClientAt not null » filtre l'origine, il ne débride rien).
    expect(JSON.stringify(w.OR)).not.toContain('"not":null');
  });

  it("un doublon reçoit sa PROPRE échéance (sinon personne ne le reprend jamais)", async () => {
    h.lignes = PAS_GARDEE();
    etat.dejaFirst = { id: "d0" };
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r).toEqual({ statut: "doublon" });
    expect(h.lignes[0]!.regime).toBe("garde_v3");
    expect(h.lignes[0]!.gardeJusquAt).toBeInstanceOf(Date);
    expect(h.lignes[0]!.gardeJusquAt!.getTime()).toBeGreaterThan(RECUE.getTime());
  });

  it("un doublon se ferme à l'heure limite de l'offre d'origine quand elle court encore", async () => {
    h.lignes = PAS_GARDEE();
    // Reçu à 16 h 30 (Paris) : sa PROPRE limite serait le lendemain 11 h ; l'origine finit à 18 h le jour même.
    const recueSoir = new Date("2026-12-16T15:30:00.000Z");
    const origine = new Date("2026-12-16T17:00:00.000Z");
    etat.dejaFirst = { id: "d0", gardeJusquAt: origine } as never;
    await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      recueSoir,
      null,
      db(),
      OUI,
    );
    expect(h.lignes[0]!.gardeJusquAt).toEqual(origine);
    expect(h.lignes[0]!.gardeJusquAt).not.toEqual(new Date("2026-12-17T10:00:00.000Z"));
  });

  it("l'origine d'un doublon est DÉTERMINISTE : une vraie offre (promesse posée), l'heure limite la plus lointaine", async () => {
    h.lignes = PAS_GARDEE();
    await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(etat.demandesFirstWhere[0]).toMatchObject({ promesseClientAt: { not: null } });
    expect(etat.demandesFirstOrdre[0]).toEqual([
      { gardeJusquAt: { sort: "desc", nulls: "last" } },
      { id: "asc" },
    ]);
  });

  it("suit un doublon de la réception à l'échéance : aucun rappel, aucun e-mail", async () => {
    h.lignes = PAS_GARDEE();
    etat.dejaFirst = { id: "d0" };
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r).toEqual({ statut: "doublon" });
    const limite = h.lignes[0]!.gardeJusquAt!;
    expect(h.lignes[0]!.promesseClientAt).toBeNull();

    // Une heure avant l'échéance : le rappel avec boutons ne part pas.
    const d = dep();
    const avant = await passerGardes(new Date(limite.getTime() - 30 * 60_000), db(), d);
    expect(avant).toEqual({ rappels: 0, reprises: 0 });
    expect(h.lignes[0]!.rappelGardeEnvoyeAt).toBeNull();
    expect(d.envoyer).not.toHaveBeenCalled();

    // À l'échéance : fermé avec l'offre d'origine, SANS prise en charge, SANS alerte, sans e-mail.
    etat.dejaFirst = { id: "d0" };
    const apres = await passerGardes(new Date(limite.getTime() + 5 * 60_000), db(), d);
    expect(apres.rappels).toBe(0);
    expect(apres.reprises).toBe(0);
    expect(h.lignes[0]!.repriseAt?.getTime()).toBe(limite.getTime());
    expect(h.lignes[0]!.repriseMotif).toBe("garde_doublon_clos");
    expect(d.priseEnCharge).not.toHaveBeenCalled();
    expect(d.alerter).not.toHaveBeenCalled();
    expect(d.envoyer).not.toHaveBeenCalled();
  });

  // Verdict n° 2, B1 : aucune offre sans SIREN (rien ne créerait la réservation promise après une acceptation).
  it("B1 : sans SIREN, AUCUNE offre n'est posée (hors_regime, rien d'écrit), avec ou sans doublon ni empreinte", async () => {
    for (const empreinte of [null, "h".repeat(64)]) {
      for (const siren of [null, ""]) {
        h.lignes = PAS_GARDEE();
        etat.dejaFirst = { id: "d0" };
        const avant = JSON.stringify(h.lignes);
        const r = await poserGarde(
          { id: "d1", memberId: "m1", apporteurId: "a1", siren },
          RECUE,
          empreinte,
          db(),
          OUI,
        );
        expect(r).toEqual({ statut: "hors_regime" });
        expect(JSON.stringify(h.lignes)).toBe(avant);
        expect(h.lignes[0]!.regime).toBeNull();
        expect(h.lignes[0]!.gardeJusquAt).toBeNull();
      }
    }
  });

  it("B1 : avec SIREN, l'offre est bien posée (le garde-fou ne ferme pas tout)", async () => {
    h.lignes = PAS_GARDEE();
    const r = await poserGarde(
      { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" },
      RECUE,
      null,
      db(),
      OUI,
    );
    expect(r.statut).toBe("garde");
  });
});

describe("C3 : l'interrupteur éteint ou illisible n'ouvre jamais le régime pour un vrai apporteur", () => {
  const LIGNE = { id: "d1", memberId: "m1", apporteurId: "a1", siren: "123456789" };

  for (const [nom, regler] of [
    ["éteint", () => (etat.allume = false)],
    ["illisible", () => (etat.interrupteurErreur = true)],
  ] as const) {
    it(`interrupteur ${nom} : hors_regime, rien d'écrit (une seule décision)`, async () => {
      regler();
      etat.avenantAccepteAt = new Date("2026-12-16T09:00:00.000Z");
      h.lignes = PAS_GARDEE();
      const avant = JSON.stringify(h.lignes);
      const r = await poserGarde(LIGNE, RECUE, null, db());
      expect(r).toEqual({ statut: "hors_regime" });
      expect(JSON.stringify(h.lignes)).toBe(avant);
    });
  }

  it("hors régime, l'interrupteur (éteint ou illisible) ne change rien : hors_regime, rien d'écrit", async () => {
    etat.interrupteurErreur = true;
    h.lignes = PAS_GARDEE();
    const avant = JSON.stringify(h.lignes);
    const r = await poserGarde(LIGNE, RECUE, null, db(), async () => false);
    expect(r).toEqual({ statut: "hors_regime" });
    expect(JSON.stringify(h.lignes)).toBe(avant);
  });

  it("une ligne née AVEC son régime (écrit à la création) reçoit quand même son offre", async () => {
    h.lignes = [ligne({ gardeJusquAt: null, promesseClientAt: null })];
    const r = await poserGarde(LIGNE, RECUE, null, db(), OUI);
    expect(r.statut).toBe("garde");
    expect(h.lignes[0]!.gardeJusquAt).not.toBeNull();
  });

  it("`non_ecrit` : la ligne née sous régime sans offre est reprise par la Société après 10 min, datée de la réception, avec alerte", async () => {
    const creeAt = new Date("2026-12-16T09:30:00.000Z");
    h.lignes = [ligne({ gardeJusquAt: null, promesseClientAt: null, creeAt })];
    const d = dep();
    const apres = new Date(creeAt.getTime() + 11 * 60_000);
    const r = await passerGardes(apres, db(), d);
    expect(r.reprises).toBe(1);
    expect(h.lignes[0]).toMatchObject({ repriseAt: creeAt, reprisePar: "systeme" });
    expect(d.alerter).toHaveBeenCalledTimes(1);
    // Idempotent.
    expect((await passerGardes(apres, db(), d)).reprises).toBe(0);
  });

  it("avant 10 minutes, la ligne sans offre n'est pas touchée (la pose suit la création)", async () => {
    const creeAt = new Date("2026-12-16T09:30:00.000Z");
    h.lignes = [ligne({ gardeJusquAt: null, promesseClientAt: null, creeAt })];
    const r = await passerGardes(new Date(creeAt.getTime() + 5 * 60_000), db(), dep());
    expect(r.reprises).toBe(0);
    expect(h.lignes[0]!.repriseAt).toBeNull();
  });

  it("une ligne avec offre, ou acceptée, n'est jamais prise pour une orpheline", async () => {
    const creeAt = new Date("2026-12-16T09:30:00.000Z");
    h.lignes = [
      ligne({ id: "a", gardeJusquAt: new Date("2026-12-16T17:00:00.000Z"), creeAt }),
      ligne({ id: "b", gardeJusquAt: null, rappelPersonneAt: creeAt, creeAt }),
    ];
    const r = await passerGardes(new Date(creeAt.getTime() + 9 * 3_600_000), db(), dep());
    expect(h.lignes.find((l) => l.id === "b")!.repriseAt).toBeNull();
    expect(r.reprises).toBe(1); // « a » : offre échue à 17 h, c'est la caducité normale, pas l'orpheline
  });
});
