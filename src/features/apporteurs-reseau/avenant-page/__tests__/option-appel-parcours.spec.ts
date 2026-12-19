/**
 * Avenant « option d'appel » : proposition (console), acceptation (espace), notification, renvoi et fin.
 * Table `team_page_avenants` simulée EN MÉMOIRE avec son index unique partiel (une ligne active par apporteur).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  id: string;
  apporteurId: string;
  version: string;
  texte: string;
  texteSha256: string;
  statut: string;
  proposeAt: Date;
  accepteAt: Date | null;
  declineAt: Date | null;
  retireAt: Date | null;
  preuve: unknown;
  pdfCle: string | null;
};

const m = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  journal: [] as { jobId: string; template: string; status: string; sentAt: Date | null }[],
  apporteur: null as Record<string, unknown> | null,
  interrupteur: vi.fn(),
  resiliation: vi.fn(),
  retrait: vi.fn(),
  avenantEnregistre: vi.fn(),
  dossier: vi.fn(),
  dossierParLien: vi.fn(),
  envoyer: vi.fn(),
  emprunt: vi.fn(),
  executeRaw: vi.fn(),
  courseAuProchainUpdate: false,
}));

function correspond(l: Ligne, w: Record<string, unknown>): boolean {
  for (const [k, v] of Object.entries(w)) {
    const val = (l as unknown as Record<string, unknown>)[k];
    if (v && typeof v === "object" && "in" in (v as object)) {
      if (!(v as { in: unknown[] }).in.includes(val)) return false;
    } else if (val !== v) return false;
  }
  return true;
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn(async () => m.apporteur),
    },
    teamPageAvenant: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const l = m.lignes
          .filter((x) => correspond(x, where))
          .sort((a, b) => b.proposeAt.getTime() - a.proposeAt.getTime());
        return l[0] ?? null;
      }),
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) =>
          m.lignes.find((x) => x.id === where.id) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Partial<Ligne> }) => {
        if (
          m.lignes.some(
            (x) => x.apporteurId === data.apporteurId && ["propose", "accepte"].includes(x.statut),
          )
        ) {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        const l = {
          id: `ligne-${m.lignes.length + 1}`,
          accepteAt: null,
          declineAt: null,
          retireAt: null,
          preuve: null,
          pdfCle: null,
          proposeAt: new Date(),
          ...data,
        } as Ligne;
        m.lignes.push(l);
        return { id: l.id };
      }),
      updateMany: vi.fn(
        async ({ where, data }: { where: Record<string, unknown>; data: Partial<Ligne> }) => {
          if (m.courseAuProchainUpdate) {
            // Un autre clic est passé juste avant : la ligne est déjà acceptée.
            m.courseAuProchainUpdate = false;
            const l = m.lignes.find((x) => x.id === where.id)!;
            l.statut = "accepte";
            l.accepteAt = new Date();
            return { count: 0 };
          }
          const l = m.lignes.filter((x) => correspond(x, where));
          for (const x of l) Object.assign(x, data);
          return { count: l.length };
        },
      ),
    },
    emailLog: {
      findFirst: vi.fn(async ({ where }: { where: { jobId: { startsWith: string } } }) => {
        const r = m.journal
          .filter((j) => j.jobId.startsWith(where.jobId.startsWith) && j.status === "sent")
          .sort((a, b) => a.sentAt!.getTime() - b.sentAt!.getTime());
        return r[0] ? { sentAt: r[0].sentAt } : null;
      }),
      findMany: vi.fn(async ({ where }: { where: { jobId: { startsWith: string } } }) =>
        m.journal.filter((j) => j.jobId.startsWith(where.jobId.startsWith)),
      ),
    },
    $executeRaw: m.executeRaw,
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    avenantAppel: "equipe.avenant_appel",
    fenetreDeclarationPage: "equipe.fenetre_declaration_page",
  },
  interrupteurEquipeActif: m.interrupteur,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("../../resiliation", () => ({ lireResiliationEnCours: m.resiliation }));
vi.mock("../../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../../avenant/depot", () => ({ lireAvenantEnregistre: m.avenantEnregistre }));
vi.mock("../../donnees", () => ({ lireDossier: m.dossier, lireDossierParLien: m.dossierParLien }));
vi.mock("../../envois", () => ({ envoyer: m.envoyer }));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../../emprunt/verification", () => ({ signatureInterditeEnEmprunt: m.emprunt }));
vi.mock("../proposition", () => ({
  identiteDeLaSociete: () => "société par actions simplifiée (identité de la Société)",
}));

import { deciderAvenantAppel } from "../acceptation-appel";
import {
  MESSAGES_AVENANT_APPEL,
  enregistrerFinAvenantAppel,
  proposerAvenantAppel,
  renvoyerConfirmationAvenantAppel,
} from "../proposition-appel";
import { CASES_AVENANT_APPEL, sha256TexteAppel } from "../texte-option-appel";
import { JETON_EMPRUNT } from "../../emprunt/jeton-emprunt";

const ID = "11111111-1111-4111-8111-111111111111";
const MAINTENANT = new Date("2026-12-10T10:00:00Z");
const TOUTES = CASES_AVENANT_APPEL.map((c) => c.cle);

function dossier(extra: Record<string, unknown> = {}) {
  return {
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Camille",
    nom: "Essai",
    statutJuridique: "entrepreneur_individuel",
    siren: "123456782",
    siret: null,
    adresse: "1 rue de l'Essai, 69000 Lyon",
    denomination: null,
    contratSigneSha256: "c".repeat(64),
    ...extra,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.lignes = [];
  m.journal = [];
  m.courseAuProchainUpdate = false;
  m.apporteur = {
    id: ID,
    statut: "signe",
    siren: "123456782",
    signatureApporteur: { version: "2.9" },
    signeParSocieteAt: new Date("2026-11-01T10:00:00Z"),
    prenom: "Camille",
    email: "camille@example.test",
    resilieAt: null,
  };
  m.interrupteur.mockResolvedValue(true);
  m.resiliation.mockResolvedValue(null);
  m.retrait.mockResolvedValue(null);
  m.avenantEnregistre.mockResolvedValue(null);
  m.dossier.mockResolvedValue(dossier());
  m.dossierParLien.mockResolvedValue(dossier());
  m.envoyer.mockResolvedValue("envoye");
  m.emprunt.mockResolvedValue(true);
  m.executeRaw.mockResolvedValue(1);
});

function ligneV1(statut: string): Ligne {
  return {
    id: "v1",
    apporteurId: ID,
    version: "demandes-page-v1",
    texte: "t",
    texteSha256: "x",
    statut,
    proposeAt: new Date("2026-11-20"),
    accepteAt: statut === "accepte" ? new Date("2026-11-21") : null,
    declineAt: null,
    retireAt: null,
    preuve: null,
    pdfCle: null,
  };
}

describe("proposer (console)", () => {
  it("interrupteur éteint : refus, rien n'est écrit", async () => {
    m.interrupteur.mockResolvedValue(false);
    const r = await proposerAvenantAppel(ID, MAINTENANT);
    expect(r).toEqual({ ok: false, message: MESSAGES_AVENANT_APPEL.eteint });
    expect(m.lignes).toHaveLength(0);
  });

  it("demandes-page-v1 proposé : retirer d'abord ; accepté : traité à la main", async () => {
    m.lignes.push(ligneV1("propose"));
    expect((await proposerAvenantAppel(ID, MAINTENANT)).message).toBe(
      MESSAGES_AVENANT_APPEL.v1Propose,
    );
    m.lignes = [ligneV1("accepte")];
    expect((await proposerAvenantAppel(ID, MAINTENANT)).message).toBe(
      MESSAGES_AVENANT_APPEL.v1Accepte,
    );
    expect(m.lignes).toHaveLength(1);
  });

  it.each([
    ["2.10", false],
    ["2.6", false],
    ["2.8", true],
    ["2.11", true],
  ])("contrat signé en %s : proposé = %s", async (v, ok) => {
    m.apporteur!.signatureApporteur = { version: v };
    const r = await proposerAvenantAppel(ID, MAINTENANT);
    expect(r.ok).toBe(ok);
    if (ok) {
      const l = m.lignes[0]!;
      expect(l.version).toBe("option-appel-v1");
      expect(l.statut).toBe("propose");
      expect(l.texte).toContain(`en version ${v}, conclu le 1 novembre 2026`);
      expect(l.texteSha256).toBe(sha256TexteAppel(l.texte));
      expect(l.texte).toContain("{{APPORTEUR_SIGNATAIRE}}");
    }
  });

  it("SIREN absent, retrait, résiliation en cours : non éligible", async () => {
    m.apporteur!.siren = null;
    expect((await proposerAvenantAppel(ID, MAINTENANT)).ok).toBe(false);
    m.apporteur!.siren = "123456782";
    m.retrait.mockResolvedValueOnce(new Date());
    expect((await proposerAvenantAppel(ID, MAINTENANT)).ok).toBe(false);
    m.resiliation.mockResolvedValueOnce({ effetLe: "x" });
    expect((await proposerAvenantAppel(ID, MAINTENANT)).ok).toBe(false);
    expect(m.lignes).toHaveLength(0);
  });

  it("société : dénomination et représentant ; dossier incomplet : rien n'est écrit", async () => {
    m.dossier.mockResolvedValueOnce(
      dossier({ statutJuridique: "sas", denomination: "ESSAI CONSEIL" }),
    );
    expect((await proposerAvenantAppel(ID, MAINTENANT)).ok).toBe(true);
    expect(m.lignes[0]!.texte).toContain(
      "ESSAI CONSEIL, SAS, SIREN 123 456 782, dont le siège est 1 rue de l'Essai, 69000 Lyon, représentée par Camille ESSAI, ci-après",
    );
    m.lignes = [];
    m.dossier.mockResolvedValueOnce(dossier({ adresse: null }));
    expect((await proposerAvenantAppel(ID, MAINTENANT)).message).toBe(
      MESSAGES_AVENANT_APPEL.dossierIncomplet,
    );
    expect(m.lignes).toHaveLength(0);
  });
});

async function proposee(): Promise<Ligne> {
  await proposerAvenantAppel(ID, new Date("2026-12-09T10:00:00Z"));
  return m.lignes[0]!;
}

function decider(extra: Partial<Parameters<typeof deciderAvenantAppel>[0]> = {}) {
  const l = m.lignes.find((x) => x.version === "option-appel-v1")!;
  return deciderAvenantAppel({
    apporteurId: ID,
    jeton: "jeton-essai",
    decision: "accepte",
    cases: TOUTES,
    ipHash: "ip-hachee",
    userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile",
    empreinteLue: l.texteSha256,
    maintenant: MAINTENANT,
    ...extra,
  });
}

describe("accepter (espace)", () => {
  it("« Voir en tant que » : refus, rien n'est écrit", async () => {
    await proposee();
    const r = await decider({ jeton: JETON_EMPRUNT });
    expect(r.ok).toBe(false);
    expect(m.lignes[0]!.statut).toBe("propose");
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("une seule case cochée : refus", async () => {
    await proposee();
    const r = await decider({ cases: [TOUTES[0]!] });
    expect(r).toMatchObject({ ok: false, message: "Cochez les deux cases avant d'accepter." });
    expect(m.lignes[0]!.statut).toBe("propose");
  });

  it("empreinte du texte lu différente : refus", async () => {
    await proposee();
    const r = await decider({ empreinteLue: "0".repeat(64) });
    expect(r.ok).toBe(false);
    expect(m.lignes[0]!.statut).toBe("propose");
  });

  it("interrupteur éteint : aucune acceptation", async () => {
    await proposee();
    m.interrupteur.mockResolvedValue(false);
    expect((await decider()).ok).toBe(false);
    expect(m.lignes[0]!.statut).toBe("propose");
  });

  it("accepte : preuve complète, PUIS la notification avec la copie du texte accepté", async () => {
    const l = await proposee();
    const r = await decider();
    expect(r).toEqual({ ok: true, statut: "accepte" });
    const p = l.preuve as Record<string, unknown>;
    expect(p.cases).toEqual(TOUTES);
    expect(p.ipHash).toBe("ip-hachee");
    expect(p.navigateur).toMatch(/Chrome/);
    expect(p.accepteAt).toBe(MAINTENANT.toISOString());
    expect(p.texteSha256).toBe(l.texteSha256);
    expect(p.version).toBe("option-appel-v1");
    expect(p).not.toHaveProperty("notifieAt");
    const rempli = p.texteRempli as string;
    expect(rempli).not.toContain("{{");
    expect(rempli).toContain("Accepté en ligne par Camille ESSAI, le 10 décembre 2026 à 11 h 00");
    expect(rempli).toContain(`Empreinte du texte accepté : ${l.texteSha256}.`);
    expect(p.texteRempliSha256).toBe(sha256TexteAppel(rempli));
    expect(m.envoyer).toHaveBeenCalledTimes(1);
    const envoi = m.envoyer.mock.calls[0]![0];
    expect(envoi.gabarit).toBe("apporteur-avenant-enregistre");
    expect(envoi.jobId).toBe(`avenant-appel-notif-${l.id}-1`);
    expect(envoi.payload).toMatchObject({ avenant: "option-appel-v1", texteAvenant: rempli });
  });

  it("deux clics simultanés : un seul écrit, une seule notification", async () => {
    await proposee();
    m.courseAuProchainUpdate = true;
    const r = await decider();
    expect(r).toEqual({ ok: true, statut: "accepte" });
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("refuser : aucune case demandée, aucune notification", async () => {
    await proposee();
    const r = await decider({ decision: "decline", cases: [] });
    expect(r).toEqual({ ok: true, statut: "decline" });
    expect(m.lignes[0]!.statut).toBe("decline");
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});

describe("renvoyer la confirmation, fin demandée", () => {
  it("renvoi : refusé si un envoi a réussi, permis si l'envoi a échoué", async () => {
    const l = await proposee();
    await decider();
    m.envoyer.mockClear();
    m.journal.push({
      jobId: `avenant-appel-notif-${l.id}-1`,
      template: "apporteur-avenant-enregistre",
      status: "failed",
      sentAt: null,
    });
    const r = await renvoyerConfirmationAvenantAppel(ID, MAINTENANT);
    expect(r.ok).toBe(true);
    expect(m.envoyer.mock.calls[0]![0].jobId).toBe(
      `avenant-appel-notif-${l.id}-${MAINTENANT.getTime()}`,
    );
    m.journal.push({
      jobId: `avenant-appel-notif-${l.id}-2`,
      template: "apporteur-avenant-enregistre",
      status: "sent",
      sentAt: new Date("2026-12-10T10:01:00Z"),
    });
    expect((await renvoyerConfirmationAvenantAppel(ID, MAINTENANT)).message).toBe(
      MESSAGES_AVENANT_APPEL.dejaNotifie,
    );
  });

  it("fin : initiative et motif exigés ; la Société : trente jours de préavis", async () => {
    await proposee();
    await decider();
    expect((await enregistrerFinAvenantAppel(ID, { initiative: "x", motif: "m" })).ok).toBe(false);
    expect(
      (await enregistrerFinAvenantAppel(ID, { initiative: "apporteur", motif: "  " })).ok,
    ).toBe(false);
    expect(m.executeRaw).not.toHaveBeenCalled();
    const r = await enregistrerFinAvenantAppel(
      ID,
      { initiative: "societe", motif: "arrêt général" },
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    const valeurs = m.executeRaw.mock.calls[0]!.slice(1) as unknown[];
    const fin = valeurs.find((v) => v instanceof Date) as Date;
    expect(fin.getTime() - MAINTENANT.getTime()).toBe(30 * 86_400_000);
  });

  it("fin d'une ligne non acceptée : refus", async () => {
    await proposee();
    const r = await enregistrerFinAvenantAppel(ID, { initiative: "apporteur", motif: "m" });
    expect(r).toEqual({ ok: false, message: MESSAGES_AVENANT_APPEL.rienAFinir });
  });
});
