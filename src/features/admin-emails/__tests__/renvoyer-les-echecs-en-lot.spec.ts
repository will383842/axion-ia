// @vitest-environment node

/**
 * Renvoi EN LOT depuis le journal — 2026-09-17, après 43 heures de panne.
 *
 * ## Ce qui manquait
 *
 * Le journal portait un bouton « Renvoyer » PAR LIGNE. Le 17 septembre, il y
 * avait dix-huit lignes à reprendre, vers dix-huit personnes distinctes : dix-
 * huit clics, un par un, sans savoir combien il en restait. Et le résultat de
 * chaque clic partait dans un `console.warn` que personne ne lit.
 *
 * ## Les quatre propriétés gardées ici
 *
 *   1. RIEN ne part sans confirmation EXPLICITE — ce bouton écrit à des gens ;
 *   2. on ne renvoie JAMAIS plus que ce qui a été montré à l'écran ;
 *   3. un second renvoi simultané est REFUSÉ, et les lignes déjà revendiquées
 *      ne repartent pas une seconde fois ;
 *   4. le geste est TRACÉ au registre d'activité, sans carnet d'adresses.
 */

import { GABARITS_FINANCEMENT_TIERS_EN_SOMMEIL as ENDORMIS } from "@/server/qualiopi/financements/sommeil";
import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findMany: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  getJob: vi.fn(),
  verdict: vi.fn(),
  requireAdminWrite: vi.fn(),
  logActivity: vi.fn(),
  revalidatePath: vi.fn(),
}));

/**
 * `$transaction` exécute la callback avec un `tx` qui porte exactement les
 * méthodes que l'action utilise. Un doublon incomplet rendrait `undefined`,
 * donc un `TypeError` — et le test passerait à côté de ce qu'il mesure.
 */
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        $queryRaw: (...a: unknown[]) => d.queryRaw(...a),
        emailLog: {
          findMany: (...a: unknown[]) => d.findMany(...a),
          updateMany: (...a: unknown[]) => d.updateMany(...a),
        },
      }),
    emailLog: {
      findUnique: vi.fn(),
      findMany: (...a: unknown[]) => d.findMany(...a),
      findFirst: vi.fn(async () => null),
      count: vi.fn(async () => 0),
      updateMany: (...a: unknown[]) => d.update(...a),
    },
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: (...a: unknown[]) => d.requireAdminWrite(...a),
  logQualiopiActivity: (...a: unknown[]) => d.logActivity(...a),
}));
vi.mock("@/server/email/suppression", () => ({
  verdictAvantEnvoi: (...a: unknown[]) => d.verdict(...a),
}));
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: { getJob: (...a: unknown[]) => d.getJob(...a) },
}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => d.revalidatePath(...a) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import { renvoyerEchecsEnLotAction } from "../actions";
import { resumerEchecsRenvoyables } from "../query";
import { MOTIF_LIEN_RETIRE_AU_DEPART } from "@/server/email/lien-signature-echec";
import { MOTIF_LIEN_REFUSE_AU_RENDU } from "@/server/email/lien-signature-refuse-au-rendu";

const verrouPris = (pris: boolean): void => {
  d.queryRaw.mockResolvedValue([{ locked: pris }]);
};

/** L'instant de l'AFFICHAGE : borne haute du consentement. */
const AFFICHAGE = "2026-09-17T08:40:00.000Z";

const ligne = (i: number) => ({
  id: `id-${i}`,
  jobId: `job-${i}`,
  template: "candidature-accuse-reception",
  recipient: `candidat${i}@exemple.fr`,
  marketing: false,
  error: "535 Authentication Failed",
  failedAt: new Date("2026-09-15T13:17:00.000Z"),
});

const jobEnEchec = () => ({ getState: async () => "failed", retry: vi.fn(async () => undefined) });

