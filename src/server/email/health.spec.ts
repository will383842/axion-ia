/**
 * Tests — surveillance de la chaîne d'envoi (audit du 2026-08-16).
 *
 * Ce qui est vérifié ici n'est pas « la fonction compte bien » mais les trois
 * propriétés dont dépend la valeur de la surveillance :
 *
 *   1. elle CRIE quand il faut — sinon on retombe exactement dans le défaut
 *      qu'elle corrige, un silence indistinguable du calme ;
 *   2. elle NE CRIE PAS quand tout va bien — une alerte qui se déclenche pour
 *      rien est désarmée en trois jours, et c'est pire que pas d'alerte ;
 *   3. elle n'emprunte JAMAIS l'e-mail pour signaler une panne d'e-mail.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const countMock = vi.fn();
const findFirstMock = vi.fn();
/** Alerte au même message déjà fermée à la main. */
const alerteResolueMock = vi.fn();
const findManyMock = vi.fn();
const alerteMock = vi.fn();
const resoudreParCodeMock = vi.fn();
const alerteUpdateManyMock = vi.fn();
const notifyMock = vi.fn();
const alerteFindManyMock = vi.fn();
const alerteUpdateMock = vi.fn();
const reponseLueMock = vi.fn();

// Le battement du webhook lit Redis. Sans cette doublure, les tests mesurent
// un vrai client absent : la lecture est bornée à 1,5 s (cf.
// `webhook-battement.ts`), mais neuf tests à 1,5 s dépassent le délai de
// vitest. On simule donc la lecture, comme prisma l'est juste en dessous.
vi.mock("@/lib/redis", () => ({
  // Des appels signés arrivent et aucun n'a été refusé.
  redis: {
    get: vi.fn(async (cle: string) =>
      cle === "zeptomail:webhook:dernier-appel" ? "2026-01-01T00:00:00.000Z" : null,
    ),
    set: vi.fn(async () => "OK"),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      count: (...a: unknown[]) => countMock(...a),
      findFirst: (...a: unknown[]) => findFirstMock(...a),
      findMany: (...a: unknown[]) => findManyMock(...a),
    },
    submissionReply: { findUnique: (...a: unknown[]) => reponseLueMock(...a) },
    jobApplicationReply: { findUnique: (...a: unknown[]) => reponseLueMock(...a) },
    // ⚠️ Present ici parce que la sonde RELACHE les accuses de notification
    // pendant une panne de chaine. Sans ce doublon, l appel partirait en
    // TypeError avale par le fail-soft : le test resterait vert en ne mesurant
    // plus rien.
    alerteSysteme: {
      updateMany: (...a: unknown[]) => alerteUpdateManyMock(...a),
      findFirst: (...a: unknown[]) => alerteResolueMock(...a),
      findMany: (...a: unknown[]) => alerteFindManyMock(...a),
      update: (...a: unknown[]) => alerteUpdateMock(...a),
    },
  },
}));
// ⚠️ `creerOuActualiser` DOIT figurer ici : la sonde l'importe depuis le
// 2026-09-17, et un module doublé sans l'un de ses exports rend `undefined` —
// donc un `TypeError` avalé par le `catch` fail-soft, c'est-à-dire un fichier
// entier vert qui ne mesure plus rien.
// ⚠️ DEUX exports, UN seul espion — et c'est assumé : ce fichier mesure CE QUI
// EST PUBLIE (code, titre, message, metadonnees), pas PAR QUELLE PORTE. La
// difference entre dedupliquer et rafraichir est gardee la ou elle vit,
// dans `alertes-service.spec.ts`. Les nommer `alerteMock` plutot que
// `creerOuDedupMock` evite de laisser croire a une distinction que ce doublon
// ne peut pas faire.
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => alerteMock(...a),
  // Alertes PAR RÉPONSE (avec cible) doublées à part : leur retour décide de l'annonce.
  creerOuActualiser: (a: { cibleId?: string }) =>
    a.cibleId === undefined ? alerteMock(a) : dedupMock(a),
  resoudreAlertesParCode: (...a: unknown[]) => resoudreParCodeMock(...a),
}));
vi.mock("@/server/notifications", () => ({
  notify: (...a: unknown[]) => notifyMock(...a),
}));

const veilleMock = vi.fn();
const dedupMock = vi.fn();
interface Alerte {
  id: string;
  code: string;
  cibleId?: string;
  cibleType?: string;
  titre?: string;
  message: string;
  resolue: boolean;
  metadata?: Record<string, unknown>;
}
/** Table des alertes simulée (celles qui ont une cible). */
const alertes = new Map<string, Alerte>();
const captureMessageMock = vi.fn();
const captureExceptionMock = vi.fn();
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerMessage: (...a: unknown[]) => captureMessageMock(...a),
  capturerException: (...a: unknown[]) => captureExceptionMock(...a),
}));
// La veille des réponses (W1-S2) est importée dynamiquement par la sonde : on la double, son
// propre fichier de tests la mesure.
vi.mock("./veille-reponses-en-cours", () => ({
  veillerReponsesEnCours: (...a: unknown[]) => veilleMock(...a),
  // Lot 6 : la veille des e-mails manuels a son propre fichier de tests (PostgreSQL réel).
  veillerEmailsManuels: async () => ({
    closes: [],
    reparees: 0,
    tracesSansCloture: [],
    mesureImpossible: false,
  }),
}));

import {
  verifierSanteEmails,
  SEUIL_ECHECS,
  FENETRE_ECHECS_H,
  AGE_BLOCAGE_MIN,
  whereEnvoisBloques,
  whereEchecsDeLaSerie,
  retablissementProuve,
} from "./health";
import { SEUIL_ECHECS_CONSECUTIFS, SERIE_VIDE } from "./serie-echecs";
import { normaliserCibleId } from "@/lib/alertes/cible-id";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import { MOTIF_ISSUE_INCONNUE, MOTIF_REDIS_INDISPONIBLE } from "@/lib/email/reponse-manuelle-etat";

/**
 * `count` est appelé TROIS fois depuis le 2026-08-31 : échecs, bloqués, puis
 * rebonds. Le troisième argument est optionnel pour ne pas réécrire les appels
 * existants, dont aucun ne portait sur les rebonds.
 */
function compteurs(echecs: number, bloques: number, rebonds = 0): void {
  countMock
    .mockResolvedValueOnce(echecs)
    .mockResolvedValueOnce(bloques)
    .mockResolvedValueOnce(rebonds);
}

/** Le dernier envoi RÉUSSI, et les échecs qui le suivent. */
function serie(dernierSucces: Date | null, echecs: readonly unknown[]): void {
  findFirstMock.mockResolvedValue(dernierSucces ? { sentAt: dernierSucces } : null);
  findManyMock.mockResolvedValue(echecs);
}

