// @vitest-environment node

/**
 * 🔴 UN BANDEAU ROUGE PERMANENT APPREND À NE PLUS LIRE LES BANDEAUX ROUGES.
 *
 * Défaut relevé en relecture le 2026-09-17. La première version passait une
 * fenêtre de TRENTE JOURS à `analyserSerie`, dont la précondition écrite est
 * « ces lignes sont consécutives, postérieures au dernier succès ». Elle violait
 * donc son propre contrat, et l'écran affichait « série en cours » sur des
 * échecs vieux de semaines — que RIEN ne pouvait faire redescendre, puisqu'une
 * ligne dont le job BullMQ a été purgé n'est plus rejouable.
 *
 * Deux grandeurs, deux usages :
 *   - le STOCK à rattraper (`total`, `sansJob`) → l'action ;
 *   - la SÉRIE en cours (`panneEnCours`), lue avec la borne de la sonde →
 *     l'alarme, et elle seule met du rouge.
 *
 * ⚠️ Ce fichier existe parce qu'une mutation est restée VERTE : remplacer
 * `panneEnCours` par la série calculée sur le stock ne rougissait nulle part.
 * `resumerEchecsRenvoyables` n'avait aucun test — une garde absente, pas une
 * garde faible.
 */

import { GABARITS_FINANCEMENT_TIERS_EN_SOMMEIL as ENDORMIS } from "@/server/qualiopi/financements/sommeil";
import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  count: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: (...a: unknown[]) => d.findMany(...a),
      findFirst: (...a: unknown[]) => d.findFirst(...a),
      count: (...a: unknown[]) => d.count(...a),
    },
  },
}));

import { PREFIXE_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";
import { peutEtreReprise, resumerEchecsRenvoyables } from "../query";
import { MOTIF_LIEN_REFUSE_AU_RENDU } from "@/server/email/lien-signature-refuse-au-rendu";

const T = new Date("2026-09-17T08:40:00.000Z");

/** Un échec, daté en heures AVANT `T`. */
const echec = (heures: number, recipient: string, error = "535 Authentication Failed") => ({
  recipient,
  template: "candidature-accuse-reception",
  error,
  failedAt: new Date(T.getTime() - heures * 3600_000),
  createdAt: new Date(T.getTime() - heures * 3600_000),
});

beforeEach(() => {
  vi.clearAllMocks();
  d.count.mockResolvedValue(0);
});

describe("resumerEchecsRenvoyables — le stock et la panne ne sont pas la même chose", () => {
  it("🔴 un STOCK ancien ne déclare PAS de panne en cours", () => {
    // Trois échecs d'il y a trois semaines, et un envoi réussi il y a une
    // minute : il reste du rattrapage à faire, la chaîne va bien.
    const vieux = [echec(500, "a@x.fr"), echec(490, "b@x.fr"), echec(480, "c@x.fr")];
    d.findMany.mockResolvedValueOnce(vieux).mockResolvedValueOnce([]);
    d.findFirst.mockResolvedValue({ sentAt: new Date(T.getTime() - 60_000) });

    return resumerEchecsRenvoyables("admin", T).then((r) => {
      expect(r.total).toBe(3);
      expect(
        r.panneEnCours,
        "le bandeau serait rouge en permanence sur un stock que rien ne fait redescendre",
      ).toBe(false);
    });
  });

  it("🔴 une SÉRIE en cours déclare bien la panne", async () => {
    // Témoin positif : sans lui, un `panneEnCours` codé à `false` passerait le
    // test précédent en paraissant prudent, et le rouge ne s'allumerait JAMAIS.
    const serie = [echec(30, "a@x.fr"), echec(20, "b@x.fr"), echec(10, "c@x.fr")];
    d.findMany.mockResolvedValueOnce(serie).mockResolvedValueOnce(serie);
    d.findFirst.mockResolvedValue({ sentAt: new Date(T.getTime() - 44 * 3600_000) });

    const r = await resumerEchecsRenvoyables("admin", T);

    expect(r.panneEnCours).toBe(true);
    expect(r.total).toBe(3);
  });

  it("🔑 la série est lue avec la BORNE de la sonde, pas avec la fenêtre de l'écran", async () => {
    const succes = new Date(T.getTime() - 44 * 3600_000);
    d.findMany.mockResolvedValue([]);
    d.findFirst.mockResolvedValue({ sentAt: succes });

    await resumerEchecsRenvoyables("admin", T);

    // Deuxième lecture = la série. Son `where` doit porter la borne « postérieur
    // au dernier succès », pas la fenêtre de trente jours de l'écran.
    const whereSerie = (d.findMany.mock.calls[1]?.[0] as { where: { OR?: unknown[] } }).where;
    expect(whereSerie.OR, "la borne du dernier succès n'est pas appliquée").toBeDefined();
    expect(JSON.stringify(whereSerie)).toContain(succes.toISOString());
  });

  it("expose l'instant de lecture, qui borne le consentement du renvoi", async () => {
    d.findMany.mockResolvedValue([]);
    d.findFirst.mockResolvedValue(null);

    const r = await resumerEchecsRenvoyables("admin", T);

    expect(r.luA).toEqual(T);
  });

  it("une base illisible n'affiche rien plutôt que de mentir", async () => {
    d.findMany.mockRejectedValue(new Error("connexion perdue"));

    const r = await resumerEchecsRenvoyables("admin", T);

    expect(r.total).toBe(0);
    expect(r.panneEnCours).toBe(false);
    expect(r.luA).toEqual(T);
  });

  it("compte séparément les échecs qu'on ne sait pas rejouer", async () => {
    d.findMany.mockResolvedValue([]);
    d.findFirst.mockResolvedValue(null);
    d.count.mockResolvedValue(4);

    const r = await resumerEchecsRenvoyables("admin", T);

    expect(r.sansJob).toBe(4);
    expect(r.total).toBe(0);
  });
});

describe("le nombre annoncé ne compte que ce qui repart", () => {
  it("les gabarits en sommeil sont écartés de la lecture du stock", async () => {
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "false");
    d.findMany.mockResolvedValue([]);
    d.findFirst.mockResolvedValue(null);

    await resumerEchecsRenvoyables("admin", T);

    const where = (d.findMany.mock.calls[0]?.[0] as { where: { template?: unknown } }).where;
    expect(where.template).toEqual({
      notIn: [...ENDORMIS],
    });
    vi.unstubAllEnvs();
  });
});

