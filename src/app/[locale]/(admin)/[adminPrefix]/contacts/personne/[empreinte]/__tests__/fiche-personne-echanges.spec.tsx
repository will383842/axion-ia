/**
 * Lot L6 — le bloc « Échanges » de la fiche personne.
 *
 * Tient : les demandes ordinaires de la personne alimentent le fil ; le texte n'est lu que pour
 * `peutVoirEmailsDesFiches` ; aucun bloc pour une personne sans demande ordinaire ; la pastille
 * Prospect / Client est posée sur la personne, JAMAIS sur une trace apporteur ou candidature.
 * Aucune adresse réelle : domaine `.test`.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EntreeFil, Fil } from "@/features/echanges/fil-conversation";

const EMPREINTE = "b".repeat(64);

const d = vi.hoisted(() => ({
  session: null as unknown,
  submissionIds: [] as string[],
  telephone: null as string | null,
  filPanne: false,
  appels: [] as { ids: readonly string[]; voitCorps: boolean }[],
  statut: "prospect" as string,
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => {} }));
vi.mock("@/features/personne/fiche-personne", () => ({
  lireFichePersonne: async (empreinte: string) => ({
    empreinte,
    nom: "Camille Durand",
    traces: [
      {
        id: "app-1",
        monde: "apporteur",
        intitule: "Candidature apporteur",
        detail: null,
        quand: new Date("2026-06-01T10:00:00Z"),
        chemin: "contacts/commercial/app-1",
      },
      {
        id: "job-1",
        monde: "emploi",
        intitule: "Candidature à une offre",
        detail: "Formateur",
        quand: new Date("2026-05-01T10:00:00Z"),
        chemin: "contacts/candidatures/job-1",
      },
    ],
    compte: { apporteur: 1, emploi: 1, autre: 0 },
    desDeuxCotes: true,
    adresses: [],
    submissionIds: d.submissionIds,
    telephone: d.telephone,
    ficheClientId: null,
    adresseDemande: "camille@exemple.test",
  }),
}));
vi.mock("@/features/admin-emails/emails-de-la-personne", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/admin-emails/emails-de-la-personne")>()),
  lireEmailsAdressesA: async () => ({ emails: [], tronque: false }),
}));
vi.mock("@/server/qualiopi/crm/entrees", () => ({
  findClientById: async () => null,
  fichesDeLAdresse: async () => [
    { id: "c1", numero: "C-1", raisonSociale: "Société Test", statut: d.statut },
  ],
}));
vi.mock("@/features/echanges/fil-personne", () => ({
  lireFilPersonne: async (ids: readonly string[], options: { voitCorps: boolean }) => {
    d.appels.push({ ids, voitCorps: options.voitCorps });
    if (d.filPanne) throw new Error("panne");
    const e = (cle: string, sens: "recu" | "envoye", jour: number, texte: string): EntreeFil => ({
      cle,
      source: sens === "recu" ? "recues" : "console",
      sens,
      date: new Date(Date.UTC(2026, 11, jour, 9)),
      titre: `Objet ${cle}`,
      texte: options.voitCorps ? texte : null,
      citation: null,
      texteReserve: !options.voitCorps,
      automatique: false,
      autreExpediteur: false,
      pieceJointe: false,
      lienZoho: null,
    });
    const fil: Fil = {
      enPanne: [],
      entrees: [e("a", "envoye", 1, "TEXTE-ENVOYE"), e("b", "recu", 2, "TEXTE-RECU")],
    };
    return fil;
  },
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/contacts/personne/[empreinte]/page";

beforeEach(() => {
  d.session = null;
  d.submissionIds = [];
  d.telephone = null;
  d.filPanne = false;
  d.appels = [];
  d.statut = "prospect";
});

async function rendre(role: string): Promise<string> {
  d.session = { user: { id: "u1", role } };
  const el = await Page({
    params: Promise.resolve({ adminPrefix: "console", empreinte: EMPREINTE }),
  });
  return renderToStaticMarkup(el);
}

describe("fiche personne — le bloc « Échanges »", () => {
  it("lit le fil de toutes ses demandes ordinaires, envoyés et reçus dans l'ordre", async () => {
    d.submissionIds = ["s2", "s1"];
    const html = await rendre("admin");
    expect(d.appels).toEqual([{ ids: ["s2", "s1"], voitCorps: true }]);
    expect(html).toContain('id="echanges"');
    expect(html.indexOf("Objet a")).toBeGreaterThan(-1);
    expect(html.indexOf("Objet a")).toBeLessThan(html.indexOf("Objet b"));
    // Au-dessus des traces.
    expect(html.indexOf('id="echanges"')).toBeLessThan(html.indexOf("Ses traces"));
  });

  it("le texte n'est lu que pour un administrateur", async () => {
    d.submissionIds = ["s1"];
    const admin = await rendre("admin");
    expect(admin).toContain("TEXTE-RECU");
    for (const role of ["reader", "editor", "secretaire"]) {
      const html = await rendre(role);
      expect(html, role).not.toContain("TEXTE-RECU");
      expect(html, role).not.toContain("TEXTE-ENVOYE");
    }
    expect(d.appels.at(-1)?.voitCorps).toBe(false);
  });

  it("aucun bloc, aucune lecture, pour une personne sans demande ordinaire", async () => {
    const html = await rendre("admin");
    expect(html).not.toContain('id="echanges"');
    expect(html).not.toContain("Répondre");
    expect(html).not.toContain("Prospect");
    expect(d.appels).toEqual([]);
  });

  it("« Répondre » mène à la dernière demande, ancre #echanges ; le téléphone suit le rôle", async () => {
    d.submissionIds = ["dernier", "ancien"];
    d.telephone = "06 12 34 56 78";
    const admin = await rendre("admin");
    expect(admin).toContain('href="/fr/console/contacts/messages/dernier#echanges"');
    expect(admin).toContain("06 12 34 56 78");
    expect(admin).toContain("Prospect");
    const lecteur = await rendre("reader");
    expect(lecteur).not.toContain("06 12 34 56 78");
  });

  it("jamais de pastille sur une trace apporteur ou candidature", async () => {
    d.submissionIds = ["s1"];
    const html = await rendre("admin");
    const traces = html.slice(html.indexOf("Ses traces"));
    expect(traces).toContain("Candidature apporteur");
    expect(traces).not.toContain("Prospect");
    expect(traces).not.toContain("Client");
  });

  it("une panne du fil se dit, la fiche reste lisible", async () => {
    d.submissionIds = ["s1"];
    d.filPanne = true;
    const html = await rendre("admin");
    expect(html).toContain("Illisibles pour l");
    expect(html).toContain("Ses traces");
  });
});
