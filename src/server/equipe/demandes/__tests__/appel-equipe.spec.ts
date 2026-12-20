/**
 * @vitest-environment node
 * L'équipe note un appel : chaque refus, double envoi, conflit, correction, opposition en échec, rôle sans accès,
 * interrupteur éteint = zéro écriture, trace sans donnée personnelle, aucune réservation ni suppression.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dechiffrerParole } from "@/lib/chiffrer-parole";
import { encryptPii } from "@/lib/pii-crypto";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));

import {
  corrigerLigne,
  enregistrerAppel,
  reessayerOpposition,
  verifierEntree,
  CONTROLE_EN_EXAMEN,
  MESSAGE_OPPOSITION_ECHEC,
  MESSAGES_REFUS,
  type Deps,
} from "../appel-equipe";

const D = "11111111-1111-4111-8111-111111111111";
const CLE = "22222222-2222-4222-8222-222222222222";
const L1 = "33333333-3333-4333-8333-333333333333";
const MAINTENANT = new Date("2026-12-19T10:00:00Z");
const chemin = (s: string) => `/fr/console/${s}`;
const CLE_ENV = process.env["PII_ENCRYPTION_KEY"];
beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});
afterEach(() => {
  if (CLE_ENV === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE_ENV;
});

interface Opts {
  role?: string | null;
  interrupteur?: boolean;
  demande?: boolean;
  derniere?: string | null;
  cleDejaVue?: boolean;
  ancienne?: {
    demandeId: string;
    controle: string;
    auteur?: string;
    controleAt?: Date | null;
  } | null;
  dejaRemplacee?: boolean;
  createErreur?: unknown;
  rappelAxionAt?: Date | null;
  rappelAxionIssue?: string | null;
  opposeOk?: boolean;
  campagneExclue?: boolean;
  /** Motif de mise à l'écart déjà posé sur la demande (la transaction le relit). */
  exclusMotif?: string;
  issue?: string;
  /** Une ligne « opposition » existe dans le journal (vrai par défaut). */
  ligneOpposition?: boolean;
  /** La ligne de contact de la demande (`appelContactId`), et son état de contrôle. */
  contact?: { id: string; controle: string };
}

function monter(o: Opts = {}) {
  const ecritures: { op: string; data: Record<string, unknown> }[] = [];
  const traces: Record<string, unknown>[] = [];
  const revalider = vi.fn();
  const opposer = vi.fn(async () => ({ ok: o.opposeOk ?? true }));
  const tx = {
    $queryRaw: vi.fn(async () => []),
    teamMemberDemande: {
      findUnique: vi.fn(async () =>
        o.demande === false
          ? null
          : {
              id: D,
              memberId: "m1",
              apporteurId: "a1",
              rappelAxionAt: o.rappelAxionAt ?? null,
              rappelAxionIssue: o.rappelAxionIssue ?? null,
              issue: o.issue ?? "en_cours",
              campagneExclueAt: o.exclusMotif ? MAINTENANT : null,
              campagneExclueMotif: o.exclusMotif ?? null,
              appelContactId: o.contact?.id ?? null,
            },
      ),
      updateMany: vi.fn(async (a: { data: Record<string, unknown> }) => {
        ecritures.push({ op: "demande.updateMany", data: a.data });
        return { count: 1 };
      }),
    },
    teamMemberDemandeAppel: {
      findFirst: vi.fn(async (a: { where: Record<string, unknown>; orderBy?: unknown }) => {
        if (a.orderBy)
          return o.derniere === undefined || o.derniere === null ? null : { id: o.derniere };
        if ("remplaceId" in a.where) return o.dejaRemplacee ? { id: "x" } : null;
        return o.cleDejaVue ? { id: "x" } : null;
      }),
      findUnique: vi.fn(async (a: { where: { id: string } }) =>
        o.contact && a.where.id === o.contact.id
          ? { id: o.contact.id, demandeId: D, controle: o.contact.controle, auteur: "societe" }
          : o.ancienne === undefined
            ? { id: L1, demandeId: D, controle: "coherent", auteur: "societe" }
            : o.ancienne === null
              ? null
              : { id: L1, auteur: "societe", ...o.ancienne },
      ),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (o.createErreur) throw o.createErreur;
        ecritures.push({ op: "journal.create", data: a.data });
        return { id: "44444444-4444-4444-8444-444444444444" };
      }),
    },
  };
  const deps: Deps = {
    session: async () => (o.role === null ? null : { userId: "admin-1", role: o.role ?? "admin" }),
    interrupteur: async () => o.interrupteur ?? true,
    db: {
      $transaction: async (fn) => fn(tx as never),
      teamMemberEvent: {
        create: vi.fn(async (a: { data: Record<string, unknown> }) => {
          traces.push(a.data);
        }),
      },
      teamMemberDemandeAppel: {
        findFirst: vi.fn(async () => (o.ligneOpposition === false ? null : { id: "o1" })),
      },
      teamMemberDemande: {
        findUnique: vi.fn(async () => ({
          campagneExclueAt: o.campagneExclue === false ? null : MAINTENANT,
          campagneExclueMotif: "opposition",
          submissionId: "s1",
        })),
      },
      submission: {
        findUnique: vi.fn(async () => ({ contactEmail: encryptPii("client@example.test") })),
      },
    },
    opposer,
    revalider,
    maintenant: () => MAINTENANT,
  };
  return { deps, tx, ecritures, traces, revalider, opposer };
}

