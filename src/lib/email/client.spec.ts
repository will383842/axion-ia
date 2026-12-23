/**
 * Tests — transport SMTP (audit du 2026-08-16).
 *
 * Ce fichier n'avait aucun équivalent : la couverture de la chaîne d'e-mails
 * s'arrêtait au RENDU des gabarits. Le transport — c'est-à-dire l'endroit où on
 * décide si la production parle à Zoho en TLS authentifié ou retombe en clair
 * sur `localhost` — n'était vérifié par rien.
 *
 * Les deux propriétés testées ici sont des GARDES, et une garde ne vaut que si
 * elle rougit quand on la retire :
 *
 *   1. **Le refus du repli silencieux.** Sans identifiants en production, on
 *      lève au lieu d'envoyer en clair vers un relais local inexistant.
 *   2. **Le bridage du débit.** Le `pool` et ses bornes sont la moitié
 *      transport du correctif F-01 ; l'autre moitié est le `limiter` du worker.
 *      Les deux se retirent d'une ligne, sans que rien ne casse visiblement —
 *      la facture arrive des semaines plus tard, sous forme de réputation
 *      d'expéditeur dégradée.
 *
 * ⚠️ `_transport` est un singleton de module : chaque cas doit passer par
 * `vi.resetModules()` + import dynamique, sinon le second cas hérite du
 * transport construit par le premier et ne teste plus rien.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const createTransportMock = vi.fn();

vi.mock("nodemailer", () => ({
  default: { createTransport: (...a: unknown[]) => createTransportMock(...a) },
}));

const ENV_ORIGINE = { ...process.env };

/** Construit le transport et rend les options passées à nodemailer. */
async function optionsTransport(): Promise<Record<string, unknown>> {
  vi.resetModules();
  createTransportMock.mockReturnValue({ verify: vi.fn().mockResolvedValue(true) });
  const { verifyTransport } = await import("./client");
  await verifyTransport();
  return createTransportMock.mock.calls[0]?.[0] as Record<string, unknown>;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env["SMTP_HOST"] = "smtppro.zoho.eu";
  process.env["SMTP_PORT"] = "465";
  process.env["SMTP_USER"] = "contact@axion-ia.com";
  process.env["SMTP_PASS"] = "secret-de-test";
});

afterEach(() => {
  process.env = { ...ENV_ORIGINE };
});

describe("transport — le repli silencieux est refusé en production", () => {
  // 🔴 Le défaut d'origine : `SMTP_USER`/`SMTP_PASS` n'étaient déclarés nulle
  // part. Un secret perdu ou mal orthographié côté Coolify ne faisait pas
  // échouer le démarrage — il faisait retomber la PRODUCTION sur
  // `localhost:2525` avec `ignoreTLS`, et les e-mails cessaient simplement
  // d'arriver, sans une ligne d'erreur.
  it("lève en production quand les identifiants manquent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env["SMTP_USER"];
    delete process.env["SMTP_PASS"];
    vi.resetModules();
    const { sendEmail } = await import("./client");
    await expect(
      sendEmail({ to: "a@b.fr", subject: "s", html: "<p>h</p>", text: "h" }),
    ).rejects.toThrow(/SMTP_USER/);
    expect(createTransportMock).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  // Le dev et les tests tournent sans identifiants, contre un Mailhog local :
  // la garde ne doit mordre qu'en production, sinon elle rend le dépôt
  // inutilisable et se fait retirer.
  it("tolère l'absence d'identifiants hors production", async () => {
    delete process.env["SMTP_USER"];
    delete process.env["SMTP_PASS"];
    const opts = await optionsTransport();
    expect(opts["ignoreTLS"]).toBe(true);
    expect(opts["auth"]).toBeUndefined();
  });

  it("authentifie et chiffre quand les identifiants sont là", async () => {
    const opts = await optionsTransport();
    expect(opts["auth"]).toEqual({ user: "contact@axion-ia.com", pass: "secret-de-test" });
    // 465 = SSL implicite (l'hôte `smtppro` du plan payant Zoho).
    expect(opts["secure"]).toBe(true);
    expect(opts["ignoreTLS"]).toBeUndefined();
  });

  it("bascule en STARTTLS sur un port qui n'est pas 465", async () => {
    process.env["SMTP_PORT"] = "587";
    const opts = await optionsTransport();
    expect(opts["secure"]).toBe(false);
    expect(opts["requireTLS"]).toBe(true);
  });
});

describe("transport — le bridage du débit (F-01)", () => {
  // 🔴 Sans `pool`, nodemailer ouvre une connexion NEUVE et s'authentifie à
  // CHAQUE message. Croisé avec la concurrence du worker, un lot dense se
  // présentait au relais comme une série d'ouvertures simultanées répétées —
  // le profil qu'un relais lit comme une attaque.
  it("met les connexions en pool, bornées à 2", async () => {
    const opts = await optionsTransport();
    expect(opts["pool"]).toBe(true);
    expect(opts["maxConnections"]).toBe(2);
  });

  it("recycle la session après 100 messages", async () => {
    const opts = await optionsTransport();
    expect(opts["maxMessages"]).toBe(100);
  });

  // Soupape SOUS le limiteur BullMQ : elle protège le chemin qui contourne la
  // file. Ce chemin existe — `content-weekly-report-worker.ts` appelle
  // `sendEmail()` en direct.
  it("plafonne à 2 messages par seconde, file contournée comprise", async () => {
    const opts = await optionsTransport();
    expect(opts["rateDelta"]).toBe(1000);
    expect(opts["rateLimit"]).toBe(2);
  });
});

describe("verifyTransport — le verdict rendu au démarrage du worker", () => {
  // Personne ne vérifiait le relais : la première preuve qu'un identifiant
  // Zoho avait expiré était un e-mail qu'un stagiaire n'avait pas reçu.
  it("rend ok quand le relais répond", async () => {
    vi.resetModules();
    createTransportMock.mockReturnValue({ verify: vi.fn().mockResolvedValue(true) });
    const { verifyTransport } = await import("./client");
    await expect(verifyTransport()).resolves.toEqual({ ok: true });
  });

  // NE LÈVE PAS : un relais injoignable ne doit pas empêcher les quarante
  // autres workers de démarrer. Il rend le verdict, l'appelant crie.
  it("rend le motif sans lever quand le relais refuse", async () => {
    vi.resetModules();
    createTransportMock.mockReturnValue({
      verify: vi.fn().mockRejectedValue(new Error("535 authentification refusee")),
    });
    const { verifyTransport } = await import("./client");
    await expect(verifyTransport()).resolves.toEqual({
      ok: false,
      error: "535 authentification refusee",
    });
  });
});

// W1-S6 — un envoi ne peut plus durer sans fin, et son dépassement n'est jamais réessayé.
describe("transport — durée maximale totale d'un envoi", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const message = { to: "a@exemple.fr", subject: "s", html: "<p>h</p>", text: "h" };

  it("rejette à 600 s un envoi qui ne rend jamais, sans nouvel essai possible", async () => {
    vi.resetModules();
    createTransportMock.mockReturnValue({ sendMail: vi.fn(() => new Promise(() => {})) });
    const { sendEmail, DUREE_MAX_ENVOI_MS } = await import("./client");
    expect(DUREE_MAX_ENVOI_MS).toBe(600_000);
    vi.useFakeTimers();
    let erreur: unknown;
    void sendEmail(message).catch((e: unknown) => {
      erreur = e;
    });
    await vi.advanceTimersByTimeAsync(599_999);
    expect(erreur).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    // `UnrecoverableError` : le nom que BullMQ lit pour ne jamais reprendre le job.
    expect(erreur).toMatchObject({ code: "ETOTALTIMEOUT", name: "UnrecoverableError" });
    const { classerEchecEnvoi } = await import("@/server/queue/workers/email-worker");
    expect(classerEchecEnvoi(erreur)).toBe("ambigu");
  });

  it("ne laisse aucune minuterie après un envoi rapide ou refusé", async () => {
    vi.resetModules();
    const sendMail = vi
      .fn()
      .mockResolvedValueOnce({ messageId: "<m@x>" })
      .mockRejectedValueOnce(new Error("refus"));
    createTransportMock.mockReturnValue({ sendMail });
    const { sendEmail } = await import("./client");
    vi.useFakeTimers();
    await expect(sendEmail(message)).resolves.toEqual({ messageId: "<m@x>" });
    expect(vi.getTimerCount()).toBe(0);
    await expect(sendEmail(message)).rejects.toThrow("refus");
    expect(vi.getTimerCount()).toBe(0);
  });
});

