/**
 * E4 — le bloc « E-mails envoyés » de la fiche candidature à une offre.
 *
 * Ce que ce spec défend, et qui n'est PAS la lecture partagée (E1 a le sien) :
 *   · les lignes rattachées à `JobApplication` sont LUES ici — c'est le seul
 *     écran qui les veut —, sans que l'exclusion par défaut bouge ;
 *   · le filtre par DESTINATAIRE reste : une ligne rattachée à la candidature
 *     mais adressée ailleurs (alerte interne, courrier à un tiers) ne remonte pas ;
 *   · l'adresse de la fiche apporteur née de la candidature compte aussi, et
 *     elle est DÉCHIFFRÉE avant de servir de clé ;
 *   · un journal illisible rend `panne`, jamais une exception.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606). Les valeurs chiffrées sont
 * des chaînes factices, jamais des enveloppes `enc:v1:` vraies.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>;
const bd = vi.hoisted(() => ({
  logs: [] as Ligne[],
  apporteur: null as Ligne | null,
  dernierAppel: null as any,
  panne: false,
}));

/** L'adresse d'une fiche apporteur est chiffrée : le double rend un préfixe lisible. */
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null | undefined) =>
    typeof v === "string" ? v.replace("chiffre:", "") : v,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async () => bd.apporteur,
    },
    emailLog: {
      findMany: async (arg: any) => {
        if (bd.panne) throw new Error("journal indisponible");
        bd.dernierAppel = arg;
        const { where, take } = arg;
        return bd.logs
          .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
          .filter((l) => !where.template.notIn.includes(l.template))
          .filter((l) =>
            where.OR
              ? where.OR.some((c: any) =>
                  c.entityType === null ? l.entityType === null : l.entityType !== c.entityType.not,
                )
              : true,
          )
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() || String(b.id).localeCompare(a.id),
          )
          .slice(0, take);
      },
    },
  },
}));

import { lireEmailsEnvoyesCandidature } from "../emails-envoyes-candidature";

const CANDIDATE = "camille@exemple.test";
const AUTRE = "autre@exemple.test";

const log = (id: string, minutes: number, extra: Ligne = {}): Ligne => ({
  id,
  template: "candidature-accuse-reception",
  recipient: CANDIDATE,
  status: "sent",
  bounceType: null,
  createdAt: new Date(Date.UTC(2026, 10, 1, 10, minutes)),
  sentAt: null,
  dueAt: null,
  error: null,
  entityType: "JobApplication",
  entityId: "ja-1",
  contenu: { subject: `Objet ${id}`, attachmentNames: [] },
  ...extra,
});

beforeEach(() => {
  bd.logs = [];
  bd.apporteur = null;
  bd.dernierAppel = null;
  bd.panne = false;
});

describe("lireEmailsEnvoyesCandidature", () => {
  it("lit les lignes de LA candidature : l'exclusion JobApplication est levée", async () => {
    bd.logs = [log("accuse", 1), log("reponse", 2), log("sans-entite", 3, { entityType: null })];
    const { emails, panne } = await lireEmailsEnvoyesCandidature({ email: CANDIDATE });
    expect(panne).toBe(false);
    expect(emails.map((e) => e.id)).toEqual(["sans-entite", "reponse", "accuse"]);
    // Le `where` ne porte AUCUN `OR` : c'est ce qui rouvre la famille, et rien d'autre.
    expect(bd.dernierAppel.where).toEqual({
      recipient: { in: [CANDIDATE] },
      template: { notIn: expect.any(Array) },
    });
    expect(bd.dernierAppel.where.OR).toBeUndefined();
  });

  it("garde le filtre par DESTINATAIRE : un courrier parti ailleurs ne remonte pas", async () => {
    bd.logs = [
      log("a-lui", 1),
      log("alerte-interne", 2, { recipient: AUTRE, entityId: "ja-1" }),
      log("gabarit-interne", 3, { template: "qualiopi-alerte-interne" }),
    ];
    const { emails } = await lireEmailsEnvoyesCandidature({ email: CANDIDATE });
    expect(emails.map((e) => e.id)).toEqual(["a-lui"]);
  });

  it("sans fiche apporteur : une seule adresse, aucune requête sur le dossier apporteur", async () => {
    bd.logs = [log("a-lui", 1)];
    const { adresses, emails } = await lireEmailsEnvoyesCandidature({
      email: " Camille@Exemple.test ",
    });
    expect(adresses).toEqual([CANDIDATE]);
    expect(emails.map((e) => e.id)).toEqual(["a-lui"]);
  });

  it("avec une fiche apporteur : son adresse CHIFFRÉE est déchiffrée et sert de clé", async () => {
    // La personne a changé d'adresse en cours de route : l'e-mail « lien espace »
    // est parti sur la nouvelle, enregistrée chiffrée sur le dossier apporteur.
    bd.apporteur = { email: "chiffre:Nouvelle@Exemple.test" };
    bd.logs = [
      log("candidature", 1, { recipient: CANDIDATE }),
      log("lien-espace", 2, { recipient: "nouvelle@exemple.test", entityType: "ApporteurReseau" }),
    ];
    const { adresses, emails } = await lireEmailsEnvoyesCandidature({
      email: CANDIDATE,
      ficheApporteurId: "sub-1",
    });
    expect(adresses).toEqual([CANDIDATE, "nouvelle@exemple.test"]);
    expect(emails.map((e) => e.id)).toEqual(["lien-espace", "candidature"]);
  });

  it("sans adresse connue : liste vide, AUCUNE requête au journal", async () => {
    bd.logs = [log("a-lui", 1)];
    const { emails, adresses, panne } = await lireEmailsEnvoyesCandidature({ email: null });
    expect(emails).toEqual([]);
    expect(adresses).toEqual([]);
    expect(panne).toBe(false);
    expect(bd.dernierAppel).toBeNull();
  });

  it("journal illisible : `panne` le dit, la lecture ne lève pas", async () => {
    bd.panne = true;
    const { emails, tronque, adresses, panne } = await lireEmailsEnvoyesCandidature({
      email: CANDIDATE,
    });
    expect(panne).toBe(true);
    expect(emails).toEqual([]);
    expect(tronque).toBe(false);
    // Les adresses restent affichables : l'écran dit À QUI on n'a pas pu lire.
    expect(adresses).toEqual([CANDIDATE]);
  });

  it("borne à la limite reçue, et le DIT plutôt que de couper en silence", async () => {
    bd.logs = Array.from({ length: 5 }, (_, i) => log(`l${i}`, i));
    const { emails, tronque } = await lireEmailsEnvoyesCandidature({
      email: CANDIDATE,
      limite: 2,
    });
    expect(emails.map((e) => e.id)).toEqual(["l4", "l3"]);
    expect(tronque).toBe(true);
    expect(bd.dernierAppel.take).toBe(3);
  });

  it("rend la ligne telle que le tableau partagé la lit : objet, pièces jointes, date d'envoi", async () => {
    const envoye = new Date("2026-11-02T08:00:00Z");
    bd.logs = [
      log("p", 1, {
        sentAt: envoye,
        contenu: { subject: "Votre candidature est bien reçue", attachmentNames: ["cv.pdf"] },
      }),
    ];
    const { emails } = await lireEmailsEnvoyesCandidature({ email: CANDIDATE });
    expect(emails[0]).toMatchObject({
      id: "p",
      objet: "Votre candidature est bien reçue",
      destinataire: CANDIDATE,
      piecesJointes: ["cv.pdf"],
      status: "sent",
      date: envoye,
      entityType: "JobApplication",
      entityId: "ja-1",
    });
  });
});