const parle = (extra: Record<string, unknown> = {}) => ({
  demandeId: D,
  cleEnvoi: CLE,
  derniereLigneId: null,
  resultat: "parle",
  moyen: "telephone",
  souhait: "rendez_vous",
  motifRien: null,
  rappelLe: null,
  resume: null,
  ...extra,
});
const sansReponse = (extra: Record<string, unknown> = {}) =>
  parle({ resultat: "sans_reponse", souhait: null, ...extra });

describe("enregistrerAppel : succès", () => {
  it("écrit une ligne société, cohérente, note chiffrée, et le rappel de la demande", async () => {
    const m = monter();
    const r = await enregistrerAppel(parle({ resume: "souhaite une démo mardi" }), m.deps, chemin);
    expect(r).toMatchObject({
      ok: true,
      message: "Appel enregistré. Le client souhaite un rendez-vous.",
    });
    const ligne = m.ecritures.find((e) => e.op === "journal.create")!.data;
    expect(ligne).toMatchObject({
      auteur: "societe",
      saisiPar: "admin-1",
      controle: "coherent",
      nature: "contact",
      suite: "rendez_vous",
      cleEnvoi: CLE,
      demandeId: D,
      remplaceId: null,
    });
    expect(String(ligne["note"])).not.toContain("démo");
    expect(dechiffrerParole(String(ligne["note"]))).toBe("souhaite une démo mardi");
    const rappel = m.ecritures.find((e) => e.op === "demande.updateMany")!.data;
    expect(rappel).toMatchObject({ rappelAxionPar: "admin-1", rappelAxionIssue: "joint" });
    expect(m.revalider).toHaveBeenCalledWith([
      "/fr/console/collaborateurs/demandes",
      `/fr/console/collaborateurs/demandes/${D}`,
    ]);
  });

  it("sans réponse : « Essai enregistré. À rappeler le 22 décembre. », pas_joint, date en suite_at", async () => {
    const m = monter();
    const r = await enregistrerAppel(
      sansReponse({ moyen: "sms", rappelLe: "2026-12-22" }),
      m.deps,
      chemin,
    );
    expect(r).toMatchObject({ ok: true, message: "Essai enregistré. À rappeler le 22 décembre." });
    const ligne = m.ecritures.find((e) => e.op === "journal.create")!.data;
    expect(ligne).toMatchObject({ nature: "essai", suite: null, moyen: "sms" });
    expect((ligne["suiteAt"] as Date).toISOString().slice(0, 10)).toBe("2026-12-22");
    expect(m.ecritures.find((e) => e.op === "demande.updateMany")!.data).toMatchObject({
      rappelAxionIssue: "pas_joint",
    });
  });

  it("« rien » : issue sans_suite sur la demande, motif sur la ligne", async () => {
    const m = monter();
    await enregistrerAppel(parle({ souhait: "rien", motifRien: "pas_budget" }), m.deps, chemin);
    expect(m.ecritures.find((e) => e.op === "journal.create")!.data).toMatchObject({
      motifSansSuite: "pas_budget",
    });
    expect(m.ecritures.some((e) => e.data["issue"] === "sans_suite")).toBe(true);
  });

  it("un second appel qui joint le client corrige « pas_joint » sans toucher à la date", async () => {
    const m = monter({ rappelAxionAt: MAINTENANT, rappelAxionIssue: "pas_joint" });
    await enregistrerAppel(parle(), m.deps, chemin);
    const maj = m.ecritures.find((e) => e.op === "demande.updateMany")!.data;
    expect(maj).toEqual({ rappelAxionIssue: "joint" });
  });

  it("n'écrit jamais de prolongation, de réservation ni de commission", async () => {
    const m = monter();
    await enregistrerAppel(
      parle({ souhait: "opposition", confirmeOpposition: true }),
      m.deps,
      chemin,
    );
    const cles = new Set(m.ecritures.flatMap((e) => Object.keys(e.data)));
    for (const interdit of [
      "appelEtat",
      "appelJusquAt",
      "appelProlongations",
      "appelContactId",
      "appelPrisAt",
      "commission",
      "siret",
    ]) {
      expect(cles.has(interdit)).toBe(false);
    }
  });
});

