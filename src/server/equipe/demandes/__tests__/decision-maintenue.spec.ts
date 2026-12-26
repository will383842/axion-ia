/**
 * @vitest-environment node
 * Décision « maintenu » (A10b) non envoyée : une trace propre, un rejeu borné, jamais de doublon.
 * La base est une petite mémoire : traces, journal des e-mails et corbeille y sont relus à chaque passage.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const DEMANDE = "00000000-0000-4000-8000-000000000001";
const LIGNE = "00000000-0000-4000-8000-000000000002";
const GABARIT = "demande-appel-decision-declaration";
const JOB = `demande-appel-decision-${LIGNE}`;
const MINUTE = 60_000;

interface Trace {
  id: string;
  memberId: string | null;
  action: string;
  details: Record<string, unknown>;
  createdAt: Date;
}

const h = vi.hoisted(() => ({
  allume: true,
  issue: "mis-en-file" as string,
  leve: false,
  appels: [] as unknown[][],
  traces: [] as unknown[],
  maintenant: new Date(0),
  fichePresente: true,
  journal: [] as { jobId: string; template: string; status: string; error: string | null }[],
  corbeille: [] as string[],
  journalMuet: false,
  ecritureMuette: false,
  ligne: null as null | { controle: string; controleAt: Date | null },
  alerter: vi.fn(async () => "envoye"),
  verrous: 0,
}));
const traces = h.traces as Trace[];

vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({ alerterUrgent: h.alerter }));
vi.mock("@/server/queue/queues", () => ({ emailsQueue: null, enqueueEmail: vi.fn() }));
vi.mock("../emetteurs-appel", async (original) => ({
  ...(await original<typeof import("../emetteurs-appel")>()),
  emailsSuiviAllumes: async () => h.allume,
  emettreDecisionDeclaration: async (...a: unknown[]) => {
    h.appels.push(a);
    if (h.leve) throw new Error("base muette");
    if (h.issue === "mis-en-file") {
      h.journal.push({
        jobId: `demande-appel-decision-${a[0]}`,
        template: "demande-appel-decision-declaration",
        status: "queued",
        error: null,
      });
    }
    return h.issue;
  },
}));

type Filtre = { path: string[]; equals: unknown };
type Ou = {
  action?: string;
  createdAt?: { gte?: Date; lte?: Date };
  details?: Filtre;
  AND?: { details: Filtre }[];
};
const garde = (t: Trace, w: Ou): boolean =>
  (!w.action || t.action === w.action) &&
  (!w.createdAt?.gte || t.createdAt >= w.createdAt.gte) &&
  (!w.createdAt?.lte || t.createdAt <= w.createdAt.lte) &&
  [...(w.details ? [w.details] : []), ...(w.AND ?? []).map((x) => x.details)].every(
    (d) => t.details[d.path[0]!] === d.equals,
  );

vi.mock("@/lib/prisma", () => {
  const db = {
    $executeRaw: async () => {
      h.verrous += 1;
      return 1;
    },
    teamMemberDemande: {
      findFirst: async () => ({ id: DEMANDE, memberId: "m1" }),
    },
    teamMemberDemandeAppel: { findUnique: async () => h.ligne },
    teamMemberEvent: {
      create: async ({ data }: { data: Omit<Trace, "id" | "createdAt"> }) => {
        if (h.ecritureMuette) throw new Error("base muette");
        if (data.memberId && !h.fichePresente) {
          throw Object.assign(new Error("clé étrangère"), { code: "P2003" });
        }
        traces.push({ ...data, id: String(traces.length), createdAt: h.maintenant });
        return {};
      },
      findMany: async ({ where }: { where: Ou }) =>
        traces.filter((t) => garde(t, where)).sort((a, b) => +b.createdAt - +a.createdAt),
    },
    emailLog: {
      findMany: async ({ where }: { where: { jobId: string } }) => {
        if (h.journalMuet) throw new Error("base muette");
        return h.journal.filter((l) => l.jobId === where.jobId);
      },
    },
    emailOutbox: {
      findFirst: async ({ where }: { where: { jobId: { in: string[] } } }) =>
        h.corbeille.some((j) => where.jobId.in.includes(j)) ? { id: "o1" } : null,
    },
  };
  return { prisma: { ...db, $transaction: async (f: (tx: unknown) => unknown) => f(db) } };
});

import { MOTIF_MISE_EN_FILE } from "@/server/email/email-log";
import { DECISION_MAINTENUE_MOTIF, DECISION_MAINTENUE_TEXTE } from "../decision-maintenue-pur";
import {
  DELAIS_REJEU_MS,
  envoyerDecisionMaintenue,
  rejouerDecisionsMaintenues,
} from "../decision-maintenue";

const T0 = new Date("2026-12-22T10:00:00Z");
const apres = (min: number): Date => (h.maintenant = new Date(T0.getTime() + min * MINUTE));
const nonParties = () => traces.filter((t) => t.action === "demande.email_non_parti");
const e = { demandeId: DEMANDE, ligneId: LIGNE };

/** Une clôture dont l'e-mail n'est pas parti, à T0. */
async function cloreSansEnvoi() {
  h.issue = "indisponible";
  await envoyerDecisionMaintenue(e);
  h.appels.length = 0;
}

