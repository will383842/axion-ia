/**
 * Le bloc « E-mails envoyés » de la fiche personne.
 *
 * ── Ce que ce test tient, et pourquoi ce n'est pas cosmétique ──────────────
 *
 * 🔑 La lecture se fait par ADRESSE, jamais par entité. Le journal rattache
 * chaque ligne à une entité (`Submission`, `ApporteurReseau`, …), et la même
 * personne en change selon le formulaire par lequel elle est passée : lire par
 * entité afficherait « 0 » alors que le courrier est parti, sans la moindre
 * erreur. On vérifie donc que la page transmet bien les adresses DÉCHIFFRÉES de
 * la fiche — et jamais l'empreinte, qui n'est pas une adresse.
 *
 * 🔴 Le bloc est réservé aux administrateurs : les objets citent des montants et
 * des noms de tiers. Un compte de consultation ne doit ni le voir, ni même
 * déclencher la requête.
 *
 * 🔴 Une panne de lecture du journal se DIT. Une fiche qui tombe, ou qui affiche
 * « aucun e-mail » sur une base injoignable, est un mensonge par omission.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EmailDeLaFiche } from "@/features/admin-emails/emails-de-la-personne";

const EMPREINTE = "a".repeat(64);

const d = vi.hoisted(() => ({
  session: null as unknown,
  /** Les adresses que la fiche a déchiffrées. */
  adresses: [] as string[],
  emails: [] as EmailDeLaFiche[],
  tronque: false,
  /** Le journal est injoignable. */
  panne: false,
  /** Ce que la page a demandé au lecteur du journal — un appel par rendu. */
  appels: [] as (readonly string[])[],
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
// Le lecteur du journal est le seul à ouvrir la base : on le double, sans jamais
// charger de client Prisma dans ce fichier.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/personne/fiche-personne", () => ({
  lireFichePersonne: async (empreinte: string) => ({
    empreinte,
    nom: "Camille Durand",
    traces: [
      {
        id: "sub-1",
        monde: "apporteur",
        intitule: "Premier contact apporteur",
        detail: null,
        quand: new Date("2026-06-01T10:00:00Z"),
        chemin: "contacts/commercial/sub-1",
      },
    ],
    compte: { apporteur: 1, emploi: 0, autre: 0 },
    desDeuxCotes: false,
    adresses: d.adresses,
    submissionIds: [],
    telephone: null,
    ficheClientId: null,
    adresseDemande: null,
  }),
}));
// Seule la LECTURE est doublée : `peutVoirEmailsDesFiches` reste le vrai
// prédicat partagé — c'est lui qui décide qui voit le bloc, et le remplacer par
// une liste de rôles recopiée ici ne prouverait rien de ce qui est en production.
vi.mock("@/features/admin-emails/emails-de-la-personne", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/admin-emails/emails-de-la-personne")>()),
  lireEmailsAdressesA: async (adresses: readonly string[]) => {
    d.appels.push(adresses);
    if (d.panne) throw new Error("journal injoignable");
    return { emails: d.emails, tronque: d.tronque };
  },
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/contacts/personne/[empreinte]/page";

const ligne = (extra: Partial<EmailDeLaFiche> = {}): EmailDeLaFiche => ({
  id: "eeeeeeee-1111-4222-8333-444455556666",
  template: "apporteur-lien-espace",
  objet: "Votre espace apporteur",
  destinataire: "camille@exemple.test",
  piecesJointes: [],
  status: "sent",
  bounceType: null,
  date: new Date("2026-10-02T09:30:00Z"),
  dueAt: null,
  error: null,
  entityType: null,
  entityId: null,
  ...extra,
});

beforeEach(() => {
  d.session = null;
  d.adresses = [];
  d.emails = [];
  d.tronque = false;
  d.panne = false;
  d.appels = [];
});

async function rendre(role: string): Promise<string> {
  d.session = { user: { id: "u1", role } };
  const element = await Page({
    params: Promise.resolve({ adminPrefix: "console", empreinte: EMPREINTE }),
  });
  return renderToStaticMarkup(element);
}

describe("fiche personne — le bloc « E-mails envoyés »", () => {
  it("un administrateur lit les e-mails envoyés et les adresses qui les ont reçus", async () => {
    d.adresses = ["camille@exemple.test", "camille.pro@exemple.test"];
    d.emails = [ligne()];

    const html = await rendre("admin");

    expect(html).toContain("E-mails envoyés (1)");
    expect(html).toContain("Votre espace apporteur");
    expect(html).toContain("E-mails adressés à : camille@exemple.test, camille.pro@exemple.test");
    expect(html).toContain("/fr/console/emails-envoyes/eeeeeeee-1111-4222-8333-444455556666");
  });

  it("🔑 interroge le journal par les adresses DÉCHIFFRÉES de la fiche, jamais par l'empreinte", async () => {
    d.adresses = ["camille@exemple.test", "ancienne@exemple.test"];

    await rendre("super_admin");

    expect(d.appels).toEqual([["camille@exemple.test", "ancienne@exemple.test"]]);
    // L'empreinte est un HMAC, pas une adresse : dans un `recipient IN (…)` elle
    // ne rendrait jamais rien, et la fiche paraîtrait simplement muette.
    expect(JSON.stringify(d.appels)).not.toContain(EMPREINTE);
  });

  it("dit quand la liste est tronquée, et renvoie au journal filtré sur chaque adresse", async () => {
    d.adresses = ["camille@exemple.test"];
    d.emails = [ligne()];
    d.tronque = true;

    const html = await rendre("admin");

    expect(html).toContain("E-mails envoyés (1+)");
    expect(html).toContain("destinataire=camille%40exemple.test");
  });

  it("🔴 un compte non administrateur ne voit ni le bloc, ni une requête au journal", async () => {
    d.adresses = ["camille@exemple.test"];
    d.emails = [ligne()];

    for (const role of ["reader", "editor", "secretaire", "responsable_qualite"]) {
      d.appels.length = 0;
      const html = await rendre(role);
      expect(html, `${role} ne doit pas voir le bloc`).not.toContain("E-mails envoyés");
      expect(html, `${role} ne doit lire aucune adresse`).not.toContain("camille@exemple.test");
      expect(d.appels, `${role} ne doit pas interroger le journal`).toEqual([]);
    }
  });

  it("🔴 journal illisible : la fiche reste entière, et le DIT", async () => {
    d.adresses = ["camille@exemple.test"];
    d.panne = true;

    const html = await rendre("admin");

    expect(html).toContain("Le journal des e-mails est illisible");
    // Une base injoignable n'est PAS une boîte vide : on ne dit jamais « aucun ».
    expect(html).not.toContain("Aucun e-mail envoyé");
    // La panne du journal n'emporte pas le reste de la fiche.
    expect(html).toContain("Premier contact apporteur");
  });

  it("sans adresse relisible : la liste vide part telle quelle (jamais le journal entier)", async () => {
    d.adresses = [];

    const html = await rendre("admin");

    expect(d.appels).toEqual([[]]);
    expect(html).toContain("E-mails envoyés (0)");
    // Sans adresse, la phrase qui les nomme n'a rien à dire : elle disparaît.
    expect(html).not.toContain("E-mails adressés à");
  });
});