describe("enregistrerAppel : refus, zéro écriture", () => {
  const rien = (m: ReturnType<typeof monter>) => {
    expect(m.ecritures).toEqual([]);
    expect(m.traces).toEqual([]);
    expect(m.revalider).not.toHaveBeenCalled();
  };

  it("sans session, rôle sans accès : acces_refuse, la base n'est pas lue", async () => {
    for (const role of [null, "user", "editor", "formateur"]) {
      const m = monter({ role });
      const interrupteur = vi.spyOn(m.deps, "interrupteur");
      const r = await enregistrerAppel(parle(), m.deps, chemin);
      expect(r).toMatchObject({ ok: false, code: "acces_refuse" });
      expect(interrupteur).not.toHaveBeenCalled();
      expect(m.tx.$queryRaw).not.toHaveBeenCalled();
      rien(m);
    }
  });

  it("super_admin passe", async () => {
    expect(
      await enregistrerAppel(parle(), monter({ role: "super_admin" }).deps, chemin),
    ).toMatchObject({ ok: true });
  });

  it("interrupteur éteint (ou illisible) : refus, zéro écriture, validation non atteinte", async () => {
    const m = monter({ interrupteur: false });
    expect(await enregistrerAppel(parle(), m.deps, chemin)).toMatchObject({
      ok: false,
      code: "interrupteur_eteint",
    });
    expect(m.tx.$queryRaw).not.toHaveBeenCalled();
    rien(m);
    const n = monter();
    n.deps = { ...n.deps, interrupteur: async () => Promise.reject(new Error("base")) } as never;
    expect(await enregistrerAppel(parle(), n.deps, chemin)).toMatchObject({
      code: "interrupteur_eteint",
    });
    rien(n);
  });

  it("l'interrupteur par défaut est éteint", async () => {
    const { interrupteurEteint } = await import("../appel-equipe");
    expect(await interrupteurEteint()).toBe(false);
  });

  it("motif_manquant : réponse sans souhait ; « rien » sans motif", async () => {
    for (const e of [parle({ souhait: null }), parle({ souhait: "rien", motifRien: null })]) {
      const m = monter();
      expect(await enregistrerAppel(e, m.deps, chemin)).toMatchObject({ code: "motif_manquant" });
      rien(m);
    }
  });

  it("date_invalide : passée, 31 février, hors de l'année, mal formée", async () => {
    for (const rappelLe of ["2026-12-18", "2027-02-31", "2028-01-01", "demain"]) {
      const m = monter();
      expect(await enregistrerAppel(sansReponse({ rappelLe }), m.deps, chemin)).toMatchObject({
        ok: false,
        code: expect.stringMatching(/date_invalide|saisie_invalide/),
      });
      rien(m);
    }
    expect(verifierEntree(sansReponse({ rappelLe: "2026-12-18" }), MAINTENANT)).toMatchObject({
      ok: false,
      r: { code: "date_invalide" },
    });
    expect(verifierEntree(sansReponse({ rappelLe: "2026-12-19" }), MAINTENANT).ok).toBe(true);
  });

  it("saisie_invalide : moyen d'un autre résultat, souhait sans réponse, résumé trop long, identifiant mal formé", async () => {
    const cas = [
      parle({ moyen: "sms" }),
      sansReponse({ moyen: "visio" }),
      sansReponse({ souhait: "rendez_vous" }),
      parle({ resume: "x".repeat(501) }),
      parle({ demandeId: "pas-un-uuid" }),
      parle({ cleEnvoi: "" }),
    ];
    for (const e of cas) {
      const m = monter();
      expect(await enregistrerAppel(e, m.deps, chemin)).toMatchObject({ code: "saisie_invalide" });
      rien(m);
    }
  });

  it("opposition sans case cochée : confirmation_manquante", async () => {
    const m = monter();
    expect(await enregistrerAppel(parle({ souhait: "opposition" }), m.deps, chemin)).toMatchObject({
      code: "confirmation_manquante",
    });
    rien(m);
  });

  it("introuvable : la demande n'existe pas", async () => {
    const m = monter({ demande: false });
    expect(await enregistrerAppel(parle(), m.deps, chemin)).toMatchObject({ code: "introuvable" });
    rien(m);
  });

  it("conflit : la dernière ligne vue n'est plus la dernière ; saisie gardée (aucune écriture)", async () => {
    const m = monter({ derniere: L1 });
    const r = await enregistrerAppel(parle({ derniereLigneId: null }), m.deps, chemin);
    expect(r).toMatchObject({ ok: false, code: "conflit" });
    rien(m);
    const ok = monter({ derniere: L1 });
    expect(await enregistrerAppel(parle({ derniereLigneId: L1 }), ok.deps, chemin)).toMatchObject({
      ok: true,
    });
  });

  it("double envoi : clé déjà vue, ou clé unique violée par un envoi simultané", async () => {
    const vue = monter({ cleDejaVue: true });
    expect(await enregistrerAppel(parle(), vue.deps, chemin)).toMatchObject({
      ok: false,
      code: "deja_enregistre",
      message: "Cet appel est déjà enregistré.",
    });
    expect(vue.ecritures).toEqual([]);
    const course = monter({ createErreur: Object.assign(new Error("unique"), { code: "P2002" }) });
    expect(await enregistrerAppel(parle(), course.deps, chemin)).toMatchObject({
      code: "deja_enregistre",
    });
    expect(course.traces).toEqual([]);
  });

  it("colonne absente (P2021, P2022) : refus avec message, jamais un faux succès", async () => {
    for (const code of ["P2021", "P2022"]) {
      const m = monter({ createErreur: Object.assign(new Error("absente"), { code }) });
      const r = await enregistrerAppel(parle(), m.deps, chemin);
      expect(r).toMatchObject({ ok: false, code: "colonne_absente" });
      expect(r.ok).toBe(false);
      expect(m.revalider).not.toHaveBeenCalled();
    }
  });

  it("erreur inattendue : message « Votre texte est gardé »", async () => {
    const m = monter({ createErreur: new Error("boum") });
    expect(await enregistrerAppel(parle(), m.deps, chemin)).toMatchObject({
      ok: false,
      message: "L'appel n'a pas été enregistré. Votre texte est gardé : réessayez.",
    });
  });
});