beforeEach(() => {
  h.allume = true;
  h.issue = "mis-en-file";
  h.leve = false;
  h.appels.length = 0;
  traces.length = 0;
  h.maintenant = T0;
  h.fichePresente = true;
  h.journal.length = 0;
  h.corbeille.length = 0;
  h.journalMuet = false;
  h.ecritureMuette = false;
  h.ligne = { controle: "coherent", controleAt: T0 };
  h.verrous = 0;
  h.alerter.mockClear();
});

describe("à la clôture : la trace", () => {
  it("« indisponible » laisse UNE trace (identifiants et codes seulement) et prévient l'équipe", async () => {
    h.issue = "indisponible";
    await envoyerDecisionMaintenue(e);
    expect(h.appels).toEqual([[LIGNE, DECISION_MAINTENUE_TEXTE, DECISION_MAINTENUE_MOTIF]]);
    expect(nonParties()).toHaveLength(1);
    expect(nonParties()[0]!.details).toEqual({
      demandeId: DEMANDE,
      gabarit: GABARIT,
      resultat: "indisponible",
      appelId: LIGNE,
    });
    expect(h.alerter).toHaveBeenCalledTimes(1);
  });

  it("une erreur de l'émetteur est tracée « echec » et ne remonte pas", async () => {
    h.leve = true;
    await expect(envoyerDecisionMaintenue(e)).resolves.toBe("echec");
    expect(nonParties()[0]!.details).toMatchObject({ resultat: "echec", appelId: LIGNE });
  });

  it("fiche retirée depuis : la trace est gardée, sans rattachement", async () => {
    h.fichePresente = false;
    await cloreSansEnvoi();
    expect(nonParties()).toHaveLength(1);
    expect(nonParties()[0]!.memberId).toBeNull();
  });

  it.each(["mis-en-file", "retenu", "ignore"])("« %s » : aucune trace", async (issue) => {
    h.issue = issue;
    await envoyerDecisionMaintenue(e);
    expect(traces).toEqual([]);
    expect(h.alerter).not.toHaveBeenCalled();
  });
});

