// Essais de la console : ce que le WORKER envoie réellement. Rendu réel des cinq gabarits, processeur
// réel ; seuls le relais, la file et la base sont doublés.

import { describe, it, expect, vi, beforeAll } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  dernierHtml: "",
  dernierTexte: "",
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(): this {
      return this;
    }
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("../../lib/sanitize-job-data", () => ({ redactEmailValue: (v: string) => v }));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: vi.fn(), isDecryptedEmailUsable: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOpposition: { findFirst: async () => null },
    documentSignatureToken: {
      findUnique: async () => ({
        revokedAt: null,
        usedAt: null,
        expiresAt: new Date("2100-01-01"),
      }),
    },
  },
}));
// Trace d'envoi (REFONTE-447) : sans doublure, la tâche attendrait un vrai Redis.
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(), get: vi.fn(), del: vi.fn() } }));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: vi.fn(),
  noterTentativeEchouee: vi.fn(),
  noterIssueInconnue: vi.fn(),
  marquerAnnule: vi.fn(),
}));
vi.mock("@/server/email/copie-envoi", () => ({ enregistrerCopieEnvoi: vi.fn() }));
// Les retenues du départ ne sont pas l'objet de ce test : rien n'est retenu.
vi.mock("@/server/email/verdict-envoi", () => ({
  dateDeMiseAEcart: async () => null,
  estSollicitationSoumiseAOpposition: () => false,
  verdictAvantEnvoi: async () => ({ retenu: false }),
}));
vi.mock("@/server/email/relecture-au-depart", () => ({ RELECTURES_AU_DEPART: new Set() }));
vi.mock("@/server/qualiopi/financements/sommeil", () => ({ gabaritEnSommeil: () => false }));
vi.mock("@/lib/email/lien-signature", async (o) => ({
  ...(await o<typeof import("@/lib/email/lien-signature")>()),
  lienSignatureRefuseAuRendu: () => false,
}));
// Les codes à usage unique ne sont pas l'objet de ce test.
vi.mock("@/server/email/code-en-file", async (o) => ({
  ...(await o<typeof import("@/server/email/code-en-file")>()),
  payloadPourRendu: (_t: string, p: Record<string, unknown>) => p,
  codeDuPayload: () => null,
}));
// L'interrupteur 2027 est doublé pour rendre les deux châssis ; le fichier réel reste inchangé.
import { startEmailWorker } from "../email-worker";
import {
  ACCUEIL_ESSAI,
  AVIS_ESSAI,
  ESSAIS_APPORTEUR,
  chargeEssai,
  lienEssai,
} from "@/server/email/essai-apporteur";

type Processeur = (job: Record<string, unknown>) => Promise<unknown>;
let traiter: Processeur;

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  startEmailWorker();
  traiter = d.ctor.mock.calls[0]?.[1] as Processeur;
});

interface Envoi {
  subject: string;
  html: string;
  text: string;
  unsubscribeToken?: string;
  attachments?: unknown;
}

async function envoyer(template: string, payload: Record<string, unknown>): Promise<Envoi> {
  d.sendEmail.mockClear();
  await traiter({
    id: `essai-${template}`,
    name: template,
    data: { template, to: "essai@exemple.invalid", locale: "fr", payload },
    attemptsMade: 0,
    opts: { attempts: 5 },
  });
  expect(d.sendEmail, `${template} n'est pas parti`).toHaveBeenCalledTimes(1);
  return d.sendEmail.mock.calls[0]![0] as Envoi;
}

const liens = (html: string): string[] =>
  [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!).filter((h) => !h.startsWith("mailto:"));

describe("essai des e-mails apporteurs au départ du worker", () => {
  it.each(ESSAIS_APPORTEUR)(
    "$gabarit : objet [ESSAI], accueil ou page publique nue, aucun jeton",
    async ({ gabarit }) => {
      const e = await envoyer(gabarit, chargeEssai(gabarit));
      expect(e.subject.startsWith("[ESSAI] ")).toBe(true);
      expect(liens(e.html).length).toBeGreaterThan(0);
      const web = [...liens(e.html), ...(e.text.match(/https?:\/\/[^\s<>"'\])]+/g) ?? [])].map(
        (u) => u.replace(/[.,;:!?]+$/, ""),
      );
      // Chaque adresse est son propre résultat : accueil, ou page publique sans paramètre ni ancre.
      expect(web.filter((u) => lienEssai(u) !== u)).toEqual([]);
      expect(web.filter((u) => /[?#]/.test(u))).toEqual([]);
      expect(web).toContain(ACCUEIL_ESSAI);
      expect(e.text.startsWith(AVIS_ESSAI)).toBe(true);
      expect(e.html).toContain("mènent ici à la page d&#x27;accueil");
      if (gabarit === "candidature-commercial-confirmee") {
        expect(liens(e.html)).toContain(`${ACCUEIL_ESSAI}/appel/apporteur`);
      }
      expect(`${e.html}${e.text}`).not.toMatch(/token=|jeton|\/apporteur\/dossier/);
      expect(e.unsubscribeToken).toBeUndefined();
      expect(e.attachments).toBeUndefined();
    },
  );

  it.each([
    ["apporteur-contrat-signe", ["au plus tard le 10 du mois", "60 jours", "Camille"]],
    [
      "apporteur-presentation-recue-rendez-vous",
      ["Société Exemple", "jusqu'au 4 décembre 2026", "Camille"],
    ],
    ["apporteur-releve", ["600 €", "ESSAI-0001", "10 novembre 2026", "Camille"]],
    ["apporteur-virement-fait", ["600 €", "ESSAI-0001", "10 novembre 2026", "Camille"]],
  ] as const)("%s : aucun champ vide", async (gabarit, attendus) => {
    const e = await envoyer(gabarit, chargeEssai(gabarit));
    const texte = e.text.replace(/\s+/g, " ");
    for (const a of attendus) expect(texte).toContain(a);
    // Les phrases de repli d'un champ absent, et les restes d'une valeur manquante.
    expect(texte).not.toMatch(
      /undefined|null|NaN|indiquée en pièce jointe|présentation de l'entreprise/,
    );
  });

  it("témoin : sans la marque, l'e-mail garde son objet et son lien d'opposition", async () => {
    const { essaiApporteur: _marque, ...charge } = chargeEssai("apporteur-virement-fait");
    const e = await envoyer("apporteur-virement-fait", charge);
    expect(e.subject).not.toContain("[ESSAI]");
    expect(e.unsubscribeToken).toBeDefined();
  });
});