describe("opposition", () => {
  it("campagne_exclue_at posé dans la transaction, opposition posée APRÈS", async () => {
    const m = monter();
    const ordre: string[] = [];
    m.tx.teamMemberDemande.updateMany.mockImplementation(
      async (a: { data: Record<string, unknown> }) => {
        if (a.data["campagneExclueAt"]) ordre.push("campagne");
        return { count: 1 };
      },
    );
    m.opposer.mockImplementation(async () => {
      ordre.push("opposition");
      return { ok: true };
    });
    const r = await enregistrerAppel(
      parle({ souhait: "opposition", confirmeOpposition: true }),
      m.deps,
      chemin,
    );
    expect(ordre).toEqual(["campagne", "opposition"]);
    expect(m.opposer).toHaveBeenCalledWith("client@example.test");
    expect(r).toMatchObject({
      ok: true,
      message: "Appel enregistré. Le client ne souhaite plus être contacté.",
    });
  });

  it("échec de l'opposition : appel enregistré, message dédié, « Réessayer » possible", async () => {
    const m = monter({ opposeOk: false });
    const r = await enregistrerAppel(
      parle({ souhait: "opposition", confirmeOpposition: true }),
      m.deps,
      chemin,
    );
    expect(r).toMatchObject({ ok: true, message: MESSAGE_OPPOSITION_ECHEC, oppositionEchec: true });
    expect(MESSAGE_OPPOSITION_ECHEC).toBe(
      "Appel enregistré, mais l'opposition n'a pas pu être posée.",
    );
    expect(m.ecritures.some((e) => e.op === "journal.create")).toBe(true);
    m.opposer.mockResolvedValue({ ok: true });
    expect(await reessayerOpposition(D, m.deps, chemin)).toMatchObject({ ok: true });
  });

  it("« Réessayer » : refusé sans ligne d'opposition au journal, sans rôle, ou si l'interrupteur est éteint", async () => {
    const sans = monter({ ligneOpposition: false });
    expect(await reessayerOpposition(D, sans.deps, chemin)).toMatchObject({ ok: false });
    expect(sans.opposer).not.toHaveBeenCalled();
    const roleKo = monter({ role: "user" });
    expect(await reessayerOpposition(D, roleKo.deps, chemin)).toMatchObject({
      code: "acces_refuse",
    });
    const eteint = monter({ interrupteur: false });
    expect(await reessayerOpposition(D, eteint.deps, chemin)).toMatchObject({
      code: "interrupteur_eteint",
    });
    expect(eteint.opposer).not.toHaveBeenCalled();
  });
});