// W1-S6 (relecture) — un envoi abandonné ne doit pas garder sa connexion au détriment des suivants.
describe("transport — après un dépassement de durée, le pool est renouvelé", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const message = { to: "a@exemple.fr", subject: "s", html: "<p>h</p>", text: "h" };
  const figer = () => new Promise<never>(() => {});

  /** Deux transports successifs : le premier ne rend jamais, le second accepte. */
  async function preparer() {
    vi.resetModules();
    const ancien = { sendMail: vi.fn((_m: { signal?: AbortSignal }) => figer()), close: vi.fn() };
    const neuf = { sendMail: vi.fn(async () => ({ messageId: "<m@x>" })), close: vi.fn() };
    createTransportMock.mockReset();
    createTransportMock.mockReturnValueOnce(ancien).mockReturnValueOnce(neuf);
    const client = await import("./client");
    vi.useFakeTimers();
    const envoyer = () => client.sendEmail(message).catch((e: unknown) => e);
    return { ancien, neuf, envoyer };
  }

  it("deux envois figés : le troisième part sur un pool neuf, l'ancien est fermé", async () => {
    const { ancien, neuf, envoyer } = await preparer();
    const figes = [envoyer(), envoyer()];
    await vi.advanceTimersByTimeAsync(600_000);
    await Promise.all(figes);
    await expect(envoyer()).resolves.toEqual({ messageId: "<m@x>" });
    expect(neuf.sendMail).toHaveBeenCalledTimes(1);
    expect(ancien.close).toHaveBeenCalledTimes(1);
    expect(neuf.close).not.toHaveBeenCalled();
  });

  it("chaque envoi abandonné libère sa connexion, et elle seule", async () => {
    const { ancien, envoyer } = await preparer();
    void envoyer();
    await vi.advanceTimersByTimeAsync(300_000);
    void envoyer();
    await vi.advanceTimersByTimeAsync(300_000);
    const signaux = ancien.sendMail.mock.calls.map((c) => c[0].signal);
    expect(signaux.map((s) => s?.aborted)).toEqual([true, false]);
  });

  it("un autre envoi en cours sur l'ancien pool n'est pas coupé ; son dépassement tardif n'efface pas le nouveau", async () => {
    const { ancien, neuf, envoyer } = await preparer();
    void envoyer(); // t = 0
    await vi.advanceTimersByTimeAsync(300_000);
    void envoyer(); // t = 300 s, même pool
    await vi.advanceTimersByTimeAsync(300_000); // le premier est abandonné
    await envoyer(); // pool neuf
    expect(ancien.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300_000); // le second est abandonné à son tour
    expect(ancien.close).toHaveBeenCalledTimes(1);
    await envoyer();
    expect(createTransportMock).toHaveBeenCalledTimes(2);
    expect(neuf.sendMail).toHaveBeenCalledTimes(2);
  });
});
