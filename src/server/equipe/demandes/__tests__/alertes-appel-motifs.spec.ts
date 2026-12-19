/**
 * `alertes-reprise.ts` (alertes Telegram des demandes de page) n'alerte JAMAIS le motif `appel_echu` : c'est le rôle de
 * `alertes-appel.ts`. Un deuxième émetteur doublerait le message sur deux clés différentes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => true,
}));

import { MOTIFS_U3 } from "../alertes-appel";
import { MOTIFS_ALERTES, passerAlertesDemandes } from "../alertes-reprise";

describe("alertes-appel (U3) couvre occupee_a_reception, et elle seule", () => {
  it("le motif de la réception occupée est alerté par U3 et pas par alertes-reprise", () => {
    expect(MOTIFS_U3).toContain("occupee_a_reception");
    expect(MOTIFS_ALERTES).not.toContain("occupee_a_reception");
  });
});

describe("alertes-reprise ne traite jamais appel_echu", () => {
  it("le motif n'est pas dans la liste des motifs alertés", () => {
    expect(MOTIFS_ALERTES).not.toContain("appel_echu");
  });

  it("le fichier ne le met dans aucune liste de motifs", () => {
    const src = readFileSync(join(__dirname, "../alertes-reprise.ts"), "utf8");
    const liste = /MOTIFS_ALERTES\s*=\s*\[[^\]]*\]/.exec(src)?.[0] ?? "";
    expect(liste).not.toMatch(/appel_echu|MOTIF_APPEL_ECHU/);
  });

  it("une ligne appel_echu qui arriverait quand même n'envoie rien", async () => {
    const T = new Date("2026-12-15T15:00:00.000Z");
    const ligne = {
      id: "d1",
      submissionId: "s1",
      memberId: "m1",
      informe: "avec_coordonnees",
      creeAt: new Date("2026-12-15T09:00:00.000Z"),
      transmiseAt: null,
      fenetreRappelFinAt: null,
      rappelPersonneAt: null,
      repriseAt: new Date("2026-12-15T09:00:00.000Z"),
      repriseMotif: "appel_echu",
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
      regime: "appel_v4",
      appelPrisAt: null,
      appelJusquAt: null,
      appelEtat: "echue",
      gardeJusquAt: null,
    };
    const alerter = vi.fn(async () => "envoye" as const);
    const db = {
      teamMemberDemande: { findMany: async () => [ligne] },
      submission: { findMany: async () => [{ id: "s1", companyName: "Société" }] },
      teamMember: { findMany: async () => [{ id: "m1", firstName: "Camille" }] },
    } as never;
    const r = await passerAlertesDemandes(
      T,
      db,
      alerter as never,
      (async () => true) as never,
      (async () => undefined) as never,
    );
    expect(alerter).not.toHaveBeenCalled();
    expect(r).toEqual({ reprise: 0, nonRecontacte: 0 });
  });
});