describe("rejeu", () => {
  it("rejoue une décision tracée, une seule fois, quel que soit le nombre de passages", async () => {
    await cloreSansEnvoi();
    h.issue = "mis-en-file";
    expect((await rejouerDecisionsMaintenues(apres(5))).rejouees).toBe(0); // trop tôt
    expect((await rejouerDecisionsMaintenues(apres(11))).rejouees).toBe(1);
    expect(h.appels).toEqual([[LIGNE, DECISION_MAINTENUE_TEXTE, DECISION_MAINTENUE_MOTIF]]);
    expect(h.verrous).toBeGreaterThan(0);
    for (const m of [16, 200, 2000]) await rejouerDecisionsMaintenues(apres(m));
    expect(h.appels).toHaveLength(1);
  });

  it("interrupteur éteint : rien n'est lu, écrit ni envoyé", async () => {
    await cloreSansEnvoi();
    h.allume = false;
    const avant = traces.length;
    expect(await rejouerDecisionsMaintenues(apres(60))).toEqual({
      rejouees: 0,
      abandons: 0,
      echecs: [],
    });
    expect(h.appels).toEqual([]);
    expect(traces).toHaveLength(avant);
  });

  it("déjà au journal ou en corbeille : aucun envoi", async () => {
    await cloreSansEnvoi();
    h.issue = "mis-en-file";
    h.corbeille.push(JOB);
    await rejouerDecisionsMaintenues(apres(11));
    h.corbeille.length = 0;
    // Échec chez le worker (relais) : l'issue est incertaine, on ne renvoie pas.
    h.journal.push({ jobId: JOB, template: GABARIT, status: "failed", error: "relais" });
    await rejouerDecisionsMaintenues(apres(12));
    expect(h.appels).toEqual([]);
  });

  it("mise en file refusée au journal : l'e-mail n'est jamais parti, il est rejoué", async () => {
    await cloreSansEnvoi();
    h.issue = "mis-en-file";
    h.journal.push({ jobId: JOB, template: GABARIT, status: "failed", error: MOTIF_MISE_EN_FILE });
    expect((await rejouerDecisionsMaintenues(apres(11))).rejouees).toBe(1);
  });

  it("journal muet, ou essai impossible à écrire : rien ne part, l'erreur est rendue", async () => {
    await cloreSansEnvoi();
    h.issue = "mis-en-file";
    h.journalMuet = true;
    expect((await rejouerDecisionsMaintenues(apres(11))).echecs).toHaveLength(1);
    h.journalMuet = false;
    h.ecritureMuette = true;
    expect((await rejouerDecisionsMaintenues(apres(12))).echecs).toHaveLength(1);
    expect(h.appels).toEqual([]);
  });

  it("la ligne n'est plus « maintenue », ou n'existe plus : rien ne part", async () => {
    await cloreSansEnvoi();
    h.issue = "mis-en-file";
    h.ligne = { controle: "non_retenue", controleAt: T0 };
    await rejouerDecisionsMaintenues(apres(11));
    h.ligne = null;
    await rejouerDecisionsMaintenues(apres(12));
    expect(h.appels).toEqual([]);
  });

  it("panne qui dure : essais bornés et espacés, un seul abandon signalé", async () => {
    await cloreSansEnvoi();
    let abandons = 0;
    const erreurs: string[] = [];
    for (let m = 5; m < 3 * 24 * 60; m += 5) {
      const r = await rejouerDecisionsMaintenues(apres(m));
      abandons += r.abandons;
      erreurs.push(...r.echecs.map((x) => x.name));
    }
    expect(h.appels).toHaveLength(DELAIS_REJEU_MS.length);
    expect(abandons).toBe(1);
    expect(erreurs).toEqual(["EmailAppelNonParti"]);
    expect(nonParties()).toHaveLength(1); // le rejeu n'empile pas de nouvelles traces d'échec
    expect(traces.filter((t) => t.action === "demande.email_rattrape_abandon")).toHaveLength(1);
  });

  it("deux traces pour la même ligne (double clic, deux passages) : un seul envoi", async () => {
    await cloreSansEnvoi();
    await cloreSansEnvoi();
    h.issue = "mis-en-file";
    await rejouerDecisionsMaintenues(apres(11));
    expect(h.appels).toHaveLength(1);
  });

  it("les traces d'autres e-mails d'appel ne sont pas rejouées ici", async () => {
    traces.push({
      id: "x",
      memberId: "m1",
      action: "demande.email_non_parti",
      details: { demandeId: DEMANDE, gabarit: "demande-appel-offre", resultat: "indisponible" },
      createdAt: T0,
    });
    await rejouerDecisionsMaintenues(apres(11));
    expect(h.appels).toEqual([]);
  });

  it("opposition ou fiche retirée au rejeu : un essai, puis plus rien, sans signalement", async () => {
    await cloreSansEnvoi();
    h.issue = "retenu";
    for (const m of [11, 200, 900, 2000]) {
      expect(await rejouerDecisionsMaintenues(apres(m))).toEqual({
        rejouees: 0,
        abandons: 0,
        echecs: [],
      });
    }
    expect(h.appels).toHaveLength(1);
  });
});