describe("opposition : demande déjà écartée pour un autre motif", () => {
  const opp = () => parle({ souhait: "opposition", confirmeOpposition: true });

  it("écartée par l'équipe (motif « equipe ») : l'opposition prime et devient le motif, date et auteur gardés", async () => {
    const m = monter({ exclusMotif: "equipe" });
    const r = await enregistrerAppel(opp(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true });
    expect(m.opposer).toHaveBeenCalledWith("client@example.test");
    const maj = m.ecritures.filter((e) => "campagneExclueMotif" in e.data);
    expect(maj).toHaveLength(1);
    expect(maj[0]!.data).toEqual({ campagneExclueMotif: "opposition" });
    expect(m.tx.teamMemberDemande.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: D, campagneExclueMotif: "equipe" } }),
    );
  });

  it("l'opposition est posée quand même, l'ancien motif est gardé et nommé en code fermé dans la trace", async () => {
    const m = monter({ exclusMotif: "motif-libre-inconnu" });
    const r = await enregistrerAppel(opp(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("plus être contacté") });
    expect(m.opposer).toHaveBeenCalledWith("client@example.test");
    // L'écart existant n'est ni réécrit ni écrasé.
    expect(m.ecritures.some((e) => "campagneExclueMotif" in e.data)).toBe(false);
    expect(m.traces[0]!["details"]).toMatchObject({
      suite: "opposition",
      motifExclusionAncien: "autre",
    });
    expect(JSON.stringify(m.traces)).not.toContain("motif-libre-inconnu");
  });

  it("« Réessayer » réussit, puisque le journal porte la ligne « opposition »", async () => {
    const m = monter({ exclusMotif: "autre_motif", opposeOk: false });
    const r = await enregistrerAppel(opp(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, oppositionEchec: true });
    m.opposer.mockResolvedValue({ ok: true });
    expect(await reessayerOpposition(D, m.deps, chemin)).toMatchObject({ ok: true });
  });
});

