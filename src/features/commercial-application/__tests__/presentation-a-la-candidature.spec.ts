/**
 * « Présenté par » à la candidature : le code porté par l'adresse de la page arrive à `enregistrerPresentation`
 * après chaque création de ligne, et ne pèse jamais sur la candidature.
 *
 * L'ordre compte : la capture à l'écran 1 crée la PREMIÈRE ligne de la personne. Sans son appel, la candidature
 * envoyée ensuite la trouverait « déjà connue ».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "33333333-3333-4333-8333-333333333333";
const CODE = "aaaaaaaaaa";

const creer = vi.fn(async (_a: unknown) => ({ id: ID, submittedAt: new Date("2026-12-27") }));
const existante = vi.fn(async (_a: unknown) => null as { id: string } | null);
const lireCarte = vi.fn(async (_a: unknown): Promise<null> => {
  throw new Error("table absente");
});
const presenter = vi.fn();
const signaler = vi.fn();
let referer: string | null = null;
/** Ce que `after` a reçu : joué par `apresLaReponse`, comme Next le fait une fois la réponse partie. */
const apres: Array<() => unknown> = [];
async function apresLaReponse(): Promise<void> {
  for (const tache of apres.splice(0)) await tache();
}

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (tache: () => unknown) => void apres.push(tache),
}));

vi.mock("@/features/apporteurs-reseau/presentation-lien", async (original) => {
  const reel = await original<typeof import("@/features/apporteurs-reseau/presentation-lien")>();
  return {
    ...reel,
    enregistrerPresentation: async (c: Parameters<typeof reel.enregistrerPresentation>[0]) => {
      presenter(c);
      await reel.enregistrerPresentation(c);
    },
  };
});
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerException: (...a: unknown[]) => signaler(...a),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, panne: false }),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.41",
  ipDepuisEntetes: () => "203.0.113.41",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: {
      create: (a: unknown) => creer(a),
      findFirst: (a: unknown) => existante(a),
      count: async () => 0,
    },
    apporteurCarteCode: { findUnique: (a: unknown) => lireCarte(a) },
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(referer ? { referer } : {}),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@sentry/nextjs", () => ({
  captureException: () => undefined,
  captureMessage: () => undefined,
}));
vi.mock("@/server/calendly/rattachement-orphelins", () => ({
  rattacherOrphelinsDeLaFiche: async () => undefined,
}));
vi.mock("@/server/meta/conversions-api", () => ({ envoyerLeadMeta: async () => undefined }));
vi.mock("@/server/notifications", () => ({ notify: async () => ({ ok: true }) }));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async () => ({ enqueued: true }),
  emailsQueue: null,
}));
vi.mock("../relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: async () => undefined,
  planifierRelancesLeadApporteur: async () => undefined,
  planifierKitDossierCommence: async () => undefined,
}));
vi.mock("@/lib/consents", () => ({
  recordConsentEvent: async () => true,
  CONSENT_FORM_REFS: { leadApporteur: "a", commercialApplication: "b" },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `chiffre(${v})`,
  decryptPii: (v: string) => v,
  PII_DECRYPT_PLACEHOLDER: "?",
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash-ip" }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

const { submitLeadApporteurAction } = await import("../lead-actions");
const { submitCommercialApplicationAction } = await import("../actions");
const { capturerContactDossierAction } = await import("../capture-actions");
const { codeDeLAdresse } = await import("../code-presentation");

const contact = { email: "nadia@example.com", telephone: "06 12 34 56 78" };

function formulaire(payload: unknown): FormData {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(payload));
  fd.set("locale", "fr");
  return fd;
}

const adresse = (page: string, code: string | null) =>
  `https://exemple.invalid${page}${code ? `?presente-par=${code}` : ""}`;

/** Les trois créations de ligne, avec le code (ou non) dans l'adresse de la page. */
const CHEMINS: Record<string, (code: string | null) => Promise<{ ok: boolean }>> = {
  "premier contact": (code) =>
    submitLeadApporteurAction(
      { ok: false, error: "" },
      formulaire({
        prenom: "Nadia",
        ...contact,
        consent: true,
        contexte: { query: code ? `?utm_source=facebook&presente-par=${code}` : "?utm_source=x" },
      }),
    ),
  "capture à l'écran 1": (code) => {
    referer = adresse("/fr/devenir-commercial-ia/candidature", code);
    return capturerContactDossierAction(
      { prenom: "Nadia", nom: "Durand", ...contact, consent: true },
      "fr",
    );
  },
  "dossier complet": (code) => {
    referer = adresse("/fr/devenir-commercial-ia/candidature", code);
    return submitCommercialApplicationAction(
      { ok: false, error: "" },
      formulaire({
        prenom: "Nadia",
        nom: "Durand",
        ...contact,
        ville: "Lyon",
        codePostal: "69001",
        b2bDejaVendu: false,
        experiences: [
          {
            entreprise: "Exemple",
            ville: "Lyon",
            poste: "Conseil",
            debut: "2020-01",
            posteActuel: true,
          },
        ],
        iaUtilise: false,
        informatiqueUtilise: false,
        zoneMobile: true,
        pitch: "a".repeat(200),
        disponibilite: "2027-02",
        deplacement: "oui",
        permisVehicule: true,
        b2bAnnees: "5-10",
        consent: true,
      }),
    );
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  referer = null;
  apres.length = 0;
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe.each(Object.entries(CHEMINS))("« présenté par » — %s", (_nom, envoyer) => {
  it("transmet le code de l'adresse, après la création de la ligne", async () => {
    expect(await envoyer(CODE)).toMatchObject({ ok: true });
    // La candidature a déjà sa réponse : rien n'a encore été lu ni écrit pour « présenté par ».
    expect(presenter).not.toHaveBeenCalled();
    await apresLaReponse();
    expect(presenter).toHaveBeenCalledTimes(1);
    expect(presenter.mock.calls[0]?.[0]).toMatchObject({
      submissionId: ID,
      codeDuLien: CODE,
      candidat: contact,
    });
    expect(creer.mock.invocationCallOrder[0]!).toBeLessThan(presenter.mock.invocationCallOrder[0]!);
  });

  it("une panne de l'enregistrement ne bloque pas la candidature", async () => {
    expect((await envoyer(CODE)).ok).toBe(true);
    await apresLaReponse();
    expect(lireCarte).toHaveBeenCalled();
    expect(signaler).toHaveBeenCalled();
  });

  it("sans code : rien n'est lu", async () => {
    expect((await envoyer(null)).ok).toBe(true);
    await apresLaReponse();
    expect(lireCarte).not.toHaveBeenCalled();
  });

  it("réglage éteint : rien n'est lu, même avec un code", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "false");
    expect((await envoyer(CODE)).ok).toBe(true);
    await apresLaReponse();
    expect(lireCarte).not.toHaveBeenCalled();
  });
});

describe("code porté par l'adresse", () => {
  it.each([null, "", "http://[", "https://exemple.invalid/fr", "?utm_source=x"])(
    "sans code lisible (%s) : null, sans lever",
    (adresse) => expect(codeDeLAdresse(adresse)).toBeNull(),
  );
});

describe("personne déjà capturée", () => {
  it("la capture à l'écran 1 ne présente pas une ligne qu'elle n'a pas créée", async () => {
    existante.mockResolvedValueOnce({ id: ID });
    await CHEMINS["capture à l'écran 1"]!(CODE);
    await apresLaReponse();
    expect(creer).not.toHaveBeenCalled();
    expect(presenter).not.toHaveBeenCalled();
  });
});