beforeEach(() => {
  vi.clearAllMocks();
  d.requireAdminWrite.mockResolvedValue({ userId: "u1", role: "admin" });
  d.logActivity.mockResolvedValue(undefined);
  d.updateMany.mockResolvedValue({ count: 1 });
  d.update.mockResolvedValue({});
  d.getJob.mockImplementation(async () => jobEnEchec());
  d.verdict.mockResolvedValue({ retenu: false });
  verrouPris(true);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("🔴 aucun envoi en masse sans confirmation explicite", () => {
  it("REFUSE sans la case cochée, et ne touche à RIEN", async () => {
    const r = await renvoyerEchecsEnLotAction({
      confirmation: "",
      jusquA: AFFICHAGE,
      attendus: 18,
    });

    expect(r).toEqual({
      ok: false,
      error: "Renvoi non confirmé : rechargez l'écran, puis cochez la case avant de renvoyer.",
    });
    expect(d.queryRaw).not.toHaveBeenCalled();
    expect(d.findMany).not.toHaveBeenCalled();
    expect(d.getJob).not.toHaveBeenCalled();
  });

  it("REFUSE une confirmation approchante — « oui » exactement, ou rien", async () => {
    for (const valeur of ["Oui", "OUI", "true", "1", "on", "o"]) {
      const r = await renvoyerEchecsEnLotAction({
        confirmation: valeur,
        jusquA: AFFICHAGE,
        attendus: 18,
      });
      expect(r.ok, `« ${valeur} » a été accepté comme confirmation`).toBe(false);
    }
    expect(d.getJob).not.toHaveBeenCalled();
  });

  it("🔑 CONTRE-TÉMOIN : avec la confirmation, ça part vraiment", async () => {
    // Sans ce bloc, une action qui refuserait TOUT passerait les deux tests
    // précédents en paraissant prudente — et le bouton ne marcherait jamais.
    d.findMany.mockResolvedValue([ligne(1), ligne(2)]);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 2,
    });

    expect(r).toEqual({ ok: true, renvoyes: 2, destinataires: 2, irrecuperables: 0, retenus: 0 });
    expect(d.getJob).toHaveBeenCalledTimes(2);
  });

  it("exige un administrateur en écriture AVANT toute lecture", async () => {
    d.requireAdminWrite.mockRejectedValue(new Error("interdit"));
    await expect(
      renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 5 }),
    ).rejects.toThrow("interdit");
    expect(d.findMany).not.toHaveBeenCalled();
  });
});

describe("🔴 on ne renvoie jamais plus que ce qui a été montré", () => {
  it("borne la lecture sur le nombre affiché à l'utilisateur", async () => {
    d.findMany.mockResolvedValue([ligne(1), ligne(2), ligne(3)]);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 3 });

    // Le `take` est le consentement obtenu, pas un réglage de pagination :
    // trois échecs de plus tombés entre l'affichage et le clic attendront le
    // prochain geste.
    expect((d.findMany.mock.calls[0]?.[0] as { take: number }).take).toBe(3);
  });

  it("refuse un nombre absurde plutôt que de le tronquer en silence", async () => {
    for (const attendus of [0, -1, 1.5, 100_000]) {
      const r = await renvoyerEchecsEnLotAction({
        confirmation: "oui",
        jusquA: AFFICHAGE,
        attendus,
      });
      expect(r.ok, `attendus=${attendus} accepté`).toBe(false);
    }
  });
});