describe("peutEtreReprise — le bouton « Reprendre l'envoi »", () => {
  const ligne = {
    status: "pending",
    jobId: "j",
    error: "535",
    attempts: 1,
    dueAt: new Date(T.getTime() - 16 * 60_000),
  };

  it("seulement une ligne « en attente » après un échec, depuis plus de 15 minutes", () => {
    expect(peutEtreReprise(ligne, T.getTime())).toBe(true);
    for (const autre of [
      { status: "failed" },
      { jobId: null },
      { attempts: 0 },
      { dueAt: null },
      { dueAt: new Date(T.getTime() - 60_000) },
    ]) {
      expect(peutEtreReprise({ ...ligne, ...autre }, T.getTime())).toBe(false);
    }
  });

  it("ligne réservée puis coupée, motif vide : le bouton reste", () => {
    expect(peutEtreReprise({ ...ligne, error: null }, T.getTime())).toBe(true);
  });

  it("issue inconnue : pas de bouton", () => {
    const error = `${PREFIXE_ISSUE_INCONNUE}Envoi interrompu`;
    expect(peutEtreReprise({ ...ligne, error }, T.getTime())).toBe(false);
  });

  it.each([
    "Timeout",
    "Connection closed unexpectedly",
    "Envoi trop long : durée maximale dépassée | renvoi : Job purgé de la file.",
  ])("ancien motif douteux « %s » : pas de bouton", (error) => {
    expect(peutEtreReprise({ ...ligne, error }, T.getTime())).toBe(false);
  });

  it("lien de signature refusé : pas de bouton", () => {
    expect(peutEtreReprise({ ...ligne, error: MOTIF_LIEN_REFUSE_AU_RENDU }, T.getTime())).toBe(
      false,
    );
  });
});
