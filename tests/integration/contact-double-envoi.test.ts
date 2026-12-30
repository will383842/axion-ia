// DÉFAUT CONNU, PAS ENCORE CORRIGÉ (30/12/2026) : deux envois simultanés du formulaire de contact
// créent DEUX demandes (aucune clé d'idempotence dans src/features/unified-contact/traiter.ts).
// Essai ROUGE tant que le code n'est pas corrigé ; le jour où il l'est, le renommer en `.spec.ts`.
import "./redis-jetable";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

// Hors serveur Next, `headers()` lève : en-têtes vides. Domaine de test sans MX : vérification neutralisée.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }),
}));
vi.mock("@/server/guide-ia/mx", () => ({ domaineRecoitDesEmails: async () => "oui" }));
// DB de test explicite, ou la base jetable LOCALE de la CI (`axion_ia_ci`) : jamais la dev/prod.
const URL_COURANTE = process.env["DATABASE_URL"] ?? "";
const BASE_JETABLE = /@(localhost|127\.0\.0\.1):\d+\/axion_ia_ci(\?|$)/.test(URL_COURANTE);
const DB_TEST_URL = process.env["DATABASE_URL_TEST"] ?? (BASE_JETABLE ? URL_COURANTE : undefined);
const dbBound = DB_TEST_URL ? describe : describe.skip;

dbBound("Contact — double envoi simultané (défaut connu)", () => {
  // Sécurité : verrouille la DB sur celle de test pour tout ce bloc.
  // Évite que les server actions touchent la DB dev/prod par accident.
  beforeAll(() => {
    if (DB_TEST_URL) {
      process.env["DATABASE_URL"] = DB_TEST_URL;
      process.env["DIRECT_URL"] = DB_TEST_URL;
    }
  });

  // Marqueur pour cleanup déterministe.
  const EMAIL_MARKER = "e2e-double-envoi@axion-ia-test.invalid";

  afterAll(async () => {
    if (!DB_TEST_URL) return;
    // Cleanup tous les enregistrements créés (idempotent).
    const { prisma } = await import("@/lib/prisma");
    try {
      await prisma.activityLog.deleteMany({
        where: { changes: { path: ["email"], equals: EMAIL_MARKER } },
      });
    } catch {
      /* table peut ne pas avoir la query JSON path selon Postgres version */
    }
    await prisma.submission.deleteMany({ where: { contactEmail: EMAIL_MARKER } });
    await prisma.newsletterSubscriber.deleteMany({ where: { email: EMAIL_MARKER } });
    await prisma.guideRequest.deleteMany({ where: { email: EMAIL_MARKER } });
    await prisma.$disconnect();
  });

  it("submitUnifiedContactAction is idempotent under double-click within 1s", async () => {
    const { submitUnifiedContactAction } = await import("@/features/unified-contact/actions");
    const { prisma } = await import("@/lib/prisma");

    const fdFactory = () => {
      const fd = new FormData();
      fd.set("type", "autre");
      fd.set("nom", "Double Submit Test");
      fd.set("email", EMAIL_MARKER);
      fd.set("telephone", "+33 6 12 34 56 78");
      fd.set("ville", "Paris");
      fd.set("message", "Double click test message Audit E2E P0-CONF-13 — twenty plus chars");
      fd.set("consent", "true");
      fd.set("locale", "fr");
      return fd;
    };

    const before = await prisma.submission.count({ where: { contactEmail: EMAIL_MARKER } });
    const [r1, r2] = await Promise.all([
      submitUnifiedContactAction({ ok: false, error: "" }, fdFactory()),
      submitUnifiedContactAction({ ok: false, error: "" }, fdFactory()),
    ]);
    const after = await prisma.submission.count({ where: { contactEmail: EMAIL_MARKER } });

    // Au moins une action passe ; rate-limit peut bloquer la 2e (acceptable),
    // mais on ne doit pas avoir 2 nouvelles submissions identiques.
    expect(r1.ok || r2.ok, "Aucune des deux soumissions n'a abouti").toBe(true);
    expect(after - before, "Plus de 1 submission créée — pas d'idempotence").toBeLessThanOrEqual(1);
  });
});