describe("🔴 anti-doublon — un message déjà repris ne repart pas deux fois", () => {
  it("REFUSE quand le verrou consultatif est déjà tenu", async () => {
    verrouPris(false);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 18,
    });

    expect(r).toEqual({
      ok: false,
      error: "Un renvoi est déjà en cours : patientez quelques secondes.",
    });
    expect(d.findMany).not.toHaveBeenCalled();
    expect(d.getJob).not.toHaveBeenCalled();
  });

  it("🔑 REVENDIQUE les lignes dans la MÊME transaction que le verrou", async () => {
    // C'est la revendication, pas le verrou, qui tient l'idempotence dans la
    // durée : une fois passées en « en attente », ces lignes ne sont plus des
    // échecs, donc un second lot ne les voit plus — même verrou relâché.
    d.findMany.mockResolvedValue([ligne(1), ligne(2)]);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 2 });

    for (const id of ["id-1", "id-2"]) {
      expect(d.updateMany).toHaveBeenCalledWith({
        where: { id, status: "failed" },
        data: { status: "pending", dueAt: expect.any(Date), error: null },
      });
    }
  });

  it("🔑 ne reprend le job BullMQ qu'APRÈS la revendication", async () => {
    // Un `retry()` n'est pas annulable par un rollback : le faire avant la
    // revendication laisserait un e-mail parti ET une ligne toujours « échec »,
    // donc rejouable une seconde fois.
    const ordre: string[] = [];
    d.findMany.mockResolvedValue([ligne(1)]);
    d.updateMany.mockImplementation(async () => {
      ordre.push("revendication");
      return { count: 1 };
    });
    d.getJob.mockImplementation(async () => {
      ordre.push("reprise");
      return jobEnEchec();
    });

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 1 });

    expect(ordre).toEqual(["revendication", "reprise"]);
  });

  it("REMET en échec la ligne dont le job a disparu — jamais laissée « en attente »", async () => {
    // Une ligne bloquée en « en attente » passerait pour un envoi en cours : elle
    // sortirait du seul écran qui la montre, et personne ne saurait qu'elle est
    // perdue.
    d.findMany.mockResolvedValue([ligne(1)]);
    d.getJob.mockResolvedValue(null);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 1,
    });

    expect(r).toEqual({ ok: true, renvoyes: 0, destinataires: 1, irrecuperables: 1, retenus: 0 });
    expect(d.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "id-1", status: "pending" },
        data: expect.objectContaining({ status: "failed" }),
      }),
    );
  });

  it("compte les destinataires DISTINCTS, pas les lignes", async () => {
    d.findMany.mockResolvedValue([
      { ...ligne(1), recipient: "Meme@Exemple.fr" },
      { ...ligne(2), recipient: "meme@exemple.fr" },
      ligne(3),
    ]);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 3,
    });

    expect(r).toEqual({ ok: true, renvoyes: 3, destinataires: 2, irrecuperables: 0, retenus: 0 });
  });

  it("dit qu'il n'y a plus rien à renvoyer, sans faux succès", async () => {
    d.findMany.mockResolvedValue([]);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 5,
    });

    expect(r).toEqual({ ok: false, error: "Plus aucun envoi en échec à renvoyer." });
    expect(d.logActivity).not.toHaveBeenCalled();
  });
});

/**
 * 🔴 F3 — LE RENVOI CONTOURNAIT LA LISTE DE SUPPRESSION, 200 MESSAGES PAR CLIC.
 *
 * `verdictAvantEnvoi` ne s'applique qu'à l'ENFILAGE (`enqueueEmail`). Un
 * `job.retry()` reprend le job d'origine, et le worker ne consulte aucune liste.
 * Une adresse désabonnée, opposée (RGPD) ou en rebond dur ENTRE l'échec et le
 * renvoi était donc servie quand même.
 */
describe("🔴 la liste de suppression s'applique AUSSI au renvoi", () => {
  it("NE renvoie PAS à une adresse opposée, désabonnée ou en rebond dur", async () => {
    d.findMany.mockResolvedValue([ligne(1), ligne(2)]);
    d.verdict.mockImplementation(async (adresse: string) =>
      adresse === "candidat1@exemple.fr"
        ? { retenu: true, motif: "oppose", depuis: new Date() }
        : { retenu: false },
    );

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 2,
    });

    expect(r).toEqual({ ok: true, renvoyes: 1, destinataires: 2, irrecuperables: 1, retenus: 1 });
    // Le job de l'adresse retenue n'est même pas demandé à la file.
    expect(d.getJob).toHaveBeenCalledTimes(1);
    expect(d.getJob).toHaveBeenCalledWith("job-2");
  });

  it("consulte la liste AVANT de toucher à la file, pour chaque ligne", async () => {
    d.findMany.mockResolvedValue([ligne(1), ligne(2), ligne(3)]);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 3 });

    expect(d.verdict).toHaveBeenCalledTimes(3);
    expect(d.verdict).toHaveBeenCalledWith("candidat1@exemple.fr", {
      template: "candidature-accuse-reception",
      marketing: false,
    });
  });

  it("dit POURQUOI la ligne n'est pas repartie, en français", async () => {
    d.findMany.mockResolvedValue([ligne(1)]);
    d.verdict.mockResolvedValue({ retenu: true, motif: "rebond_dur", depuis: null });

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 1 });

    const maj = d.update.mock.calls[0]?.[0] as { data: { error: string } };
    expect(maj.data.error).toContain("rebond définitif");
  });

  it("🔑 CONTRE-TÉMOIN : une liste vide ne retient personne", async () => {
    // Sans ce bloc, un prédicat qui retiendrait TOUT passerait les trois tests
    // précédents — et le bouton ne renverrait plus jamais rien.
    d.findMany.mockResolvedValue([ligne(1), ligne(2)]);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 2,
    });

    expect(r).toMatchObject({ ok: true, renvoyes: 2, retenus: 0 });
  });
});

