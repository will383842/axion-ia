/**
 * Outillage commun des tests « chaîne e-mails » (contre un vrai Postgres).
 *
 * Seule la FRONTIÈRE extérieure est simulée : BullMQ (file et worker), SMTP (`nodemailer`), le réseau (`fetch`) et
 * Redis (petit magasin en mémoire).
 * Tout le reste est le vrai code : `enqueueEmail`, journal des e-mails, le processeur du worker (relecture au départ,
 * rebond, mise à l'écart), le rendu du gabarit et `sendEmail`. Aucune connexion à un serveur, aucun e-mail réel.
 */
import { expect, vi } from "vitest";

export const baseJetable = (() => {
  const url = process.env["DATABASE_URL"];
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

/** Clés et adresses d'essai, posées avant tout import du produit. */
export function poserEnvironnement(): void {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  process.env["AUTH_SECRET"] = "secret-d-essai-".repeat(4);
  // Redis « stub » du produit (`src/lib/redis.ts`) : aucune connexion. `get`, `set` et `del` sont tenus en
  // mémoire par `redisSimule` : le stub rend `null` à tout, ce que la trace d'envoi lit « la clé existe ».
  process.env["REDIS_URL"] = "redis://stub.invalid:6379";
  delete process.env["BULLMQ_DISABLED"];
  for (const cle of Object.keys(process.env)) {
    if (cle.startsWith("TELEGRAM_")) delete process.env[cle];
  }
}

export interface MailSorti {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface JobEnFile {
  id: string;
  name: string;
  data: Record<string, unknown>;
  opts: Record<string, unknown>;
  /** Posée au premier départ, puis gardée : une tâche rejouée garde sa date, comme avec BullMQ. */
  timestamp?: number;
}

const magasin = new Map<string, { valeur: string; expireA: number | null }>();

const lire = (cle: string) => {
  const e = magasin.get(cle);
  if (e && e.expireA !== null && e.expireA <= Date.now()) {
    magasin.delete(cle);
    return undefined;
  }
  return e;
};

/** `get`, `set` (avec `EX` et `NX`) et `del` comme ioredis ; le reste reste au stub du produit. */
const memoire = {
  get: async (cle: string) => lire(cle)?.valeur ?? null,
  set: async (cle: string, valeur: string, ...options: Array<string | number>) => {
    const mots = options.map((o) => String(o).toUpperCase());
    if (mots.includes("NX") && lire(cle)) return null;
    const ex = mots.indexOf("EX");
    magasin.set(cle, {
      valeur: String(valeur),
      expireA: ex < 0 ? null : Date.now() + Number(options[ex + 1]) * 1000,
    });
    return "OK";
  },
  del: async (...cles: string[]) => cles.filter((c) => lire(c) && magasin.delete(c)).length,
};

export function redisSimule<T extends { redis: object }>(reel: T): T {
  return {
    ...reel,
    redis: new Proxy(reel.redis, {
      get: (cible, prop) =>
        prop in memoire
          ? memoire[prop as keyof typeof memoire]
          : (cible as Record<string | symbol, unknown>)[prop],
    }),
  };
}

interface Etat {
  jobs: Map<string, JobEnFile>;
  processeur: ((job: unknown, token?: string) => Promise<unknown>) | null;
  mails: MailSorti[];
  requetes: string[];
}

export const etat: Etat = { jobs: new Map(), processeur: null, mails: [], requetes: [] };

export function bullmqSimule() {
  class Queue {
    constructor(readonly name: string) {}
    async add(name: string, data: Record<string, unknown>, opts: Record<string, unknown> = {}) {
      const id = String(opts["jobId"] ?? `${name}-${etat.jobs.size + 1}`);
      // Comme BullMQ : un `jobId` déjà en file n'est pas ajouté une seconde fois.
      if (this.name === "emails" && !etat.jobs.has(id)) {
        etat.jobs.set(id, { id, name, data: structuredClone(data), opts });
      }
      return { id };
    }
    async getJob(id: string) {
      const j = etat.jobs.get(id);
      return j
        ? {
            ...j,
            isFailed: async () => false,
            getState: async () => "waiting",
            remove: async () => void etat.jobs.delete(id),
          }
        : null;
    }
    async getJobs() {
      return [];
    }
    async waitUntilReady() {}
    async upsertJobScheduler() {}
    async close() {}
    on() {
      return this;
    }
  }
  class Worker {
    constructor(name: string, processeur: NonNullable<Etat["processeur"]>) {
      if (name === "emails") etat.processeur = processeur;
    }
    on() {
      return this;
    }
  }
  class DelayedError extends Error {}
  class UnrecoverableError extends Error {}
  return { Queue, Worker, DelayedError, UnrecoverableError };
}

export function connexionSimulee() {
  const connexion = {};
  return {
    getBullConnection: () => connexion,
    getBullConnectionOrThrow: () => connexion,
    isBullmqDisabled: () => false,
  };
}

export function nodemailerSimule() {
  const createTransport = () => ({
    sendMail: async (m: { to: string; subject: string; html: string; text: string }) => {
      etat.mails.push({ to: String(m.to), subject: m.subject, html: m.html, text: m.text });
      return { messageId: `<essai-${etat.mails.length}@exemple.invalid>` };
    },
    verify: async () => true,
    close: () => undefined,
  });
  return { default: { createTransport }, createTransport };
}

/** Le réseau : tout appel sortant échoue et est noté. Un test peut répondre à certaines adresses. */
export function couperLeReseau(repondre?: (url: string) => unknown): void {
  vi.stubGlobal("fetch", async (entree: unknown) => {
    const url = String(entree instanceof Request ? entree.url : entree);
    etat.requetes.push(url);
    const corps = repondre?.(url);
    if (corps === undefined) throw new Error("réseau coupé pour l'essai");
    return new Response(JSON.stringify(corps), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
}

export async function demarrerWorker(): Promise<void> {
  const { startEmailWorker } = await import("@/server/queue/workers/email-worker");
  startEmailWorker();
}

export function viderLaFile(): void {
  etat.jobs.clear();
  etat.mails.length = 0;
  magasin.clear();
}

/** Les jobs en file dont le destinataire est `adresse`. */
export const jobsPour = (adresse: string): JobEnFile[] =>
  [...etat.jobs.values()].filter((j) => j.data["to"] === adresse);

export const mailsPour = (adresse: string): MailSorti[] =>
  etat.mails.filter((m) => m.to === adresse);

/**
 * Le DÉPART : chaque job en file passe dans le vrai processeur du worker, puis quitte la file. Tout e-mail parti est
 * contrôlé (partie D).
 */
export async function faireLesDeparts(): Promise<Array<{ gabarit: string; mail: MailSorti }>> {
  if (!etat.processeur) throw new Error("worker non démarré");
  const partis: Array<{ gabarit: string; mail: MailSorti }> = [];
  for (const j of [...etat.jobs.values()]) {
    etat.jobs.delete(j.id);
    const dejaPartis = etat.mails.length;
    await etat.processeur(
      {
        id: j.id,
        name: j.name,
        data: j.data,
        opts: { attempts: 5, ...j.opts },
        attemptsMade: 0,
        attemptsStarted: 1,
        stalledCounter: 0,
        timestamp: (j.timestamp ??= Date.now()),
        updateData: async (d: Record<string, unknown>) => void (j.data = d),
        moveToDelayed: async () => undefined,
      },
      "jeton-d-essai",
    );
    for (const mail of etat.mails.slice(dejaPartis)) {
      verifierContenu(mail);
      partis.push({ gabarit: j.name, mail });
    }
  }
  return partis;
}

const INTERDITS = ["enc:v", "[encrypted", "undefined", "[object Object]"];

/** Partie D : ni chiffré, ni texte de remplacement d'une donnée illisible, ni `undefined`, ni `null` visible. */
export function verifierContenu(m: MailSorti): void {
  expect(m.subject.length).toBeGreaterThan(0);
  expect(m.text.length).toBeGreaterThan(0);
  const visible = m.html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ");
  for (const [partie, contenu] of Object.entries({
    sujet: m.subject,
    html: m.html,
    texte: m.text,
  })) {
    for (const motif of INTERDITS) {
      expect(contenu.includes(motif), `${m.subject} : « ${motif} » dans le ${partie}`).toBe(false);
    }
  }
  for (const contenu of [m.subject, visible, m.text]) {
    expect(contenu, `${m.subject} : « null » visible`).not.toMatch(/\bnull\b/);
  }
}
