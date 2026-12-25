// S2-S1 + S11 — l'en-tête `List-Unsubscribe` dit la même chose que le corps, pour CHAQUE gabarit
// du catalogue et avec les DEUX châssis ; les alertes internes ne proposent plus de se désabonner.
//
// Rendu RÉEL des gabarits, processeur RÉEL du worker ; seuls le relais, la file et la base sont doublés.
// Le témoin lit les balises `<a>` du HTML : il n'emploie pas la fonction du worker.

import { describe, it, expect, vi, beforeAll } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  dernierHtml: "",
  dernierTexte: "",
  chassis: {} as Record<string, "ancienne" | "v2027">,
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
vi.mock("@/lib/email/v2027/interrupteur", async (o) => {
  const reel = await o<typeof import("@/lib/email/v2027/interrupteur")>();
  Object.assign(d.chassis, reel.EMAILS_2027);
  return { ...reel, EMAILS_2027: d.chassis };
});
vi.mock("@/lib/email/templates", async (o) => {
  const reel = await o<typeof import("@/lib/email/templates")>();
  return {
    ...reel,
    renderEmailTemplate: async (...a: Parameters<typeof reel.renderEmailTemplate>) => {
      const rendu = await reel.renderEmailTemplate(...a);
      d.dernierHtml = rendu.html;
      d.dernierTexte = rendu.text;
      return rendu;
    },
  };
});

import { startEmailWorker } from "../email-worker";
import { EMAIL_TEMPLATE_NAMES } from "@/lib/email/templates";
import { famille2027 } from "@/lib/email/v2027/familles";
import { FAMILLES_EMAIL_2027 } from "@/lib/email/v2027/interrupteur";
import { EMAIL_SIGNATURE } from "@/lib/email/legal-footer";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { rendreEmailManuel } from "@/server/email-manuel/rendu";

type Processeur = (job: Record<string, unknown>) => Promise<unknown>;
let traiter: Processeur;

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  startEmailWorker();
  traiter = d.ctor.mock.calls[0]?.[1] as Processeur;
});

const ARRET_RAPPELS = "https://axion-ia.com/questionnaire/rappels/1/jeton-factice";

/** Parties d'un HTML déjà rendu et stocké : couvertes par `email-worker.entetes-fil-reponses.spec.ts`. */
const REPONSES_A_LA_MAIN: ReadonlySet<string> = new Set([
  "submission-reply",
  "candidature-reponse",
  // HTML figé à l'aperçu, envoyé par son propre worker : le lien est vérifié plus bas, sur ce rendu.
  "email-manuel",
]);

/** Liens d'opposition ou de désabonnement réellement cliquables dans le HTML. */
function liensDeSortie(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)]
    .map((m) => m[1]!)
    .filter(
      (h) =>
        h.includes("/api/unsubscribe?token=") ||
        h.includes("/desabonnement?token=") ||
        h === ARRET_RAPPELS,
    );
}

async function envoyer(
  template: string,
  payload: Record<string, unknown> = PAYLOAD_EXEMPLE,
): Promise<{ entete: string | undefined; html: string; texte: string }> {
  d.sendEmail.mockClear();
  d.dernierHtml = "";
  await traiter({
    id: `job-${template}`,
    name: template,
    data: { template, to: "personne@client-test.fr", locale: "fr", payload },
    attemptsMade: 0,
    opts: { attempts: 5 },
  });
  expect(d.sendEmail, `${template} n'est pas parti`).toHaveBeenCalledTimes(1);
  const appel = d.sendEmail.mock.calls[0]![0] as { unsubscribeToken?: string };
  return { entete: appel.unsubscribeToken, html: d.dernierHtml, texte: d.dernierTexte };
}

const ALERTES = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "alertes");
/** Charge sans texte libre commençant par « Bonjour » : celui d'un candidat n'est pas une salutation. */
const CHARGE_ALERTE = {
  ...PAYLOAD_EXEMPLE,
  pitch: "Texte du candidat.",
  messageLibre: "Texte libre.",
  message: "Texte du message.",
};

describe.each(["ancienne", "v2027"] as const)("châssis %s", (chassis) => {
  beforeAll(() => {
    for (const f of FAMILLES_EMAIL_2027) d.chassis[f] = chassis;
  });

  it("🔴 chaque gabarit : en-tête présent si et seulement si le corps porte le lien", async () => {
    const ecarts: string[] = [];
    for (const nom of EMAIL_TEMPLATE_NAMES.filter((n) => !REPONSES_A_LA_MAIN.has(n))) {
      const { entete, html } = await envoyer(nom);
      expect(html.includes("data-famille-2027="), nom).toBe(chassis === "v2027");
      if ((entete !== undefined) !== liensDeSortie(html).length > 0) {
        ecarts.push(
          `${nom} : en-tête ${entete ? "posé" : "absent"}, liens ${liensDeSortie(html).length}`,
        );
      }
    }
    expect(ecarts).toEqual([]);
  }, 180_000);

  it("e-mail écrit à la main : le HTML figé porte le lien d'opposition (l'en-tête est toujours posé)", async () => {
    const { html } = await rendreEmailManuel({
      objet: "Suite à notre échange",
      corpsSource: "Bonjour,\n\nVoici la suite.",
      signature: "L'équipe",
      destinataire: "personne@client-test.fr",
    });
    expect(html.includes("data-famille-2027=")).toBe(chassis === "v2027");
    expect(liensDeSortie(html).length).toBeGreaterThan(0);
  });

  it("témoin de prospection : le lien et l'en-tête restent", async () => {
    for (const nom of ["roi-report", "lead-apporteur-relance", "apporteur-invitation-appel"]) {
      const { entete, html } = await envoyer(nom);
      expect(liensDeSortie(html).length, nom).toBeGreaterThan(0);
      expect(entete, nom).toBeDefined();
    }
  });

  it("le lien « ne plus recevoir de rappel » garde l'en-tête", async () => {
    const { entete, html } = await envoyer("questionnaire-avant-audit-relance", {
      ...PAYLOAD_EXEMPLE,
      lienArret: ARRET_RAPPELS,
    });
    expect(liensDeSortie(html)).toEqual([ARRET_RAPPELS]);
    expect(entete).toBeDefined();
  });

  it("les sept alertes internes sont bien là", () => {
    expect(ALERTES).toHaveLength(7);
  });

  it.each(ALERTES)(
    "🔴 %s : ni opposition, ni en-tête, ni salutation, ni signature",
    async (nom) => {
      const { entete, html, texte } = await envoyer(nom, CHARGE_ALERTE);
      expect(liensDeSortie(html)).toEqual([]);
      expect(entete).toBeUndefined();
      expect(texte).not.toMatch(/(^|\n)\s*(Bonjour|Hello)\b/);
      expect(html).not.toContain('data-bloc="signature"');
      expect(texte).not.toContain(EMAIL_SIGNATURE.fullName);
      // La ligne « répondez » : tenue par l'ancien châssis (celui qui envoie). Le châssis 2027,
      // éteint, l'écrit encore dans `ChassisV2027.tsx` — signalé, hors des fichiers de ce lot.
      if (chassis === "ancienne") expect(texte).not.toContain("Répondez simplement à cet e-mail");
    },
  );
});