describe("🔴 le consentement porte sur des messages PRÉCIS, pas sur un cardinal", () => {
  it("borne la lecture à l'instant de l'AFFICHAGE", async () => {
    d.findMany.mockResolvedValue([ligne(1)]);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 1 });

    const where = d.findMany.mock.calls[0]?.[0] as {
      where: { failedAt: { gte: Date; lte: Date } };
    };
    expect(
      where.where.failedAt.lte,
      "sans borne haute, un échec tombé après l'affichage passe devant " +
        "(tri failedAt desc) et part À LA PLACE de ceux qu'on a vus",
    ).toEqual(new Date(AFFICHAGE));
  });

  it("REFUSE un formulaire sans borne d'affichage, plutôt que de tout prendre", async () => {
    const r = await renvoyerEchecsEnLotAction({ confirmation: "oui", attendus: 5 });
    expect(r.ok).toBe(false);
    expect(d.findMany).not.toHaveBeenCalled();
  });
});

describe("🔴 la réparation ne détruit pas le diagnostic", () => {
  it("CONSERVE le motif d'origine et la date d'échec d'origine", async () => {
    // Le défaut : l'alerte publiait ensuite « Job purgé de la file » et « il y a
    // 0 min », en effaçant le `535 Authentication Failed` — seule pièce
    // permettant de comprendre l'incident.
    d.findMany.mockResolvedValue([ligne(1)]);
    d.getJob.mockResolvedValue(null);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 1 });

    const maj = d.update.mock.calls[0]?.[0] as {
      data: { error: string; failedAt: Date; status: string };
    };
    expect(maj.data.error).toContain("535 Authentication Failed");
    expect(maj.data.error).toContain("purgé");
    expect(maj.data.failedAt).toEqual(new Date("2026-09-15T13:17:00.000Z"));
  });

  it("🔑 repose une ÉCHÉANCE fraîche — sinon la réparation lève sa propre fausse alerte", async () => {
    // Dix-huit lignes vieilles de deux jours repassées « en attente » avec une
    // échéance dépassée font lever `emails_bloques_en_file` au passage suivant :
    // « la file n'est pas consommée, AUCUN e-mail ne part ».
    d.findMany.mockResolvedValue([ligne(1)]);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 1 });

    const maj = d.updateMany.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(maj.data["dueAt"]).toBeInstanceOf(Date);
    expect(
      Object.keys(maj.data),
      "effacer failedAt ferait perdre la trace de l'échec sur une ligne en attente",
    ).not.toContain("failedAt");
  });
});

describe("la remise en échec du lot ne réécrit jamais un envoi déjà parti", () => {
  it("n'écrit que sur une ligne encore « en attente »", async () => {
    d.findMany.mockResolvedValue([ligne(1)]);
    d.getJob.mockResolvedValue(null);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 1 });

    expect(d.update).toHaveBeenCalledTimes(1);
    expect((d.update.mock.calls[0]![0] as { where: unknown }).where).toEqual({
      id: "id-1",
      status: "pending",
    });
  });
});

describe("🔴 le renvoi est tracé au registre d'activité", () => {
  it("écrit l'acte, ses comptes et ses gabarits — et AUCUNE adresse", async () => {
    d.findMany.mockResolvedValue([ligne(1), ligne(2)]);

    await renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 2 });

    // Deux entrées : la trace des motifs (avant la réservation), puis le bilan du geste.
    expect(d.logActivity).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(d.logActivity.mock.calls[0])).not.toContain("@");
    const entree = d.logActivity.mock.calls[1]?.[0] as {
      action: string;
      targetType: string;
      changes: Record<string, unknown>;
    };
    expect(entree.action).toBe("emails.renvoi_en_lot");
    expect(entree.targetType).toBe("qualiopi.email_log");
    expect(entree.changes).toMatchObject({
      demandes: 2,
      renvoyes: 2,
      irrecuperables: 0,
      destinatairesDistincts: 2,
    });

    // 🔑 Le registre d'activité n'est pas un carnet d'adresses : une trace
    // d'audit conservée cinq ans ne doit pas recopier les e-mails de candidats.
    const serialise = JSON.stringify(entree.changes);
    expect(serialise).not.toContain("@exemple.fr");
  });
});

