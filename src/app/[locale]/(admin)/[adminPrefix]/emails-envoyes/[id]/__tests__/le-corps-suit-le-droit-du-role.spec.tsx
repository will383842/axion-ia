/**
 * Journal « E-mails envoyés » : le corps suit la règle de l'aperçu avant envoi.
 * Table rôles × gabarits sur la page de détail ET sur la lecture plein écran. La ligne
 * (objet, destinataire, état) reste affichée ; seul le corps est remplacé par une phrase.
 * Vraies règles de droit ; la session et la base sont simulées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";

const d = vi.hoisted(() => ({
  role: null as string | null,
  charger: vi.fn(),
  ligne: vi.fn(),
  copie: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: d.role } }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/refonte/apercu", () => ({ lireApercu: async () => false }));
vi.mock("@/server/email/rebond-dur", () => ({ adressesEnRebondDur: async () => new Set() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findUnique: (...a: unknown[]) => d.ligne(...a) },
    emailLogContent: { findUnique: (...a: unknown[]) => d.copie(...a) },
    // Aucune adresse connue d'apporteur ni de candidat : seul le gabarit dit « apporteur ».
    apporteurReseau: { findMany: async () => [] },
    apporteurChangementEmail: { findMany: async () => [] },
    submission: { findMany: async () => [] },
  },
}));
vi.mock("@/features/admin-emails/detail", async (orig) => ({
  ...(await orig<typeof import("@/features/admin-emails/detail")>()),
  chargerDetailEmail: (...a: unknown[]) => d.charger(...a),
}));

import { sourceLecture } from "@/server/email/lecture-plein-ecran";
import Page from "../page";

const ID = "3f2a9c1e-8b7d-4e6f-a5c4-1b2d3e4f5a6b";
const CORPS = "CORPS-CONFIDENTIEL";
const OBJET = "Objet visible de la ligne";

const ROLES = [
  "super_admin",
  "admin",
  "responsable_qualite",
  "secretaire",
  "editor",
  "reader",
] as const;
const ADMINS: readonly string[] = ["super_admin", "admin"];

const GARDES = [
  "devis-envoi",
  "relance-devis-client",
  "devis-commande-confirmation",
  "piece-exemplaire-signe",
  "visio-email-suivi",
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-virement-fait",
  "apporteur-commission-avoir-client",
  "apporteur-commission-suspension",
  "apporteur-non-commissionne",
];
const LIBRES = ["contact-confirmed", "facture-envoi", "convention-envoi"];

const table = [...GARDES, ...LIBRES].flatMap((gabarit) =>
  ROLES.map((role) => ({
    gabarit,
    role,
    lit: LIBRES.includes(gabarit) || ADMINS.includes(role),
  })),
);

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  d.copie.mockReset().mockResolvedValue({ subject: OBJET, html: `<p>${CORPS}</p>`, text: CORPS });
});

function poser(gabarit: string): void {
  d.ligne.mockResolvedValue({ template: gabarit, recipient: "destinataire@example.invalid" });
  d.charger.mockResolvedValue({
    id: ID,
    template: gabarit,
    recipient: "destinataire@example.invalid",
    locale: "fr",
    marketing: false,
    status: "sent",
    attempts: 1,
    error: null,
    bounceType: null,
    bounceReason: null,
    bouncedAt: null,
    sentAt: new Date("2026-09-28T09:00:00Z"),
    failedAt: null,
    dueAt: null,
    createdAt: new Date("2026-09-28T08:59:00Z"),
    entityType: null,
    entityId: null,
    providerMessageId: null,
    copie: {
      subject: OBJET,
      html: `<p>${CORPS}</p>`,
      text: CORPS,
      attachmentNames: [],
      secretsMasques: 0,
      createdAt: new Date("2026-09-28T09:00:01Z"),
    },
  });
}

describe.each(table)("$gabarit, rôle $role", ({ gabarit, role, lit }) => {
  it("page de détail", async () => {
    poser(gabarit);
    d.role = role;
    const html = renderToStaticMarkup(
      (await Page({
        params: Promise.resolve({ adminPrefix: "p", id: ID }),
        searchParams: Promise.resolve({}),
      })) as ReactElement,
    );
    // Un e-mail d'apporteur, pour un rôle sans la rubrique : ni objet, ni adresse, ni corps.
    const masque = gabarit.startsWith("apporteur-") && ["editor", "reader"].includes(role);
    expect(html.includes(OBJET)).toBe(!masque);
    expect(html.includes("destinataire@example.invalid")).toBe(!masque);
    expect(html.includes(CORPS)).toBe(lit);
    expect(html.includes("réservé à la direction")).toBe(!lit && !masque);
  });

  it("lecture plein écran", async () => {
    poser(gabarit);
    const r = await sourceLecture("envoye")!.charger(ID, { role });
    expect(r.ok).toBe(lit);
    if (!r.ok) {
      expect(r.statut).toBe(403);
      expect(d.copie).not.toHaveBeenCalled();
    }
  });
});

describe("rôle absent ou inconnu : refus", () => {
  it.each([null, undefined, "n_importe_quoi"])("%s", async (role) => {
    for (const gabarit of GARDES) {
      poser(gabarit);
      expect((await sourceLecture("envoye")!.charger(ID, { role })).ok).toBe(false);
    }
  });
});
