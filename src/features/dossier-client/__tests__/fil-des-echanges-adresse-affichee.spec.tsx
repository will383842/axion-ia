/**
 * Fiche E6 — ce qui s'AFFICHE : l'adresse du destinataire d'un e-mail du fil n'apparaît dans le
 * HTML que si la lecture a été autorisée à la demander.
 *
 * Chaîne complète : rôle → drapeau `avecAdresse` → données du fil → rendu. Le rôle est jugé par le
 * prédicat PARTAGÉ des fiches (`peutVoirEmailsDesFiches`), celui-là même que la page emploie ;
 * le composant, lui, ne juge rien — il affiche ce qu'on lui donne, et rien d'autre.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  rencontre: { findMany: vi.fn() },
  emailLog: { findMany: vi.fn() },
  emailOutbox: { findMany: vi.fn() },
  questionnaireAvantAuditCourrier: { findMany: vi.fn() },
  clientFusion: { findMany: vi.fn(async () => []) },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const idsMock = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin-emails/rattachement-client", () => ({ idsLiesAuClient: idsMock }));

import { FilDesEchanges } from "@/components/admin/dossier-client/FilDesEchanges";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";
import type { EchangeDuFil } from "../fil-des-echanges";
import { lireFilDesEchanges } from "../fil-des-echanges";

const ADRESSE = "claire.enregistree@exemple-fictif.fr";

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.clientFusion.findMany.mockResolvedValue([]);
  prismaMock.rencontre.findMany.mockResolvedValue([]);
  prismaMock.emailOutbox.findMany.mockResolvedValue([]);
  prismaMock.questionnaireAvantAuditCourrier.findMany.mockResolvedValue([]);
  idsMock.mockResolvedValue(["e1"]);
  prismaMock.emailLog.findMany.mockResolvedValue([
    {
      id: "l1",
      template: "devis-envoi",
      status: "sent",
      createdAt: new Date("2026-11-10T10:00:00Z"),
      sentAt: new Date("2026-11-10T10:01:00Z"),
      contenu: { subject: "Votre devis" },
      recipient: ADRESSE,
    },
  ]);
});

afterEach(() => {
  idsMock.mockReset();
});

// Les NOMS des destinataires sont lus par un composant asynchrone (non rendu ici) : on les donne
// déjà lus — un objet vide —, exactement comme la spec existante du fil. L'adresse, elle, vient
// du fil lui-même et se rend sans rien d'autre.
const rendre = (fil: ReadonlyArray<EchangeDuFil>): string =>
  renderToStaticMarkup(
    <FilDesEchanges fil={fil} clientId="cl" adminPrefix="adm" destinataires={{}} />,
  );

describe("le rôle qui ouvre l'adresse est celui des fiches, et lui seul", () => {
  it("admin et super_admin seulement", () => {
    expect(peutVoirEmailsDesFiches("admin")).toBe(true);
    expect(peutVoirEmailsDesFiches("super_admin")).toBe(true);
    for (const role of ["reader", "editor", "secretaire", "responsable_qualite", null, undefined]) {
      expect(peutVoirEmailsDesFiches(role), `rôle ${String(role)}`).toBe(false);
    }
  });
});

describe("l'adresse du destinataire dans le HTML du fil", () => {
  it("rôle non administrateur : la lecture ne la demande pas, et le HTML ne la contient pas", async () => {
    // Exactement ce que fait la page pour un rôle hors `peutVoirEmailsDesFiches` : pas de drapeau.
    const { fil } = await lireFilDesEchanges("client-non-admin", "adm");

    const html = rendre(fil);

    expect(html).toContain("Votre devis");
    expect(html).not.toContain(ADRESSE);
    expect(html).not.toMatch(/@/);
  });

  it("administrateur : elle apparaît sous l'objet", async () => {
    const { fil } = await lireFilDesEchanges("client-admin", "adm", true);

    const html = rendre(fil);

    expect(html).toContain("Votre devis");
    expect(html).toContain(ADRESSE);
  });
});