describe("demande effacée", () => {
  it("aucune saisie ni correction : demande_effacee, zéro écriture", async () => {
    const a = monter({ exclusMotif: "effacement" });
    expect(await enregistrerAppel(parle(), a.deps, chemin)).toMatchObject({
      ok: false,
      code: "demande_effacee",
    });
    expect(a.ecritures).toEqual([]);
    expect(a.traces).toEqual([]);
    const b = monter({ exclusMotif: "effacement" });
    expect(await corrigerLigne(L1, parle(), b.deps, chemin)).toMatchObject({
      code: "demande_effacee",
    });
    expect(b.ecritures).toEqual([]);
  });
});

describe("conflit : la vraie dernière ligne est rendue", () => {
  it("le refus porte l'identifiant à jour (ou null s'il n'y en a plus) pour rafraîchir l'écran", async () => {
    const m = monter({ derniere: L1 });
    expect(await enregistrerAppel(parle({ derniereLigneId: null }), m.deps, chemin)).toMatchObject({
      ok: false,
      code: "conflit",
      derniereLigneId: L1,
    });
    const retente = await enregistrerAppel(parle({ derniereLigneId: L1 }), m.deps, chemin);
    expect(retente).toMatchObject({ ok: true });
  });
});

describe("résumé : retours à la ligne", () => {
  it("500 caractères comptés avec \\n, même envoyés en \\r\\n ; le texte écrit est normalisé", async () => {
    const ok = "a\r\n".repeat(249) + "a"; // 499 une fois normalisé, 748 brut
    const m = monter();
    expect(await enregistrerAppel(parle({ resume: ok }), m.deps, chemin)).toMatchObject({
      ok: true,
    });
    const ligne = m.ecritures.find((e) => e.op === "journal.create")!;
    expect(dechiffrerParole(ligne.data["note"] as string)).toBe(ok.replace(/\r\n/g, "\n"));
    const trop = "a\r\n".repeat(250) + "a"; // 501 normalisé
    expect(verifierEntree(parle({ resume: trop }), MAINTENANT)).toMatchObject({ ok: false });
  });
});

describe("erreur inattendue : journal technique des seuls codes", () => {
  it("n'écrit ni message d'erreur ni donnée de saisie", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const m = monter({ createErreur: new Error("boum secret") });
    await enregistrerAppel(parle({ resume: "texte confidentiel" }), m.deps, chemin);
    expect(spy).toHaveBeenCalledTimes(1);
    const sortie = JSON.stringify(spy.mock.calls);
    expect(sortie).toContain("Error");
    expect(sortie).not.toContain("boum");
    expect(sortie).not.toContain("confidentiel");
    spy.mockRestore();
  });
});

describe("trace", () => {
  it("ne contient que des identifiants et des codes : ni résumé, ni adresse, ni nom", async () => {
    const m = monter();
    await enregistrerAppel(
      parle({
        resume: "Mme Exemple, 06 00 00 00 00, client@example.test",
        personneJointe: "Mme Exemple",
      }),
      m.deps,
      chemin,
    );
    expect(m.traces).toHaveLength(1);
    const brut = JSON.stringify(m.traces[0]);
    for (const interdit of ["Exemple", "06 00", "client@example.test", "@"])
      expect(brut).not.toContain(interdit);
    expect(m.traces[0]).toMatchObject({
      action: "demande.appel",
      actor: "admin-1",
      memberId: "m1",
    });
  });

  it("une trace qui échoue ne défait pas l'appel", async () => {
    const m = monter();
    (m.deps.db.teamMemberEvent.create as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("x"),
    );
    expect(await enregistrerAppel(parle(), m.deps, chemin)).toMatchObject({ ok: true });
  });
});