const T = new Date("2026-09-17T08:40:00.000Z");
const echecLigne = (recipient: string, heures: number, error = "535 Authentication Failed") => ({
  recipient,
  template: "candidature-accuse-reception",
  error,
  failedAt: new Date(T.getTime() - heures * 3600_000),
  createdAt: new Date(T.getTime() - heures * 3600_000),
});

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env["DATABASE_URL"];
  // Par défaut : un envoi a réussi il y a une minute, aucun échec derrière.
  // Sans cette ligne, chaque test hériterait d'une série indéfinie — vraie,
  // mais sans rapport avec ce qu'il mesure.
  serie(new Date(T.getTime() - 60_000), []);
  resoudreParCodeMock.mockResolvedValue(0);
  alerteUpdateManyMock.mockResolvedValue({ count: 0 });
  // 🔑 Par défaut, on se place dans le cas où la détection de rebonds EST
  // branchée. Sans cette ligne, chaque test hériterait de l'alerte
  // `emails_rebonds_non_detectes` — vraie, mais sans rapport avec ce qu'il
  // mesure. L'absence de clé se teste explicitement, dans son propre bloc.
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "cle-de-test";
  alerteMock.mockResolvedValue(null);
  notifyMock.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  alertes.clear();
  // Doublon fidèle de `creerOuActualiser` : `null` seulement si le message n'a pas bougé.
  dedupMock.mockImplementation(async (a: Alerte) => {
    const cle = `${a.code}:${a.cibleId}`;
    const avant = alertes.get(cle);
    if (avant && !avant.resolue && avant.message === a.message) return null;
    // Comme le vrai service : la colonne `cible_id` porte l'identifiant normalisé.
    const cibleId = a.cibleId === undefined ? undefined : normaliserCibleId(a.cibleId);
    alertes.set(cle, { ...a, ...(cibleId ? { cibleId } : {}), id: cle, resolue: false });
    return { id: cle };
  });
  alerteFindManyMock.mockImplementation(
    async (a: { where: { code?: string | { in: string[] }; resolue?: boolean } }) =>
      [...alertes.values()].filter(
        (x) =>
          (a.where.code === undefined ||
            (typeof a.where.code === "string"
              ? x.code === a.where.code
              : a.where.code.in.includes(x.code as string))) &&
          (a.where.resolue === undefined || x.resolue === a.where.resolue),
      ),
  );
  alerteUpdateMock.mockImplementation(async (a: { where: { id: string }; data: object }) => {
    const x = alertes.get(a.where.id);
    if (x) alertes.set(a.where.id, { ...x, ...a.data });
    return {};
  });
  alerteResolueMock.mockResolvedValue(null);
  veilleMock.mockResolvedValue({
    enFileDepuisTrop: [],
    perduesCloses: [],
    interrompuesSansAlerte: [],
    mesureImpossible: false,
    redis: { politique: "noeviction", aof: true },
  });
});

describe("verifierSanteEmails — quand tout va bien", () => {
  it("ne lève rien sur une chaîne saine", async () => {
    compteurs(0, 0);
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toEqual([]);
    expect(alerteMock).not.toHaveBeenCalled();
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("tolère un échec isolé — un rebond n'est pas une panne de chaîne", async () => {
    compteurs(SEUIL_ECHECS - 1, 0);
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toEqual([]);
    expect(alerteMock).not.toHaveBeenCalled();
  });
});

/**
 * 🔴 Le zéro qui ne mesurait rien — corrigé le 2026-08-31.
 *
 * `bounced` n'est écrit que par `/api/zeptomail/webhook`, et cette route sort
 * en `skipped: not_configured` avant de rien lire quand la clé manque. Mesuré
 * en production : 141 e-mails `sent`, 0 `bounced` — un zéro qui se lisait
 * « aucun destinataire injoignable » alors qu'il fallait lire « je n'ai aucun
 * moyen de le savoir ». Un rebond dur sur l'adresse d'un prospect, donc sur une
 * confirmation de rendez-vous ou une convocation, était strictement invisible.
 */
describe("verifierSanteEmails — les rebonds", () => {
  it("🔴 crie quand AUCUN rebond ne peut être détecté, faute de clé de webhook", async () => {
    delete process.env["ZEPTOMAIL_WEBHOOK_KEY"];
    compteurs(0, 0, 0);

    const r = await verifierSanteEmails();

    expect(r.detectionRebondsDebranchee).toBe(true);
    expect(r.alertesLevees).toContain("emails_rebonds_non_detectes");
    expect(alerteMock).toHaveBeenCalled();
  });

  it("ne crie plus une fois la clé posée, et compte alors réellement", async () => {
    compteurs(0, 0, 0);

    const r = await verifierSanteEmails();

    expect(r.detectionRebondsDebranchee).toBe(false);
    expect(r.alertesLevees).toEqual([]);
  });

  it("un seul rebond suffit à alerter — il est définitif, là où un échec se rejoue", async () => {
    compteurs(0, 0, 1);

    const r = await verifierSanteEmails();

    expect(r.rebondsRecents).toBe(1);
    expect(r.alertesLevees).toContain("emails_rebonds");
  });

  it("🔑 CONTRE-TÉMOIN : sans clé, on n'annonce PAS un compte de rebonds rassurant", async () => {
    // Le piège serait de lever l'alerte « instrument débranché » ET de laisser
    // croire, par un `rebondsRecents: 0` d'apparence normale, qu'on a compté.
    // Les deux alertes s'excluent : tant que l'instrument est débranché, le
    // compteur n'est pas une mesure et ne doit pas déclencher son alerte à lui.
    delete process.env["ZEPTOMAIL_WEBHOOK_KEY"];
    compteurs(0, 0, 0);

    const r = await verifierSanteEmails();

    expect(r.alertesLevees).not.toContain("emails_rebonds");
    expect(r.detectionRebondsDebranchee).toBe(true);
  });
});

/**
 * L'alerte « N rejeté(s) sur 24 h » restait ouverte des semaines. Elle se ferme quand la période est
 * passée, à condition que chaque rebond qu'elle résumait soit suivi par sa propre alerte.
 */
describe("verifierSanteEmails — l'alerte « rejetés sur 24 h » après sa période", () => {
  const ADRESSE = "a@exemple.fr";
  const cible = cibleIdAlerteDepuisEmpreinte(hashEmailForLookup(ADRESSE)!);
  const poser = (code: string, cibleId?: string) =>
    alertes.set(code, {
      id: code,
      code,
      message: "Texte.",
      resolue: false,
      createdAt: new Date(T.getTime() - 5 * 86_400_000),
      ...(cibleId ? { cibleId } : {}),
    } as Alerte);
  const rebonds = (lignes: object[]) =>
    findManyMock.mockImplementation(async (a: { where: { status?: string } }) =>
      a.where.status === "bounced" ? lignes : [],
    );

  it("se ferme si chaque rebond dur a son alerte, avec un message daté", async () => {
    compteurs(0, 0, 0);
    poser("emails_rebonds");
    poser("email_rebond_dur", cible);
    rebonds([{ recipient: ADRESSE, bounceType: "hard" }]);
    const r = await verifierSanteEmails(T);
    expect(r.alertesResolues).toContain("emails_rebonds");
    expect(alertes.get("emails_rebonds")).toMatchObject({ resolue: true });
    expect(alertes.get("emails_rebonds")?.message).toMatch(/^Texte\. Rétabli le /);
    expect(alertes.get("email_rebond_dur")?.resolue).toBe(false);
  });

  const relais = () =>
    expect(alerteMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: "email_rebond_dur", cibleType: "EmailLog" }),
    );

  it.each([
    ["résolue AVANT ce rebond : une nouvelle alerte le suit", -3, true],
    ["résolue APRÈS ce rebond : le cas a été traité", -1, false],
  ])("alerte de rebond %s", async (_nom, heures, relayee) => {
    compteurs(0, 0, 0);
    poser("emails_rebonds");
    poser("email_rebond_dur", cible);
    Object.assign(alertes.get("email_rebond_dur")!, {
      resolue: true,
      resolueAt: new Date(T.getTime() + heures * 3600_000),
    });
    rebonds([
      { recipient: ADRESSE, bounceType: "hard", bouncedAt: new Date(T.getTime() - 2 * 3600_000) },
    ]);
    await verifierSanteEmails(T);
    expect(alertes.get("emails_rebonds")?.resolue).toBe(true);
    if (relayee) relais();
    else expect(alerteMock).not.toHaveBeenCalled();
  });

  it("un rebond temporaire ne retient pas le résumé", async () => {
    compteurs(0, 0, 0);
    poser("emails_rebonds");
    rebonds([{ recipient: ADRESSE, bounceType: "soft" }]);
    await verifierSanteEmails(T);
    expect(alertes.get("emails_rebonds")?.resolue).toBe(true);
  });

  it("un rebond dur sans alerte reçoit la sienne avant que le résumé se ferme", async () => {
    compteurs(0, 0, 0);
    poser("emails_rebonds");
    rebonds([{ recipient: "b@exemple.fr", bounceType: "hard" }]);
    await verifierSanteEmails(T);
    expect(alertes.get("emails_rebonds")?.resolue).toBe(true);
    relais();
  });

  it("reste ouverte si cette alerte ne peut pas être créée", async () => {
    compteurs(0, 0, 0);
    poser("emails_rebonds");
    rebonds([{ recipient: "b@exemple.fr", bounceType: "hard" }]);
    alerteMock.mockRejectedValueOnce(new Error("base"));
    await verifierSanteEmails(T);
    expect(alertes.get("emails_rebonds")?.resolue).toBe(false);
  });

  it("reste ouverte si la lecture des rebonds échoue, ou si la détection est débranchée", async () => {
    compteurs(0, 0, 0);
    poser("emails_rebonds");
    findManyMock.mockImplementation(async (a: { where: { status?: string } }) => {
      if (a.where.status === "bounced") throw new Error("base");
      return [];
    });
    await verifierSanteEmails(T);
    expect(alertes.get("emails_rebonds")?.resolue).toBe(false);

    delete process.env["ZEPTOMAIL_WEBHOOK_KEY"];
    compteurs(0, 0, 0);
    rebonds([]);
    await verifierSanteEmails(T);
    expect(alertes.get("emails_rebonds")?.resolue).toBe(false);
  });
});