describe("renvoi en lot : sommeil et réservation ligne par ligne", () => {
  const lancer = () =>
    renvoyerEchecsEnLotAction({ confirmation: "oui", jusquA: AFFICHAGE, attendus: 2 });

  it("les gabarits en sommeil ne sont pas candidats ; rallumés, ils le redeviennent", async () => {
    d.findMany.mockResolvedValue([]);
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "false");
    await lancer();
    expect(d.findMany.mock.calls[0]![0].where.template).toEqual({
      notIn: [...ENDORMIS],
    });
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "true");
    await lancer();
    expect(d.findMany.mock.calls[1]![0].where.template).toBeUndefined();
    vi.unstubAllEnvs();
  });

  it("seule la ligne réellement obtenue est traitée et comptée", async () => {
    d.findMany.mockResolvedValue([ligne(1), ligne(2)]);
    d.updateMany.mockImplementation(async (a: { where: { id: string } }) => ({
      count: a.where.id === "id-2" ? 1 : 0,
    }));
    const r = await lancer();
    expect(r).toMatchObject({ ok: true, renvoyes: 1, destinataires: 1, irrecuperables: 0 });
    expect(d.getJob).toHaveBeenCalledTimes(1);
    expect(d.getJob).toHaveBeenCalledWith("job-2");
    expect(d.updateMany.mock.calls[0]![0].where).toEqual({ id: "id-1", status: "failed" });
  });
});

/**
 * La base est simulée : on applique ici la clause `OR` reçue avec la logique à TROIS valeurs de SQL
 * (`NOT` sur une colonne NULL ne rend pas vrai), sans quoi la perte des lignes sans motif serait
 * invisible.
 */
type Clause = { error?: null | { startsWith: string }; NOT?: Clause; AND?: Clause[] };
const evaluer = (c: Clause, error: string | null): boolean | null => {
  if (c.AND) {
    const v = c.AND.map((x) => evaluer(x, error));
    return v.includes(false) ? false : v.includes(null) ? null : true;
  }
  if (c.NOT) {
    const v = evaluer(c.NOT, error);
    return v === null ? null : !v;
  }
  if (c.error === null) return error === null;
  return error === null ? null : error.startsWith(c.error!.startsWith);
};

describe("lien de signature refusé : jamais dans le lot", () => {
  const base = [
    { ...ligne(1), error: MOTIF_LIEN_REFUSE_AU_RENDU },
    { ...ligne(2), error: `${MOTIF_LIEN_REFUSE_AU_RENDU} | renvoi : Job purgé de la file.` },
    { ...ligne(3), error: null },
    ligne(4),
    { ...ligne(5), error: MOTIF_LIEN_RETIRE_AU_DEPART },
  ];
  const lire = async (a: unknown) => {
    const { OR } = (a as { where: { OR?: Clause[] } }).where;
    return base.filter((l) => !OR || OR.some((c) => evaluer(c, l.error) === true));
  };

  it("les exclut, et reprend toujours la ligne sans motif", async () => {
    d.findMany.mockImplementation(lire);

    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      jusquA: AFFICHAGE,
      attendus: 4,
    });

    expect(r).toMatchObject({ ok: true, renvoyes: 2 });
    expect(d.getJob.mock.calls.map((c) => c[0])).toEqual(["job-3", "job-4"]);
    expect(d.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "emails.renvoi_motif_precedent",
        changes: { motifs: [{ ligne: "id-4", motif: "535" }] },
      }),
    );
  });

  it("le nombre annoncé à l'écran applique le même filtre", async () => {
    d.findMany.mockResolvedValue([]);
    await resumerEchecsRenvoyables("admin");
    const [premier] = d.findMany.mock.calls[0] as [{ where: { OR?: Clause[] } }];
    expect(premier.where.OR).toEqual([
      { error: null },
      {
        AND: [
          { NOT: { error: { startsWith: MOTIF_LIEN_REFUSE_AU_RENDU } } },
          { NOT: { error: { startsWith: MOTIF_LIEN_RETIRE_AU_DEPART } } },
        ],
      },
    ]);
  });
});
