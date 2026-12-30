// Double envoi du formulaire de contact, sur vrai Postgres : deux serveurs à la fois, demandes
// différentes, pièces jointes, panne au milieu puis nouvel essai. E-mails et alertes simulés : on
// compte leurs identifiants, car un identifiant déjà connu ne repart pas.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { decryptPii } from "@/lib/pii-crypto";

const h = vi.hoisted(() => ({
  emails: [] as Array<{ gabarit: string; jobId: string | undefined }>,
  alertes: [] as string[],
  urls: [] as string[],
  turnstile: vi.fn(async () => true),
  avantCrm: vi.fn(async () => undefined as unknown),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "essai" }),
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: h.turnstile }));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async (
    gabarit: string,
    _a: string,
    _l: string,
    _p: unknown,
    o?: { jobId?: string },
  ) => {
    h.emails.push({ gabarit, jobId: o?.jobId });
    return { enqueued: true };
  },
}));
vi.mock("@/server/notifications/apres-reponse", () => ({
  notifyApresReponse: (e: { dedupKey?: string }) => h.alertes.push(e.dedupKey ?? "sans clé"),
}));
vi.mock("@/server/crm-sync", async (original) => {
  const reel = await original<typeof import("@/server/crm-sync")>();
  return {
    ...reel,
    syncFormSubmissionToCrm: async (i: Parameters<typeof reel.syncFormSubmissionToCrm>[0]) => {
      await h.avantCrm();
      return reel.syncFormSubmissionToCrm(i);
    },
  };
});
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  // Aucun objet n'arrive jamais : la fin d'envoi range les pièces « non reçues ».
  enteteObjetR2: async () => null,
  deleteFromR2: async () => undefined,
  signerEnvoiDirectR2: async (cle: string) => {
    h.urls.push(cle);
    return `https://stockage.invalid/${cle}`;
  },
}));

const BASE_JETABLE = /@(localhost|127\.0\.0\.1):\d+\/axion_ia_ci(\?|$)/.test(
  process.env["DATABASE_URL"] ?? "",
);
const dbBound = BASE_JETABLE ? describe : describe.skip;

type Envoyer = (
  fd: FormData,
) => Promise<import("@/features/unified-contact/traiter").UnifiedContactState>;

/** Un serveur à part : ses propres modules, donc aucune mémoire commune avec les autres. */
async function serveur(): Promise<Envoyer> {
  vi.resetModules();
  const m = await import("@/features/unified-contact/traiter");
  return (fd) => m.traiterContactUnifie(fd);
}

let email = "";
function demande(champs: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const tout = {
    type: "autre",
    nom: "Camille Essai",
    email,
    telephone: "+33 6 39 98 12 34",
    ville: "Lyon",
    message: "Bonjour, je souhaite un échange sur nos devis.",
    consent: "true",
    locale: "fr",
    ...champs,
  };
  for (const [k, v] of Object.entries(tout)) fd.set(k, v);
  return fd;
}
const PIECES = {
  piecesAnnoncees: JSON.stringify([
    { nom: "cahier.pdf", taille: 1200 },
    { nom: "plan.pdf", taille: 3400 },
  ]),
};
const uniques = (l: Array<string | undefined>) => new Set(l).size;