describe("verifierSanteEmails — quand la chaîne casse", () => {
  it("lève « emails_en_echec » au seuil", async () => {
    compteurs(SEUIL_ECHECS, 0);
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toContain("emails_en_echec");
    expect(alerteMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: "emails_en_echec", niveau: "critique" }),
    );
  });

  // 🔴 Le cas que RIEN ne pouvait voir avant ce chantier : la file n'est pas
  // consommée, donc aucun envoi n'échoue — il ne se passe simplement rien.
  it("lève « emails_bloques_en_file » dès UN seul envoi jamais traité", async () => {
    compteurs(0, 1);
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toContain("emails_bloques_en_file");
    expect(alerteMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: "emails_bloques_en_file", niveau: "critique" }),
    );
  });

  it("lève les deux alertes quand les deux symptômes coexistent", async () => {
    compteurs(SEUIL_ECHECS + 5, 3);
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toEqual(["emails_en_echec", "emails_bloques_en_file"]);
    expect(notifyMock).toHaveBeenCalledTimes(2);
  });
});

/**
 * 🔴 L'incident du 2026-09-15 — 43 heures, 19 échecs, personne de prévenu.
 *
 * Ce bloc garde les trois propriétés qui manquaient, et RIEN d'autre :
 *   1. une série d'échecs consécutifs lève une alerte, même quand le taux sur
 *      six heures ne l'aurait jamais levée (week-end, file calme) ;
 *   2. l'alerte ouverte est RAFRAÎCHIE à chaque passage — sinon son titre reste
 *      figé sur le compte du premier tour et, comme aucun de ces codes ne se
 *      referme seul, toutes les pannes suivantes sont dé-dupliquées en silence ;
 *   3. elle se referme d'elle-même, mais seulement sur PREUVE POSITIVE.
 */
