import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clientDouble,
  creerPrisma,
  empreinte,
  etatVierge,
  message,
  type EtatBase,
} from "./doublures";

const h = vi.hoisted(() => ({ prisma: null as unknown, capture: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: h.capture }));

import { passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

let etat: EtatBase;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  h.capture.mockClear();
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  reinitialiserJournaux();
});

describe("🔴 aucune donnée personnelle dans les journaux ni dans Sentry", () => {
  it("succès, erreur d'écriture et erreur Zoho : ni adresse, ni objet, ni extrait", async () => {
    const SECRETS = ["camille@exemple.fr", "Contrat Dupont confidentiel", "extrait très privé"];
    const espions = (["log", "warn", "error", "info"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
    const msg = message({ messageId: "1", subject: SECRETS[1]!, summary: SECRETS[2]! });

    await passerEnvoyesZoho({ client: clientDouble([msg]).client });

    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    etat.lignes.length = 0; // le couple n'est plus en base : le 2e passage doit tenter d'écrire
    prisma.emailZohoEnvoye.createMany.mockRejectedValue(
      new Error(`échec pour ${SECRETS[0]} / ${SECRETS[1]} / ${SECRETS[2]}`),
    );
    await passerEnvoyesZoho({ client: clientDouble([msg]).client });

    const c = clientDouble([]);
    c.listerMessagesEnvoyes.mockRejectedValue(new Error(`Zoho dit : ${SECRETS.join(" ")}`));
    await passerEnvoyesZoho({ client: c.client });

    const tout = JSON.stringify([
      ...espions.flatMap((e) => e.mock.calls),
      ...h.capture.mock.calls.map((a) => [
        a[0],
        a[1],
        (a[3] as Error).message,
        (a[3] as Error).stack,
      ]),
    ]);
    for (const s of SECRETS) expect(tout).not.toContain(s);
    expect(h.capture).toHaveBeenCalled();
  });
});
