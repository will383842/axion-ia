/**
 * Fiche I2-2 — aperçu exact d'une réponse à un candidat, seul puis en groupe.
 *
 * VRAI rendu des gabarits, vrai masquage ; seuls la base, la session, la file, le
 * déchiffrement et le signataire du lien de suppression sont simulés. Valeurs factices.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const d = vi.hoisted(() => ({
  role: "admin" as string | null,
  lire: vi.fn(),
  creations: [] as Array<{
    data: { applicationId: string; subject: string; bodyHtml: string };
  }>,
  enqueue: vi.fn(),
  lien: vi.fn(),
  sentry: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: async () => (d.role ? { user: { id: "u1", role: d.role, name: "Admin" } } : null),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@sentry/nextjs", () => ({ captureException: (...a: unknown[]) => d.sentry(...a) }));
vi.mock("@/lib/email/review-stats", () => ({
  getPublishedReviewStats: async () => ({ count: 0, avg: 0 }),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) =>
    ({
      adrA: "a@exemple.test",
      adrB: "b@exemple.test",
      illisible: "[illisible]",
      preA: "Amina",
      preB: "Bruno",
    })[v] ?? "[illisible]",
  isDecryptedEmailUsable: (v: unknown) => typeof v === "string" && v.includes("@"),
}));
vi.mock("@/server/careers/lien-suppression-candidature", () => ({
  CHEMIN_SUPPRESSION_CANDIDATURE: "/candidature/supprimer",
  lienSuppressionCandidature: async (id: string) => {
    d.lien(id);
    const { SITE_URL } = await import("@/lib/site-url");
    return `${SITE_URL}/fr/candidature/supprimer?token=JETONSECRET-${id}`;
  },
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: async () => 1,
    jobApplicationReply: {
      findMany: async () => [],
      create: async (a: (typeof d.creations)[number]) => {
        d.creations.push(a);
        return { id: `r${d.creations.length}` };
      },
    },
    jobApplicationEvent: { findFirst: async () => null },
    jobApplication: { update: async () => ({}) },
  };
  const dossiers = () =>
    [
      [A, "adrA", "preA"],
      [B, "adrB", "preB"],
      [C, "illisible", "preB"],
    ].map(([id, email, firstName]) => ({
      id,
      email,
      firstName,
      lastName: null,
      locale: "fr",
      status: "reviewing",
      offerTitleSnap: "Monteur",
      offer: null,
    }));
  return {
    prisma: {
      jobApplication: {
        findUnique: async (q: { where: { id: string } }) => {
          d.lire();
          return dossiers().find((x) => x.id === q.where.id) ?? null;
        },
        findMany: async (q: { where: { id: { in: string[] } } }) => {
          d.lire();
          return dossiers().filter((x) => q.where.id.in.includes(x.id as string));
        },
      },
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      jobApplicationReply: { update: vi.fn() },
    },
  };
});
vi.mock("@/features/admin-job-applications/journal", () => ({
  consignerEvenement: async () => {},
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (...a: unknown[]) => {
    d.enqueue(...a);
    return { enqueued: true };
  },
}));

import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { rendreLiensOuvrables } from "@/lib/email/apercu-lecteur";
import * as gabarits from "@/lib/email/templates";
import { SITE_URL } from "@/lib/site-url";

import { apercuReponseCandidatAction, repondreAuCandidatAction } from "../reply-actions";
import { apercuReponseEnMasseAction, repondreEnMasseAction } from "../actions-reponse-en-masse";

const PREFIXE = `${SITE_URL}/fr/candidature/supprimer`;
const SAISIE = {
  applicationId: A,
  subject: "Votre candidature",
  bodyMarkdown: "Bonjour,\n\n**Merci** pour votre envoi.",
};
const GROUPE = {
  ids: [A, B, C],
  subject: "Pour vous, {prenom}",
  bodyMarkdown: "Bonjour {prenom},\n\nMerci.",
};
/** Ce que l'aperçu doit montrer d'un corps enregistré pour l'envoi. */
const montre = (html: string): string =>
  rendreLiensOuvrables(masquerSecretsEmail({ subject: "", html, text: "" }).html, {
    exclure: [PREFIXE],
  });
const formulaire = (): FormData => {
  const f = new FormData();
  for (const id of GROUPE.ids) f.append("ids", id);
  f.set("subject", GROUPE.subject);
  f.set("bodyMarkdown", GROUPE.bodyMarkdown);
  return f;
};

beforeEach(() => {
  d.role = "admin";
  d.creations.length = 0;
  d.lire.mockClear();
  d.enqueue.mockClear();
  d.lien.mockClear();
  d.sentry.mockClear();
});