describe("verifierSanteEmails — la série d'échecs consécutifs", () => {
  it("🔴 lève « emails_echecs_consecutifs » au troisième échec d'affilée", async () => {
    compteurs(0, 0);
    serie(new Date(T.getTime() - 40 * 3600_000), [
      echecLigne("a@exemple.fr", 30),
      echecLigne("b@exemple.fr", 20),
      echecLigne("c@exemple.fr", 10),
    ]);

    const r = await verifierSanteEmails(T);

    expect(r.serieEchecs.chaine).toBe(SEUIL_ECHECS_CONSECUTIFS);
    expect(r.alertesLevees).toContain("emails_echecs_consecutifs");
    expect(alerteMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: "emails_echecs_consecutifs", niveau: "critique" }),
    );
  });

  it("🔴 crie là où le TAUX sur 6 h se serait tu — trois échecs espacés de 10 h", async () => {
    // `echecsRecents` vaut 0 : aucune fenêtre de six heures n'en contient trois.
    // C'est exactement le cas que l'ancien critère ne pouvait pas voir.
    compteurs(0, 0);
    serie(new Date(T.getTime() - 40 * 3600_000), [
      echecLigne("a@exemple.fr", 30),
      echecLigne("b@exemple.fr", 20),
      echecLigne("c@exemple.fr", 10),
    ]);

    const r = await verifierSanteEmails(T);

    expect(r.echecsRecents, "le taux ne voit rien, et c'est le point").toBe(0);
    expect(r.alertesLevees).not.toContain("emails_en_echec");
    expect(r.alertesLevees).toContain("emails_echecs_consecutifs");
  });

  it("dit COMBIEN de personnes et DEPUIS QUAND, dans le message et les métadonnées", async () => {
    compteurs(0, 0);
    serie(new Date(T.getTime() - 44 * 3600_000), [
      echecLigne("a@exemple.fr", 43),
      echecLigne("b@exemple.fr", 20),
      echecLigne("c@exemple.fr", 1),
    ]);

    await verifierSanteEmails(T);

    const appel = alerteMock.mock.calls.find(
      (c) => (c[0] as { code: string }).code === "emails_echecs_consecutifs",
    )?.[0] as { titre: string; message: string; metadata: Record<string, unknown> };

    expect(appel.titre).toContain("3 destinataires");
    expect(appel.message).toContain("43 h");
    expect(appel.message).toContain("535");
    expect(appel.metadata["destinatairesDistincts"]).toBe(3);
  });

  it("🔴 trois rebonds d'ADRESSE d'affilée ne lèvent PAS la panne de chaîne", async () => {
    compteurs(0, 0);
    serie(new Date(T.getTime() - 40 * 3600_000), [
      echecLigne("mort@x.fr", 30, "550 5.1.1 User unknown"),
      echecLigne("parti@y.fr", 20, "550 5.1.1 Recipient address rejected"),
      echecLigne("plein@z.fr", 10, "552 5.2.2 Mailbox full"),
    ]);

    const r = await verifierSanteEmails(T);

    expect(r.serieEchecs.total).toBe(3);
    expect(r.serieEchecs.destinataire).toBe(3);
    expect(r.alertesLevees).not.toContain("emails_echecs_consecutifs");
  });

  it("🔴 RAFRAÎCHIT l'alerte ouverte au lieu de la dé-dupliquer en silence", async () => {
    // Le fusible qui ne fondait qu'une fois : `creerOuDedup` rend `null` dès
    // qu'une alerte du même code est ouverte, et aucun de ces codes ne se
    // referme tout seul. Le compte affiché restait donc celui du premier
    // passage — 3 — pendant que la panne montait à 19.
    compteurs(0, 0);
    serie(
      new Date(T.getTime() - 44 * 3600_000),
      Array.from({ length: 19 }, (_, i) => echecLigne(`c${i}@exemple.fr`, 43 - i * 2)),
    );

    await verifierSanteEmails(T);

    const appel = alerteMock.mock.calls.find(
      (c) => (c[0] as { code: string }).code === "emails_echecs_consecutifs",
    )?.[0] as { titre: string; metadata: Record<string, unknown> };

    expect(
      appel.titre,
      "le titre doit porter le compte COURANT, pas celui du premier tour",
    ).toContain("19");
    expect(appel.metadata["chaine"]).toBe(19);
  });

  it("🔴 se referme d'elle-même quand les envois repartent", async () => {
    compteurs(0, 0);
    resoudreParCodeMock.mockResolvedValue(1);
    serie(new Date(T.getTime() - 60_000), []); // un succès, aucun échec derrière

    const r = await verifierSanteEmails(T);

    expect(resoudreParCodeMock).toHaveBeenCalledWith(["emails_echecs_consecutifs"]);
    expect(r.alertesResolues).toContain("emails_echecs_consecutifs");
  });

  it("🔑 CONTRE-TÉMOIN : ne referme RIEN tant qu'aucun envoi n'a réussi", async () => {
    // Refermer sur « je ne vois plus d'échec » effacerait l'alerte le jour où
    // plus RIEN ne s'envoie — le pire des cas, pas le meilleur.
    compteurs(0, 0);
    serie(null, []);

    const r = await verifierSanteEmails(T);

    expect(resoudreParCodeMock).not.toHaveBeenCalledWith(["emails_echecs_consecutifs"]);
    expect(r.alertesResolues).not.toContain("emails_echecs_consecutifs");
  });

  it("🔑 CONTRE-TÉMOIN : ne referme rien tant que la série dure", async () => {
    compteurs(0, 0);
    serie(new Date(T.getTime() - 40 * 3600_000), [echecLigne("a@exemple.fr", 1)]);

    const r = await verifierSanteEmails(T);

    expect(resoudreParCodeMock).not.toHaveBeenCalledWith(["emails_echecs_consecutifs"]);
    expect(r.alertesResolues).not.toContain("emails_echecs_consecutifs");
  });
});

/**
 * 🔴 CE QUI A RÉELLEMENT ÉCHOUÉ, MESURÉ EN PRODUCTION LE 2026-09-17.
 *
 * `alertes_systeme` portait UNE ligne `emails_en_echec` créée le 16/09 à 08:20 —
 * vingt minutes après la première panne — titre « 3 e-mails en échec sur 6 h »,
 * `resolue = false`, `notified_at = 17/09 07:00`. Et `email_logs` portait un
 * `qualiopi-alerte-interne` en **`failed`** au même horodatage.
 *
 * Donc : la détection a fonctionné et nommait déjà la cause. C'est la
 * NOTIFICATION qui a échoué — `enqueueEmail` réussit (Redis vivant, seul SMTP
 * mort), `notifierAlertesGroupees` garde son claim, et sa sélection exigeant
 * `notifiedAt: null`, l'alerte n'aurait plus JAMAIS été notifiée, même réparée.
 */
describe("l'accusé de notification, pendant une panne de chaîne", () => {
  it("🔴 RELÂCHE les accusés posés pendant la panne", async () => {
    compteurs(0, 0);
    alerteUpdateManyMock.mockResolvedValue({ count: 4 });
    serie(new Date(T.getTime() - 44 * 3600_000), [
      echecLigne("a@exemple.fr", 30),
      echecLigne("b@exemple.fr", 20),
      echecLigne("c@exemple.fr", 10),
    ]);

    const r = await verifierSanteEmails(T);

    expect(r.notificationsRelachees).toBe(4);
    const args = alerteUpdateManyMock.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(args.where).toMatchObject({ resolue: false, notifiedAt: { not: null } });
    expect(args.data["notifiedAt"]).toBeNull();
  });

  it("🔑 CONTRE-TÉMOIN : ne relâche RIEN quand la chaîne va bien", async () => {
    // Relâcher à chaque passage renverrait le même résumé tous les jours — le
    // bruit qui désarme, et l'exact contraire du but.
    compteurs(0, 0);
    serie(new Date(T.getTime() - 60_000), []);

    const r = await verifierSanteEmails(T);

    expect(alerteUpdateManyMock).not.toHaveBeenCalled();
    expect(r.notificationsRelachees).toBe(0);
  });

  it("un relâchement impossible ne fait pas tomber le cron", async () => {
    compteurs(0, 0);
    alerteUpdateManyMock.mockRejectedValue(new Error("base indisponible"));
    serie(new Date(T.getTime() - 44 * 3600_000), [
      echecLigne("a@exemple.fr", 30),
      echecLigne("b@exemple.fr", 20),
      echecLigne("c@exemple.fr", 10),
    ]);

    const r = await verifierSanteEmails(T);

    expect(r.notificationsRelachees).toBe(0);
    expect(r.alertesLevees).toContain("emails_echecs_consecutifs");
  });
});

describe("retablissementProuve — ce qui compte comme preuve, et ce qui n'en est pas", () => {
  const vide = { ...SERIE_VIDE };
  const avecAdresseMorte = { ...SERIE_VIDE, total: 1, destinataire: 1 };
  const avecPanne = { ...SERIE_VIDE, total: 1, chaine: 1 };

  it("🔴 EXIGE un succès RÉCENT — un vieux succès ne prouve rien", () => {
    // Le défaut exact : le renvoi en lot repasse les lignes en « en attente »,
    // la série tombe à zéro, et l'alerte CRITIQUE se refermait alors que le
    // relais était toujours mort — sur la foi d'un succès d'avant la panne.
    const vieux = new Date(T.getTime() - 48 * 3600_000);
    expect(retablissementProuve(vide, vieux, T)).toBe(false);

    const recent = new Date(T.getTime() - 60_000);
    expect(retablissementProuve(vide, recent, T)).toBe(true);
  });

  it("🔴 lit `chaine`, pas `total` — une adresse morte ne bloque pas la fermeture", () => {
    // Symétrique du précédent, et c'est le faux critique du 07→09/09 : lire
    // `total` laissait l'alerte « plus rien ne part » ouverte après réparation
    // parce qu'un seul rebond d'adresse subsistait dans la série.
    const recent = new Date(T.getTime() - 60_000);
    expect(retablissementProuve(avecAdresseMorte, recent, T)).toBe(true);
    expect(retablissementProuve(avecPanne, recent, T)).toBe(false);
  });

  it("🔑 CONTRE-TÉMOIN : sans aucun succès au journal, on ne referme jamais", () => {
    expect(retablissementProuve(vide, null, T)).toBe(false);
  });

  it("un succès daté dans le FUTUR ne referme rien", () => {
    expect(retablissementProuve(vide, new Date(T.getTime() + 3600_000), T)).toBe(false);
  });
});