dbBound("Contact : la même demande envoyée deux fois", () => {
  const db = async () => (await import("@/lib/prisma")).prisma;
  const lignes = async () => {
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    return (await db()).submission.findMany({
      where: { contactEmailHash: hashEmailForLookup(email) },
      include: { piecesJointes: true },
      orderBy: { submittedAt: "asc" },
    });
  };

  beforeEach(() => {
    process.env["PII_ENCRYPTION_KEY"] = "b".repeat(64);
    process.env["IP_HASH_SALT"] = "sel-essai-".repeat(4);
    process.env["CRM_SYNC_ENABLED"] = "true";
    email = `double-${randomUUID().slice(0, 8)}@axion-ia-test.invalid`;
    h.emails.length = h.alertes.length = h.urls.length = 0;
    h.turnstile.mockReset().mockResolvedValue(true);
    h.avantCrm.mockReset().mockResolvedValue(undefined);
  });
  afterAll(async () => (await db()).$disconnect());

  async function uneSeuleFois(id: string) {
    const prisma = await db();
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const personKey = hashEmailForLookup(email)!;
    expect(await prisma.consentEvent.count({ where: { personKey } })).toBe(1);
    expect(
      await prisma.crmSyncOutbox.count({ where: { subjectRef: `site:submission:${id}` } }),
    ).toBe(1);
    expect(uniques(h.alertes)).toBe(1);
  }

  it("double clic sur le même serveur : une ligne, un e-mail, une alerte, la même réponse", async () => {
    const envoyer = await serveur();
    const [a, b] = await Promise.all([envoyer(demande()), envoyer(demande())]);
    const [ligne, ...autres] = await lignes();
    expect(autres).toEqual([]);
    expect(a).toEqual({ ok: true, submissionId: ligne!.id });
    expect(b).toEqual(a);
    expect(h.emails).toHaveLength(1);
    expect(h.alertes).toHaveLength(1);
    await uneSeuleFois(ligne!.id);
  });

  it("deux serveurs à la fois : une ligne, aucune suite en double, la même réponse", async () => {
    const [un, deux] = [await serveur(), await serveur()];
    const [a, b] = await Promise.all([un(demande()), deux(demande())]);
    const [ligne, ...autres] = await lignes();
    expect(autres).toEqual([]);
    expect(a).toEqual({ ok: true, submissionId: ligne!.id });
    expect(b).toEqual(a);
    expect(uniques(h.emails.map((e) => e.jobId))).toBe(1);
    expect(h.emails[0]!.jobId).toBe(`accuse-contact-${ligne!.id}`);
    await uneSeuleFois(ligne!.id);
  });

  it("deux demandes différentes à la fois : deux lignes, deux accusés, deux alertes", async () => {
    const envoyer = await serveur();
    const autreMessage = { message: "Bonjour, ma seconde question porte sur la formation." };
    const r = await Promise.all([
      envoyer(demande()),
      envoyer(demande(autreMessage)),
      envoyer(demande({ telephone: "+33 6 39 98 56 78" })),
    ]);
    expect(r.every((x) => x.ok)).toBe(true);
    const l = await lignes();
    expect(l).toHaveLength(3);
    expect(l.map((x) => (x.details as { message: string }).message)).toContain(
      autreMessage.message,
    );
    expect(l.map((x) => decryptPii(x.contactPhone))).toContain("+33639985678");
    expect(uniques(h.emails.map((e) => e.jobId))).toBe(3);
    expect(uniques(h.alertes)).toBe(3);
  });

  it("la même demande plus tard, ou après une mise à la corbeille : une nouvelle ligne", async () => {
    const envoyer = await serveur();
    await envoyer(demande());
    const prisma = await db();
    const [premiere] = await lignes();
    await prisma.submission.update({
      where: { id: premiere!.id },
      data: { submittedAt: new Date(Date.now() - 6 * 60_000) },
    });
    await envoyer(demande());
    const [, seconde] = await lignes();
    await prisma.submission.update({ where: { id: seconde!.id }, data: { deletedAt: new Date() } });
    await envoyer(demande());
    expect(await lignes()).toHaveLength(3);
  });

  it("pièces jointes : deux onglets mènent aux mêmes pièces, avec le même jeton", async () => {
    const [un, deux] = [await serveur(), await serveur()];
    const [a, b] = await Promise.all([un(demande(PIECES)), deux(demande(PIECES))]);
    const [ligne, ...autres] = await lignes();
    expect(autres).toEqual([]);
    expect(ligne!.piecesJointes).toHaveLength(2);
    if (!a.ok || !b.ok) throw new Error("un envoi a échoué");
    expect(a.envoiPieces?.envois).toHaveLength(2);
    expect(b).toEqual(a);
    // Chaque URL rendue vise bien l'objet qui sera contrôlé.
    const cles = new Map(ligne!.piecesJointes.map((p) => [p.id, p.cleStockage]));
    for (const e of b.envoiPieces!.envois) {
      expect(e.url).toBe(`https://stockage.invalid/${cles.get(e.id)}`);
    }
    // L'accusé attend les fichiers.
    expect(h.emails).toEqual([]);
  });

  it("second onglet pendant le contrôle du premier : il attend, et dit la pièce reçue", async () => {
    const a = await (await serveur())(demande(PIECES));
    if (!a.ok || !a.envoiPieces) throw new Error("aucune pièce ouverte");
    const { finaliserPiecesJointes } = await import("@/server/contact/pieces-jointes");
    const prisma = await db();
    const where = { submissionId: a.submissionId };
    await prisma.submissionAttachment.updateMany({ where, data: { statut: "controle" } });
    const second = finaliserPiecesJointes(a.submissionId, a.envoiPieces.jeton);
    await new Promise((suite) => setTimeout(suite, 200));
    await prisma.submissionAttachment.updateMany({ where, data: { statut: "recue" } });
    const bilan = await second;
    expect(bilan.controlees).toBe(false);
    expect(bilan.pieces.map((p) => p.statut)).toEqual(["recue", "recue"]);
  });

  it("pièces déjà reçues : le second envoi ne signe rien et n'envoie pas d'accusé sans leur nombre", async () => {
    const envoyer = await serveur();
    const a = await envoyer(demande(PIECES));
    const prisma = await db();
    await prisma.submissionAttachment.updateMany({
      where: { submissionId: a.ok ? a.submissionId : "" },
      data: { statut: "recue" },
    });
    h.urls.length = 0;
    const b = await (await serveur())(demande(PIECES));
    expect(b).toEqual({ ok: true, submissionId: a.ok ? a.submissionId : "" });
    expect(h.urls).toEqual([]);
    expect(h.emails).toEqual([]);
    expect((await lignes())[0]!.piecesJointes).toHaveLength(2);
  });

  it("fichier corrigé, même nom et même taille : une autre demande ; inchangé : la même", async () => {
    const piece = (modifie: number) => ({
      piecesAnnoncees: JSON.stringify([{ nom: "tarifs.csv", taille: 1200, modifie }]),
    });
    const envoyer = await serveur();
    const a = await envoyer(demande(piece(1_000)));
    expect(await (await serveur())(demande(piece(1_000)))).toEqual(a);
    expect(await lignes()).toHaveLength(1);
    const b = await (await serveur())(demande(piece(2_000)));
    expect(b.ok && b.envoiPieces?.envois).toHaveLength(1);
    expect(await lignes()).toHaveLength(2);
  });

  it("pièce non reçue au premier envoi : le second peut la redéposer, la reçue ne repart pas", async () => {
    const a = await (await serveur())(demande(PIECES));
    if (!a.ok || !a.envoiPieces) throw new Error("aucune pièce ouverte");
    const { finaliserPiecesJointes } = await import("@/server/contact/pieces-jointes");
    const premier = await finaliserPiecesJointes(a.submissionId, a.envoiPieces.jeton);
    expect(premier.pieces.map((p) => p.statut)).toEqual(["non_recue", "non_recue"]);
    const prisma = await db();
    // La première est arrivée, la seconde non.
    await prisma.submissionAttachment.update({
      where: { id: a.envoiPieces.envois[0]!.id },
      data: { statut: "recue" },
    });
    h.urls.length = 0;
    const b = await (await serveur())(demande(PIECES));
    if (!b.ok || !b.envoiPieces) throw new Error("rien à redéposer");
    expect(b.piecesNonRecues).toBeUndefined();
    expect(b.envoiPieces.jeton).toBe(a.envoiPieces.jeton);
    expect(b.envoiPieces.envois.map((e) => e.id)).toEqual(a.envoiPieces.envois.map((e) => e.id));
    expect(b.envoiPieces.envois.map((e) => e.url !== "")).toEqual([false, true]);
    const [ligne, ...autres] = await lignes();
    expect(autres).toEqual([]);
    const parId = new Map(ligne!.piecesJointes.map((p) => [p.id, p]));
    const rouverte = parId.get(b.envoiPieces.envois[1]!.id)!;
    expect(rouverte.statut).toBe("attendue");
    expect(b.envoiPieces.envois[1]!.url).toBe(`https://stockage.invalid/${rouverte.cleStockage}`);
  });

  it("premier envoi sans vérification, second vérifié : les pièces passent, un seul accusé", async () => {
    h.turnstile.mockResolvedValueOnce(false);
    const a = await (await serveur())(demande(PIECES));
    expect(a).toMatchObject({ ok: true, piecesNonRecues: 2 });
    const b = await (await serveur())(demande(PIECES));
    expect(b.ok && b.envoiPieces?.envois).toHaveLength(2);
    const [ligne, ...autres] = await lignes();
    expect(autres).toEqual([]);
    const details = ligne!.details as Record<string, unknown>;
    expect(details["accuseDiffere"]).toBe("contact-confirmed");
    expect(details["piecesJointesNonRecues"]).toBeUndefined();
    expect(details["message"]).toContain("nos devis");
    expect(h.emails.map((e) => e.jobId)).toEqual([`accuse-contact-${ligne!.id}`]);
  });

  it("serveur arrêté juste après l'enregistrement : le nouvel essai fait partir les suites", async () => {
    // Le premier serveur ne revient jamais : ni alerte, ni accusé.
    h.avantCrm.mockImplementationOnce(() => new Promise(() => {}));
    const premier = await serveur();
    void premier(demande());
    await vi.waitFor(async () => expect(await lignes()).toHaveLength(1));
    await vi.waitFor(() => expect(h.avantCrm).toHaveBeenCalledTimes(1));
    expect(h.emails).toEqual([]);
    expect(h.alertes).toEqual([]);

    const b = await (await serveur())(demande());
    const [ligne, ...autres] = await lignes();
    expect(autres).toEqual([]);
    expect(b).toEqual({ ok: true, submissionId: ligne!.id });
    expect(h.emails).toHaveLength(1);
    await uneSeuleFois(ligne!.id);
  });

  it("verrou en panne : la demande est créée quand même", async () => {
    const envoyer = await serveur();
    const prisma = await db();
    const panne = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("panne"));
    const muet = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect((await envoyer(demande())).ok).toBe(true);
    panne.mockRestore();
    muet.mockRestore();
    expect(await lignes()).toHaveLength(1);
  });

  it("base en panne pendant l'enregistrement : erreur dite, puis une seule demande", async () => {
    const envoyer = await serveur();
    const prisma = await db();
    const panne = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("panne"));
    const creation = vi
      .spyOn(prisma.submission, "create")
      .mockRejectedValueOnce(new Error("panne"));
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await envoyer(demande())).ok).toBe(false);
    expect(await lignes()).toEqual([]);
    panne.mockRestore();
    creation.mockRestore();
    muet.mockRestore();
    expect((await envoyer(demande())).ok).toBe(true);
    expect(await lignes()).toHaveLength(1);
    expect(h.emails).toHaveLength(1);
  });
});