describe("corrigerLigne", () => {
  it("nouvelle ligne avec remplace_id, l'ancienne reste ; aucun effet sur la demande", async () => {
    const m = monter();
    const r = await corrigerLigne(L1, parle({ souhait: "rappel" }), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, message: "Correction enregistrée." });
    expect(m.ecritures).toHaveLength(1);
    expect(m.ecritures[0]!.data).toMatchObject({
      remplaceId: L1,
      auteur: "societe",
      controle: "coherent",
    });
    expect(m.tx.teamMemberDemande.updateMany).not.toHaveBeenCalled();
    expect(m.traces[0]).toMatchObject({ action: "demande.appel_corrige" });
  });

  describe("dernière ligne : l'état de rappel de la demande est recalculé", () => {
    const maj = (m: ReturnType<typeof monter>) =>
      m.ecritures.filter((e) => e.op === "demande.updateMany").map((e) => e.data);

    it("« pas de réponse » corrigée en « j'ai parlé » : pas_joint devient joint", async () => {
      const m = monter({ derniere: L1, rappelAxionAt: MAINTENANT, rappelAxionIssue: "pas_joint" });
      expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({ ok: true });
      expect(maj(m)).toEqual([{ rappelAxionIssue: "joint" }]);
      expect(m.ecritures.filter((e) => e.op === "journal.create")).toHaveLength(1);
    });

    it("« rien » corrigée en « rendez-vous » : une demande déjà sans suite n'est jamais rouverte", async () => {
      const m = monter({ derniere: L1, rappelAxionAt: MAINTENANT, issue: "sans_suite" });
      expect(
        await corrigerLigne(L1, parle({ souhait: "rendez_vous" }), m.deps, chemin),
      ).toMatchObject({ ok: true });
      expect(maj(m)).toEqual([]);
    });

    it("« rendez-vous » corrigé en « rien » : la demande en cours passe sans suite", async () => {
      const m = monter({ derniere: L1, rappelAxionAt: MAINTENANT, rappelAxionIssue: "joint" });
      await corrigerLigne(L1, parle({ souhait: "rien", motifRien: "pas_budget" }), m.deps, chemin);
      expect(maj(m)).toEqual([
        { rappelAxionIssue: "joint" },
        { issue: "sans_suite", issueAt: MAINTENANT },
      ]);
    });

    it("jamais sur une demande sortie de la campagne, ni sur une ligne qui n'est pas la dernière", async () => {
      const exclue = monter({ derniere: L1, exclusMotif: "opposition" });
      await corrigerLigne(L1, parle(), exclue.deps, chemin);
      expect(maj(exclue)).toEqual([]);
      const ancienne = monter({
        derniere: "55555555-5555-4555-8555-555555555555",
        rappelAxionAt: MAINTENANT,
        rappelAxionIssue: "pas_joint",
      });
      expect(await corrigerLigne(L1, parle(), ancienne.deps, chemin)).toMatchObject({ ok: true });
      expect(maj(ancienne)).toEqual([]);
    });
  });

  it("deja_corrige : une correction existe, ou l'index partiel refuse", async () => {
    const a = monter({ dejaRemplacee: true });
    expect(await corrigerLigne(L1, parle(), a.deps, chemin)).toMatchObject({
      code: "deja_corrige",
    });
    expect(a.ecritures).toEqual([]);
    const b = monter({ createErreur: Object.assign(new Error("u"), { code: "P2002" }) });
    expect(await corrigerLigne(L1, parle(), b.deps, chemin)).toMatchObject({
      code: "deja_corrige",
    });
  });

  it("examen_en_cours : une ligne en examen ne se corrige pas", async () => {
    expect(CONTROLE_EN_EXAMEN).toBe("doute");
    const m = monter({ ancienne: { demandeId: D, controle: CONTROLE_EN_EXAMEN } });
    expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({
      code: "examen_en_cours",
    });
    expect(m.ecritures).toEqual([]);
  });

  it("examen_en_cours : la ligne de contact de la demande est en examen, aucune autre correction n'est écrite", async () => {
    const m = monter({ contact: { id: "contact-1", controle: CONTROLE_EN_EXAMEN } });
    expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({
      code: "examen_en_cours",
    });
    expect(m.ecritures).toEqual([]);
  });

  it("la ligne de contact n'est pas en examen : la correction d'une autre ligne passe", async () => {
    const m = monter({ contact: { id: "contact-1", controle: "coherent" } });
    expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({ ok: true });
  });

  it.each([
    ["non retenue", { controle: "non_retenue", controleAt: new Date("2026-12-10T08:00:00Z") }],
    [
      "maintenue après examen",
      { controle: "coherent", controleAt: new Date("2026-12-10T08:00:00Z") },
    ],
  ])("examen_clos : une ligne %s ne se corrige plus", async (_n, etat) => {
    const m = monter({ ancienne: { demandeId: D, ...etat } });
    expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({
      ok: false,
      code: "examen_clos",
      message: "Cet appel a été examiné : il ne se corrige plus.",
    });
    expect(m.ecritures).toEqual([]);
  });

  it("une ligne de l'apporteur (née « a_controler ») ne se corrige pas depuis la console", async () => {
    const m = monter({ ancienne: { demandeId: D, controle: "a_controler", auteur: "apporteur" } });
    expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({
      code: "ligne_non_corrigeable",
    });
    expect(m.ecritures).toEqual([]);
  });

  it("introuvable : ligne absente ou d'une autre demande ; refuse aussi rôle et interrupteur", async () => {
    expect(await corrigerLigne(L1, parle(), monter({ ancienne: null }).deps, chemin)).toMatchObject(
      { code: "introuvable" },
    );
    const autre = monter({
      ancienne: { demandeId: "99999999-9999-4999-8999-999999999999", controle: "coherent" },
    });
    expect(await corrigerLigne(L1, parle(), autre.deps, chemin)).toMatchObject({
      code: "introuvable",
    });
    expect(await corrigerLigne(L1, parle(), monter({ role: "user" }).deps, chemin)).toMatchObject({
      code: "acces_refuse",
    });
    const e = monter({ interrupteur: false });
    expect(await corrigerLigne(L1, parle(), e.deps, chemin)).toMatchObject({
      code: "interrupteur_eteint",
    });
    expect(e.ecritures).toEqual([]);
  });

  it("une correction ne pose jamais d'opposition", async () => {
    const m = monter();
    expect(
      await corrigerLigne(
        L1,
        parle({ souhait: "opposition", confirmeOpposition: true }),
        m.deps,
        chemin,
      ),
    ).toMatchObject({
      code: "correction_opposition",
      message: MESSAGES_REFUS.correction_opposition,
    });
    expect(m.ecritures).toEqual([]);
    expect(m.opposer).not.toHaveBeenCalled();
  });

  it("refuse la correction d'une ligne qui n'est pas de la société : rien n'est écrit", async () => {
    const m = monter({ ancienne: { demandeId: D, controle: "coherent", auteur: "personne" } });
    expect(await corrigerLigne(L1, parle(), m.deps, chemin)).toMatchObject({
      code: "ligne_non_corrigeable",
    });
    expect(m.ecritures).toEqual([]);
  });

  it("cherche la dernière ligne parmi celles de la société seulement", async () => {
    const m = monter({ derniere: L1 });
    await corrigerLigne(L1, parle(), m.deps, chemin);
    const appels = m.tx.teamMemberDemandeAppel.findFirst.mock.calls as unknown as {
      where: Record<string, unknown>;
      orderBy?: unknown;
    }[][];
    const derniere = appels.map((c) => c[0]!).find((a) => a.orderBy);
    expect(derniere?.where).toMatchObject({ demandeId: D, auteur: "societe" });
  });
});

describe("garde de source", () => {
  it("aucun delete ni deleteMany, aucune écriture des colonnes de réservation", () => {
    for (const f of ["../appel-equipe.ts", "../../../actions/equipe/appel-equipe.ts"]) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(src).not.toMatch(/\.delete(Many)?\(/);
      expect(src).not.toMatch(/appelEtat|appelJusquAt|appelProlongations/);
    }
  });

  it("l'action ne s'exporte que par des fonctions asynchrones", () => {
    const src = readFileSync(
      new URL("../../../actions/equipe/appel-equipe.ts", import.meta.url),
      "utf8",
    );
    expect(src.startsWith('"use server"')).toBe(true);
    for (const l of src.split("\n").filter((x) => x.startsWith("export "))) {
      expect(l).toMatch(/^export (async function|type)/);
    }
  });
});