describe("whereEchecsDeLaSerie — la borne de la série, éprouvée sur des lignes", () => {
  const succes = new Date("2026-09-15T13:00:00.000Z");

  /** Applique le `where` rendu à une ligne, comme le ferait la base. */
  function retenue(l: { failedAt: Date | null; createdAt: Date }, borne: Date | null): boolean {
    const w = whereEchecsDeLaSerie(borne);
    if (!w.OR) return true; // aucune borne : toute la table
    return w.OR.some((c) =>
      "createdAt" in c
        ? l.failedAt === null && l.createdAt > c.createdAt.gt
        : l.failedAt !== null && l.failedAt > c.failedAt.gt,
    );
  }

  it("retient les échecs POSTÉRIEURS au dernier succès", () => {
    const apres = { failedAt: new Date("2026-09-15T13:17:00.000Z"), createdAt: succes };
    expect(retenue(apres, succes)).toBe(true);
  });

  it("🔑 CONTRE-TÉMOIN : écarte ceux qui le PRÉCÈDENT — sinon la série ne se remet jamais à zéro", () => {
    const avant = { failedAt: new Date("2026-09-14T09:00:00.000Z"), createdAt: succes };
    expect(retenue(avant, succes)).toBe(false);
  });

  it("n'oublie pas les lignes anciennes sans failedAt — elles comptent par createdAt", () => {
    const heritee = { failedAt: null, createdAt: new Date("2026-09-15T14:00:00.000Z") };
    expect(retenue(heritee, succes)).toBe(true);
    const herriteeAvant = { failedAt: null, createdAt: new Date("2026-09-14T14:00:00.000Z") };
    expect(retenue(herriteeAvant, succes)).toBe(false);
  });

  it("sans aucun succès au journal, tout échec appartient à la série", () => {
    expect(whereEchecsDeLaSerie(null).OR).toBeUndefined();
  });
});

describe("verifierSanteEmails — les fenêtres interrogées", () => {
  it("cherche les échecs sur la fenêtre annoncée et les blocages sur l'âge annoncé", async () => {
    compteurs(0, 0);
    const maintenant = new Date("2026-08-16T12:00:00.000Z");
    await verifierSanteEmails(maintenant);

    const [appelEchecs, appelBloques] = countMock.mock.calls;
    expect((appelEchecs?.[0] as { where: { failedAt: { gte: Date } } }).where.failedAt.gte).toEqual(
      new Date(maintenant.getTime() - FENETRE_ECHECS_H * 3600_000),
    );
    // 🔴 2026-09-09 — cette assertion portait sur `where.createdAt.lt`, et
    // c'est CE QU'ELLE FIGEAIT qui était le défaut : la borne s'appliquait à la
    // date de CRÉATION, donc un envoi différé à J+7 comptait comme bloqué dès
    // la 16e minute. Le test était vert sur une condition fausse parce qu'il
    // vérifiait la forme qu'elle avait, pas la question qu'elle posait.
    // La borne est la même ; elle porte désormais sur l'ÉCHÉANCE, avec un repli
    // sur `createdAt` pour les lignes antérieures au champ.
    const bornee = new Date(maintenant.getTime() - AGE_BLOCAGE_MIN * 60_000);
    const where = (appelBloques?.[0] as { where: ReturnType<typeof whereEnvoisBloques> }).where;
    expect(where).toEqual(whereEnvoisBloques(bornee));
    expect(where.OR[0].dueAt.lt).toEqual(bornee);
    expect(where.OR[1].createdAt.lt).toEqual(bornee);
  });
});

describe("verifierSanteEmails — robustesse", () => {
  // 🔴 Prévenir d'une panne d'e-mail PAR e-mail, c'est écrire au destinataire
  // qu'on ne peut pas le joindre. Les deux canaux doivent rester hors bande.
  it("n'emprunte jamais l'e-mail pour signaler une panne d'e-mail", async () => {
    compteurs(SEUIL_ECHECS, 2);
    await verifierSanteEmails();
    for (const appel of notifyMock.mock.calls) {
      expect((appel[0] as { category: string }).category).toBe("MONITORING_ALERT");
    }
  });

  it("une alerte console en échec n'empêche pas la notification hors bande", async () => {
    compteurs(SEUIL_ECHECS, 0);
    alerteMock.mockRejectedValueOnce(new Error("base indisponible"));
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toContain("emails_en_echec");
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });

  it("une base illisible ne fait pas tomber le cron — mais ne se tait plus", async () => {
    // 🔴 2026-08-25 — CE TEST VERROUILLAIT LE DÉFAUT QU'IL PRÉTENDAIT COUVRIR.
    //
    // Son TITRE est juste : une surveillance qui casse le cron qui la porte
    // ferait taire tout ce que ce cron surveille par ailleurs. Le *fail-soft*
    // est la bonne décision, et il reste.
    //
    // Mais son ASSERTION exigeait `alertesLevees: []` — c'est-à-dire le
    // SILENCE. Or le rendu `{ 0, 0, [] }` est **exactement** celui d'une chaîne
    // en parfait état : aucun consommateur ne pouvait distinguer « rien ne va
    // mal » de « je n'ai rien pu regarder ». Le test photographiait ce que le
    // code FAISAIT, pas ce qu'il DEVAIT faire — et lui donnait par là
    // l'apparence d'une décision réfléchie.
    //
    // 🔑 Ne pas lever d'exception n'oblige pas à rendre un résultat rassurant.
    // Ce qui est verrouillé désormais : la promesse RÉSOUT (le cron survit) ET
    // l'impossibilité de mesurer est DITE.
    countMock.mockRejectedValueOnce(new Error("connexion perdue"));

    const r = await verifierSanteEmails();

    expect(r.mesureIndisponible, "l'impossibilité de mesurer n'est pas signalée").toBe(true);
    expect(
      r.alertesLevees,
      "une base illisible reste silencieuse : l'absence d'alerte se lira comme " +
        "« la chaîne va bien »",
    ).toContain("emails_sante_non_mesurable");
    // Les compteurs ne veulent rien dire dans ce cas — on vérifie seulement
    // qu'ils n'inventent pas un chiffre.
    expect(r.echecsRecents).toBe(0);
    expect(r.bloquesEnFile).toBe(0);
  });

  it("🔑 CONTRE-TÉMOIN : une mesure RÉUSSIE ne lève jamais le drapeau d'indisponibilité", () => {
    // Sans ceci, on satisferait le test précédent en levant le drapeau toujours
    // — et « je n'ai rien pu regarder » deviendrait le rendu normal, donc du
    // bruit qu'on apprendrait à ignorer.
    return (async () => {
      compteurs(0, 0);
      const r = await verifierSanteEmails();
      expect(r.mesureIndisponible).toBe(false);
      expect(r.alertesLevees).toEqual([]);
    })();
  });

  it("reste muette au build (base stub)", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toEqual([]);
    expect(countMock).not.toHaveBeenCalled();
  });
});