describe("un seul candidat", () => {
  it("🔴 (1) objet et corps de l'aperçu = ceux de l'envoi, par la même fonction de rendu", async () => {
    const rendu = vi.spyOn(gabarits, "renderEmailTemplate");
    const apercu = await apercuReponseCandidatAction(SAISIE);
    expect((await repondreAuCandidatAction(SAISIE)).ok).toBe(true);
    if (!apercu.ok) throw new Error(apercu.error);
    const envoye = d.creations[0]!.data;
    expect(apercu.objet).toBe(envoye.subject);
    expect(apercu.html).toBe(montre(envoye.bodyHtml));
    expect(apercu.html).toContain("<strong");
    // Mêmes arguments, au lien de suppression près (fictif à l'aperçu).
    const [vu, parti] = rendu.mock.calls.map((c) => {
      const { lienSuppression, ...charge } = c[2] as Record<string, unknown>;
      expect(lienSuppression).toBeTruthy();
      return [c[0], c[1], charge, c[3]];
    });
    expect(vu).toEqual(parti);
    rendu.mockRestore();
  });

  it("🔴 (2) le lien de suppression est masqué, inerte, et aucun jeton n'est signé", async () => {
    const r = await apercuReponseCandidatAction(SAISIE);
    if (!r.ok) throw new Error(r.error);
    expect(d.lien).not.toHaveBeenCalled();
    expect(JSON.stringify(r)).not.toContain("JETONSECRET");
    expect(r.html).toContain("Supprimer ma candidature");
    expect(r.html).not.toMatch(/href="[^"]*candidature\/supprimer/);
    expect(r.html).not.toContain("token=apercu");
  });

  it("🔴 (4) même contrôle d'accès que l'envoi ; n'écrit ni n'envoie rien", async () => {
    await apercuReponseCandidatAction(SAISIE);
    expect(d.creations).toHaveLength(0);
    expect(d.enqueue).not.toHaveBeenCalled();
    d.lire.mockClear();
    for (const [role, error] of [
      ["editor", "forbidden"],
      [null, "unauthorized"],
    ] as const) {
      d.role = role;
      expect(await apercuReponseCandidatAction(SAISIE)).toEqual({ ok: false, error });
      expect(await repondreAuCandidatAction(SAISIE)).toEqual({ ok: false, error });
    }
    expect(d.lire).not.toHaveBeenCalled();
  });

  it("🔴 (7) un rendu en échec ne journalise rien", async () => {
    const rendu = vi
      .spyOn(gabarits, "renderEmailTemplate")
      .mockRejectedValue(new Error("a@exemple.test"));
    const journaux = (["log", "info", "warn", "error"] as const).map((n) =>
      vi.spyOn(console, n).mockImplementation(() => {}),
    );
    expect(await apercuReponseCandidatAction(SAISIE)).toEqual({
      ok: false,
      error: "render_failed",
    });
    expect((await apercuReponseEnMasseAction(GROUPE)).ok).toBe(false);
    for (const j of journaux) expect(j).not.toHaveBeenCalled();
    expect(d.sentry).not.toHaveBeenCalled();
    journaux.forEach((j) => j.mockRestore());
    rendu.mockRestore();
  });
});

describe("envoi groupé", () => {
  it("🔴 (3) l'aperçu d'un candidat au choix est celui de SON envoi, et dit combien recevront", async () => {
    const vuA = await apercuReponseEnMasseAction(GROUPE);
    const vuB = await apercuReponseEnMasseAction({ ...GROUPE, voir: B });
    expect(d.creations).toHaveLength(0);
    expect(d.enqueue).not.toHaveBeenCalled();
    expect(d.lien).not.toHaveBeenCalled();

    const envoi = await repondreEnMasseAction({ ok: false, error: "" }, formulaire());
    expect(envoi.ok && envoi.envoyees).toBe(2);
    for (const [vu, id, prenom, autre] of [
      [vuA, A, "Amina", "Bruno"],
      [vuB, B, "Bruno", "Amina"],
    ] as const) {
      if (!vu.ok || !vu.apercu) throw new Error("aperçu attendu");
      // L'adresse illisible n'est pas comptée.
      expect(vu.nombre).toBe(2);
      expect(vu.choix.map((c) => c.id)).toEqual([A, B]);
      expect(vu.apercu.id).toBe(id);
      const envoye = d.creations.find((c) => c.data.applicationId === id)!.data;
      expect(vu.apercu.objet).toBe(envoye.subject);
      expect(vu.apercu.html).toBe(montre(envoye.bodyHtml));
      expect(envoye.bodyHtml).toContain(prenom);
      expect(envoye.bodyHtml).not.toContain(autre);
      expect(envoye.bodyHtml).toContain(`JETONSECRET-${id}`);
      expect(envoye.bodyHtml).not.toContain(`JETONSECRET-${id === A ? B : A}`);
      expect(JSON.stringify(vu)).not.toContain("JETONSECRET");
    }
  });

  it("🔴 (4) même contrôle d'accès que l'envoi", async () => {
    for (const role of ["editor", null]) {
      d.role = role;
      expect(await apercuReponseEnMasseAction(GROUPE)).toEqual({
        ok: false,
        error: "Permission insuffisante.",
      });
      expect(await repondreEnMasseAction({ ok: false, error: "" }, formulaire())).toEqual({
        ok: false,
        error: "Permission insuffisante.",
      });
    }
    expect(d.lire).not.toHaveBeenCalled();
  });
});
