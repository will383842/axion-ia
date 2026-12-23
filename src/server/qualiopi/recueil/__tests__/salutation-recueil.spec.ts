/**
 * S4 — le recueil du besoin transmet à l'e-mail la civilité et le nom (sinon le
 * prénom) de la fiche client, au premier envoi comme au passage quotidien.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const enqueueEmail = vi.hoisted(() => vi.fn(async () => ({ enqueued: true })));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail }));

import { CLE_DE_TEST } from "../../../../../tests/outils/fixtures-enregistreur";

import { envoyerEmailRecueil } from "../envoi-email";
import { lancerRecueil, relancerRecueils } from "../lancement";
import { fauxMonde } from "./monde-faux";

const SESSION = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  enqueueEmail.mockClear();
  vi.stubEnv("PII_ENCRYPTION_KEY", CLE_DE_TEST);
  vi.stubEnv("AUTH_SECRET", "secret-de-test-0123456789");
});

const monde = () =>
  fauxMonde({
    interrupteur: "actif",
    session: {
      client: {
        raisonSociale: "ACME",
        contactNom: "Jeanne Martin",
        contactEmail: "drh@acme.test",
        contactCivilite: "madame",
        contactPrenom: "Jeanne",
        contactNomFamille: "Martin",
      },
    },
  });

const charge = () => (enqueueEmail.mock.calls[0] as unknown[])[3] as Record<string, unknown>;

describe("recueil du besoin — salutation", () => {
  it("premier envoi : civilité et nom lus sur la fiche et posés dans la charge", async () => {
    const m = monde();
    const lecture = vi.spyOn(
      (m.db as unknown as { trainingSession: { findUnique: () => Promise<unknown> } })
        .trainingSession,
      "findUnique",
    );
    await lancerRecueil(m.db, { sessionId: SESSION, auteurId: null }, envoyerEmailRecueil);
    expect(charge()).toMatchObject({ civilite: "madame", nomFamille: "Martin" });
    expect(JSON.stringify(lecture.mock.calls[0])).toMatch(
      /contactCivilite.*contactPrenom.*contactNomFamille/,
    );
  });

  it("passage quotidien : même salutation", async () => {
    const m = monde();
    await lancerRecueil(m.db, { sessionId: SESSION, auteurId: null }, async () => ({
      parti: false,
      garePourValidation: false,
    }));
    await relancerRecueils(m.db, envoyerEmailRecueil);
    expect(charge()).toMatchObject({ civilite: "madame", nomFamille: "Martin" });
  });
});