/**
 * 🔴 Le faux positif du 2026-09-09 — et le témoin qui manquait pour l'attraper.
 *
 * Une alerte CRITIQUE est restée ouverte deux jours en annonçant « AUCUN e-mail
 * ne part — convocations comprises », pendant que 137 e-mails partaient sans un
 * seul échec. Les quatre lignes `pending` incriminées étaient les relances
 * apporteur J+2 et J+7 : elles attendaient leur date.
 *
 * 🔑 Pourquoi AUCUN test n'a rougi pendant ces deux jours : la condition vivait
 * à l'intérieur d'un `count()` dont le mock ne regarde pas l'argument. Un test
 * qui ne lit pas ce que la requête DIT ne mesure pas la requête. La condition
 * est donc sortie dans `whereEnvoisBloques()`, et on l'éprouve ici en
 * l'APPLIQUANT à des lignes, pas en comparant sa forme.
 */
describe("whereEnvoisBloques — un envoi différé n'est pas un envoi bloqué", () => {
  const maintenant = new Date("2026-09-09T08:00:00.000Z");
  const avant = new Date(maintenant.getTime() - AGE_BLOCAGE_MIN * 60_000);

  /** Applique le `where` rendu à une ligne, comme le ferait la base. */
  function retenue(ligne: { dueAt: Date | null; createdAt: Date }): boolean {
    const w = whereEnvoisBloques(avant);
    return w.OR.some((clause) =>
      "createdAt" in clause
        ? ligne.dueAt === null && ligne.createdAt < clause.createdAt.lt
        : ligne.dueAt !== null && ligne.dueAt < clause.dueAt.lt,
    );
  }

  const relanceJ7NonEchue = {
    createdAt: new Date("2026-09-08T13:11:00.000Z"),
    dueAt: new Date("2026-09-15T13:11:00.000Z"),
  };
  const relanceEchueDepuisLongtemps = {
    createdAt: new Date("2026-09-01T10:00:00.000Z"),
    dueAt: new Date("2026-09-03T10:00:00.000Z"),
  };
  const ligneHeritee = { createdAt: new Date("2026-09-07T10:07:00.000Z"), dueAt: null };
  const ligneTouteFraiche = { createdAt: new Date("2026-09-09T07:59:00.000Z"), dueAt: null };

  it("NE COMPTE PAS une relance différée dont l'échéance est dans le futur", () => {
    // Le défaut exact : créée il y a 19 heures, donc « ancienne » au sens de
    // `createdAt` — mais elle n'est due que le 15.
    expect(retenue(relanceJ7NonEchue)).toBe(false);
  });

  it("COMPTE une ligne dont l'échéance est dépassée depuis plus de 15 min", () => {
    // Témoin POSITIF : sans lui, une condition qui ne retient JAMAIS rien
    // passerait le test précédent en paraissant correcte.
    expect(retenue(relanceEchueDepuisLongtemps)).toBe(true);
  });

  it("COMPTE encore les lignes antérieures au champ, via createdAt", () => {
    // Échanger un faux positif contre un faux négatif serait le mauvais côté du
    // marché : l'enjeu est « aucune convocation ne part ».
    expect(retenue(ligneHeritee)).toBe(true);
    expect(retenue(ligneTouteFraiche)).toBe(false);
  });

  it("l'ANCIENNE condition aurait retenu la relance non échue — la garde discrimine", () => {
    // Rejoue littéralement la condition d'avant (`createdAt < avant`, sans
    // égard pour l'échéance) sur la MÊME ligne. Si elle ne rougissait pas ici,
    // ce fichier ne prouverait pas que quelque chose a changé.
    const ancienneCondition = (l: { createdAt: Date }): boolean => l.createdAt < avant;
    expect(ancienneCondition(relanceJ7NonEchue)).toBe(true);
    expect(retenue(relanceJ7NonEchue)).toBe(false);
  });
});

const reponse = (replyId: string) => ({
  gabarit: "submission-reply" as const,
  replyId,
  ficheId: `fiche-${replyId}`,
  repliedAt: new Date("2026-11-18T08:00:00.000Z"),
  essais: 0,
});

describe("verifierSanteEmails — veille des réponses écrites à la main (W1-S2)", () => {
  it("H1 — une réponse interrompue et refermée lève « reponses_envoi_interrompu »", async () => {
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      perduesCloses: [reponse("r1")],
      mesureImpossible: false,
      redis: { politique: "noeviction", aof: true },
    });
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toContain("reponses_envoi_interrompu");
    expect(r.reponsesPerduesCloses).toBe(1);
  });

  it("une réponse en file depuis trop longtemps lève « reponses_envoi_bloque »", async () => {
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [reponse("r1"), reponse("r2")],
      interrompuesSansAlerte: [],
      perduesCloses: [],
      mesureImpossible: false,
      redis: null,
    });
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toContain("reponses_envoi_bloque");
  });

  it("compte revenu à 0 : « reponses_envoi_bloque » est refermée ; mesure impossible : non", async () => {
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(resoudreParCodeMock).toHaveBeenCalledWith(["reponses_envoi_bloque"]);
    resoudreParCodeMock.mockClear();
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      perduesCloses: [],
      mesureImpossible: true,
      redis: null,
    });
    await verifierSanteEmails();
    expect(resoudreParCodeMock).not.toHaveBeenCalledWith(["reponses_envoi_bloque"]);
  });

  it("Redis en allkeys-lru ou sans AOF lève « redis_config_risque » ; conforme : rien", async () => {
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      perduesCloses: [],
      mesureImpossible: false,
      redis: { politique: "allkeys-lru", aof: true },
    });
    expect((await verifierSanteEmails()).alertesLevees).toContain("redis_config_risque");
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      perduesCloses: [],
      mesureImpossible: false,
      redis: { politique: "noeviction", aof: false },
    });
    expect((await verifierSanteEmails()).alertesLevees).toContain("redis_config_risque");
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      perduesCloses: [],
      mesureImpossible: false,
      redis: { politique: "noeviction", aof: true },
    });
    expect((await verifierSanteEmails()).alertesLevees).not.toContain("redis_config_risque");
  });

  it("H2 — la veille lève : la sonde se résout quand même, et garde ses autres alertes", async () => {
    compteurs(0, 3);
    veilleMock.mockRejectedValue(new Error("veille cassée"));
    const r = await verifierSanteEmails();
    expect(r.alertesLevees).toContain("emails_bloques_en_file");
  });

  const alertesDe = (code: string) =>
    dedupMock.mock.calls
      .map((c) => c[0] as { code: string; message: string; cibleId: string })
      .filter((a) => a.code === code);
  const interrompues = (...ids: string[]) =>
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      // Pertes du jour : les anciennes, elles, se regroupent (test dédié plus bas).
      perduesCloses: ids.map((id) => ({ ...reponse(id), repliedAt: new Date() })),
      mesureImpossible: false,
      redis: { politique: "noeviction", aof: true },
    });

  it("une alerte par réponse, chacune sur sa cible", async () => {
    compteurs(0, 0);
    interrompues("r1", "r2");
    await verifierSanteEmails();
    expect(alertesDe("reponses_envoi_interrompu").map((a) => a.cibleId)).toEqual([
      "submission-reply:r1",
      "submission-reply:r2",
    ]);
    expect(notifyMock).toHaveBeenCalledTimes(2);
  });

  const bloquees = (...ids: string[]) =>
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: ids.map(reponse),
      perduesCloses: [],
      interrompuesSansAlerte: [],
      mesureImpossible: false,
      redis: { politique: "noeviction", aof: true },
    });
  const corps = () =>
    notifyMock.mock.calls.map(
      (c) => (c[0] as { payload: { details: { legacyBody: string } } }).payload.details.legacyBody,
    );

  // Protection contre le déluge : interrompue et inchangée = silence.
  it("interrompue déjà annoncée : pas de nouveau message Telegram aux passages suivants", async () => {
    interrompues("r1");
    compteurs(0, 0);
    await verifierSanteEmails();
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({ sync: true });
  });

  const rien = () =>
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      perduesCloses: [],
      interrompuesSansAlerte: [],
      mesureImpossible: false,
      redis: { politique: "noeviction", aof: true },
    });

  it.each([
    ["en échec", { ok: false, channels: { telegram: "failed" } }],
    ["plafonné", { ok: true, rateLimited: true, channels: {} }],
  ])("Telegram %s : l'annonce est reprise au passage suivant, puis plus", async (_n, rate) => {
    notifyMock.mockResolvedValueOnce(rate);
    interrompues("r1");
    compteurs(0, 0);
    await verifierSanteEmails();
    rien(); // La veille ne la signale plus : l'alerte ouverte suffit à la reprendre.
    compteurs(0, 0);
    await verifierSanteEmails();
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(notifyMock).toHaveBeenCalledTimes(2);
  });

  it("worker arrêté avant l'annonce : l'alerte ouverte non annoncée est annoncée", async () => {
    alertes.set("a", {
      id: "a",
      code: "reponses_envoi_interrompu",
      cibleId: "submission-reply:r1",
      message: "Réponse à vérifier",
      resolue: false,
      metadata: { essai: 0 },
    });
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(alertes.get("a")?.metadata).toMatchObject({ essai: 0, annoncee: true });
  });

  it("plus de 5 alertes à reprendre : un seul message, puis plus rien", async () => {
    notifyMock.mockResolvedValueOnce({ ok: false, channels: { telegram: "failed" } });
    interrompues(...Array.from({ length: 8 }, (_, i) => `h${i}`));
    compteurs(0, 0);
    await verifierSanteEmails();
    rien();
    compteurs(0, 0);
    await verifierSanteEmails();
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(notifyMock).toHaveBeenCalledTimes(2);
  });

  it("au-delà de 5 vieilles réponses : UNE alerte récapitulative qui garde les références", async () => {
    const vieille = (i: number) => ({
      ...reponse(`v${i}`),
      repliedAt: new Date("2026-01-01T08:00:00.000Z"),
    });
    const recente = { ...reponse("neuve"), repliedAt: new Date() };
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      perduesCloses: [...Array.from({ length: 40 }, (_, i) => vieille(i)), recente],
      interrompuesSansAlerte: [],
      mesureImpossible: false,
      redis: null,
    });
    compteurs(0, 0);
    await verifierSanteEmails();
    const levees = alertesDe("reponses_envoi_interrompu");
    expect(levees).toHaveLength(2);
    const lot = levees.find((a) => a.cibleId?.startsWith("lot:"));
    for (let i = 0; i < 40; i++) expect(lot?.message).toContain(`fiche-v${i}`);
    for (const c of corps()) expect(c.length).toBeLessThan(2000);
  });

  it("la trace est écrite quand la veille la demande, avant la clôture", async () => {
    veilleMock.mockImplementation(
      async (_m: Date, o: { tracer: (l: unknown[]) => Promise<unknown[]> }) => {
        const traces = await o.tracer([reponse("r1")]);
        expect(alertesDe("reponses_envoi_interrompu")).toHaveLength(1);
        return {
          enFileDepuisTrop: [],
          perduesCloses: traces,
          interrompuesSansAlerte: [],
          tracesSansCloture: [],
          mesureImpossible: false,
          redis: null,
        };
      },
    );
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alertesDe("reponses_envoi_interrompu")).toHaveLength(1);
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });

  it("trace impossible : la veille n'en reçoit pas la confirmation", async () => {
    dedupMock.mockRejectedValue(new Error("db"));
    let traces: unknown[] | undefined;
    veilleMock.mockImplementation(
      async (_m: Date, o: { tracer: (l: unknown[]) => Promise<unknown[]> }) => {
        traces = await o.tracer([reponse("r1")]);
        return {
          enFileDepuisTrop: [],
          perduesCloses: [],
          interrompuesSansAlerte: [],
          tracesSansCloture: [],
          mesureImpossible: false,
          redis: null,
        };
      },
    );
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(traces).toEqual([]);
  });

  it("Redis redevenu conforme : « redis_config_risque » se referme et pourra se rouvrir", async () => {
    alertes.set("r", {
      id: "r",
      code: "redis_config_risque",
      message: "Redis peut perdre des clés",
      resolue: false,
    });
    rien();
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alertes.get("r")?.resolue).toBe(true);
    // Le message change : `creerOuDedup` ne la tient plus pour « déjà traitée ».
    expect(alertes.get("r")?.message).toContain("Rétabli le");
    const ecritures = alerteUpdateMock.mock.calls.length;
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alerteUpdateMock.mock.calls.length).toBe(ecritures);
  });

  it("« reponses_envoi_bloque » refermée toute seule : message daté, elle pourra se rouvrir", async () => {
    alertes.set("b", {
      id: "b",
      code: "reponses_envoi_bloque",
      cibleId: "submission-reply:r1",
      message: "Envoi en file depuis le 18/11/2026",
      resolue: false,
    });
    rien();
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alertes.get("b")?.resolue).toBe(true);
    expect(alertes.get("b")?.message).toContain("Rétabli le");
  });

  /** Alerte « bloquée » déjà ouverte pour la réponse `id`. */
  const alerteBloquee = (id: string) =>
    alertes.set(id, {
      id,
      code: "reponses_envoi_bloque",
      cibleId: normaliserCibleId(`submission-reply:${id}`),
      message: "Envoi en file depuis le 18/11/2026",
      resolue: false,
    });
  const enRetard = (ids: string[], mesureImpossible = false) =>
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: ids.map(reponse),
      perduesCloses: [],
      interrompuesSansAlerte: [],
      mesureImpossible,
      redis: null,
    });

  it("🔴 r1 repartie, r2 encore bloquée : seule l'alerte de r1 est refermée et datée", async () => {
    alerteBloquee("r1");
    alerteBloquee("r2");
    enRetard(["r2"]);
    compteurs(0, 0);
    const r = await verifierSanteEmails();
    expect(alertes.get("r1")?.resolue).toBe(true);
    expect(alertes.get("r1")?.message).toContain("Rétabli le");
    expect(alertes.get("r2")?.resolue).toBe(false);
    expect(alertes.get("r2")?.message).not.toContain("Rétabli le");
    expect(r.alertesLevees).toContain("reponses_envoi_bloque");
    expect(r.alertesResolues).toContain("reponses_envoi_bloque");
  });

  it.each([
    ["mesure impossible", ["r2"], true],
    ["liste au plafond du lot", Array.from({ length: 50 }, (_, i) => `p${i}`), false],
  ])("%s : aucune alerte « bloquée » n'est refermée", async (_n, ids, impossible) => {
    alerteBloquee("r1");
    enRetard(ids as string[], impossible as boolean);
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alertes.get("r1")?.resolue).toBe(false);
  });

  it("🔴 issue inconnue écrite PENDANT la fermeture : l'alerte est rouverte", async () => {
    reponseLueMock
      .mockResolvedValueOnce({ deliveryStatus: "sent", errorMsg: null })
      .mockResolvedValue({ deliveryStatus: "failed", errorMsg: MOTIF_ISSUE_INCONNUE });
    alerteUpdateManyMock.mockResolvedValue({ count: 1 });
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      perduesCloses: [],
      interrompuesSansAlerte: [],
      tracesSansCloture: [reponse("r1")],
      mesureImpossible: false,
      redis: null,
    });
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alerteUpdateManyMock).toHaveBeenCalledTimes(2);
    const fermeture = alerteUpdateManyMock.mock.calls[0]?.[0] as { data: { resolueAt: Date } };
    expect(alerteUpdateManyMock.mock.calls[1]?.[0]).toEqual({
      where: {
        code: "reponses_envoi_interrompu",
        cibleId: normaliserCibleId("submission-reply:r1"),
        resolue: true,
        resolueAt: fermeture.data.resolueAt,
      },
      data: { resolue: false, resolueAt: null },
    });
  });

  it.each([
    ["issue inconnue écrite par le worker : l'alerte reste", "failed", MOTIF_ISSUE_INCONNUE, 0],
    ["« Redis indisponible » : l'alerte reste", "failed", MOTIF_REDIS_INDISPONIBLE, 0],
    ["ligne envoyée : l'alerte se referme", "sent", null, 1],
  ])("trace sans clôture, %s", async (_n, deliveryStatus, errorMsg, fermetures) => {
    reponseLueMock.mockResolvedValue({ deliveryStatus, errorMsg });
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      perduesCloses: [],
      interrompuesSansAlerte: [],
      tracesSansCloture: [reponse("r1")],
      mesureImpossible: false,
      redis: null,
    });
    compteurs(0, 0);
    await verifierSanteEmails();
    expect(alerteUpdateManyMock).toHaveBeenCalledTimes(fermetures);
  });

  it("perdue deux fois, alerte encore ouverte : la seconde perte est annoncée", async () => {
    const perte = (essais: number) =>
      veilleMock.mockResolvedValue({
        enFileDepuisTrop: [],
        perduesCloses: [{ ...reponse("r1"), essais }],
        interrompuesSansAlerte: [],
        mesureImpossible: false,
        redis: { politique: "noeviction", aof: true },
      });
    for (const essais of [0, 0, 1]) {
      compteurs(0, 0);
      perte(essais);
      await verifierSanteEmails();
    }
    expect(notifyMock).toHaveBeenCalledTimes(2);
    const cles = notifyMock.mock.calls.map((c) => (c[0] as { dedupKey: string }).dedupKey);
    expect(new Set(cles).size).toBe(2);
  });

  it("bloquée, alerte inchangée : l'annonce est retentée, sous la même clé de 24 h", async () => {
    dedupMock.mockResolvedValue(null);
    bloquees("r1");
    compteurs(0, 0);
    await verifierSanteEmails();
    compteurs(0, 0);
    await verifierSanteEmails();
    const cles = notifyMock.mock.calls.map((c) => (c[0] as { dedupKey: string }).dedupKey);
    expect(cles).toHaveLength(2);
    expect(cles[0]).toBe(cles[1]);
  });

  it("bloquée mais alerte fermée à la main : aucun message", async () => {
    compteurs(0, 0);
    dedupMock.mockResolvedValue(null);
    alerteResolueMock.mockResolvedValue({ id: "resolue" });
    bloquees("r1");
    await verifierSanteEmails();
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("une interrompue rattrapée est alertée comme une perdue", async () => {
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      perduesCloses: [],
      interrompuesSansAlerte: [reponse("r9")],
      mesureImpossible: false,
      redis: null,
    });
    await verifierSanteEmails();
    expect(alertesDe("reponses_envoi_interrompu")).toHaveLength(1);
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });

  it("jusqu'à 5 réponses : un message chacune ; au-delà : UN message regroupé", async () => {
    compteurs(0, 0);
    interrompues("r1", "r2", "r3", "r4", "r5");
    await verifierSanteEmails();
    expect(notifyMock).toHaveBeenCalledTimes(5);

    notifyMock.mockClear();
    dedupMock.mockClear();
    compteurs(0, 0);
    interrompues(...Array.from({ length: 40 }, (_, i) => `h${i}`));
    await verifierSanteEmails();
    expect(alertesDe("reponses_envoi_interrompu")).toHaveLength(40);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(corps()[0]).toContain("40 réponses");
    expect(corps()[0]).toContain("À traiter");
  });

  it("le texte dit ce que fait « Marquer comme envoyée », sans donnée personnelle", async () => {
    compteurs(0, 0);
    interrompues("r1");
    await verifierSanteEmails();
    const [alerte] = alertesDe("reponses_envoi_interrompu");
    expect(alerte?.message).toContain("Marquer comme envoyée");
    expect(alerte?.message).toContain("n'y est pas en rebond");
    expect(alerte?.message).toContain("rien n'est renvoyé");
    expect(alerte?.message).toContain("ne pourra plus être renvoyée");
    expect(alerte?.message).toContain("après avoir confirmé la vérification");
    expect(alerte?.message).toContain("fiche du message fiche-r1");
    expect(alerte?.message).not.toContain("@");
  });

  it("file illisible : rien n'est changé, et c'est dit (journal et Sentry)", async () => {
    compteurs(0, 0);
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      interrompuesSansAlerte: [],
      perduesCloses: [],
      mesureImpossible: true,
      redis: null,
    });
    const r = await verifierSanteEmails();
    expect(r.reponsesMesureImpossible).toBe(true);
    expect(captureMessageMock).toHaveBeenCalledWith(expect.stringContaining("rien n'a été changé"));
  });

  it("veille en échec : capturée par sentry-capture, sans message d'erreur au journal", async () => {
    compteurs(0, 0);
    const erreur = new Error("personne@exemple.test");
    veilleMock.mockRejectedValue(erreur);
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const r = await verifierSanteEmails();
      expect(r.reponsesMesureImpossible).toBe(true);
      expect(captureExceptionMock).toHaveBeenCalledWith(erreur);
      expect(JSON.stringify(journal.mock.calls)).not.toContain("@exemple");
    } finally {
      journal.mockRestore();
    }
  });

  it("« redis_config_risque » fermée à la main : plus de message quotidien", async () => {
    compteurs(0, 0);
    alerteResolueMock.mockResolvedValue({ id: "resolue" });
    veilleMock.mockResolvedValue({
      enFileDepuisTrop: [],
      perduesCloses: [],
      interrompuesSansAlerte: [],
      mesureImpossible: false,
      redis: { politique: "allkeys-lru", aof: true },
    });
    await verifierSanteEmails();
    expect(notifyMock).not.toHaveBeenCalled();
  });
});
