// @vitest-environment node

/**
 * Parcours E1 — un e-mail écrit à la main LIÉ À UN PROJET (`projet_id`) reste effacé comme les
 * autres. L'effacement passe par l'empreinte du destinataire, jamais par le projet : rattacher un
 * e-mail à un projet ne le met pas à l'abri d'une demande d'effacement. Rien n'est supprimé : la
 * ligne et son lien au projet sont gardés, le contenu et l'adresse sont neutralisés.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ client: null as unknown, supprimerR2: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return d.client;
  },
}));
vi.mock("@/lib/r2-storage", () => ({ deleteFromR2: d.supprimerR2 }));

import {
  dossierEnMemoire,
  fiche,
  id,
} from "../../features/dossier-client/__tests__/_dossier-en-memoire";
import { decryptPii, encryptPii } from "../pii-crypto";
import { neutraliserEmailsManuelsPour, OBJET_EMAIL_MANUEL_EFFACE } from "../rgpd-erase";
import { hashEmailForLookup } from "../security/email-hash";

const ALICE = "alice.fictive@exemple-fictif.fr";
const CLIENT = "00000000-0000-4000-8000-0000000000c1";
const CONTACT = "00000000-0000-4000-8000-0000000000a1";
const PROJET = "00000000-0000-4000-8000-0000000000d1";
let h = "";

let base: ReturnType<typeof dossierEnMemoire>;

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "e".repeat(64);
  d.supprimerR2.mockReset();
  h = hashEmailForLookup(ALICE) as string;
  base = dossierEnMemoire({
    client: [fiche({ id: CLIENT, raisonSociale: "Entreprise Fictive" })],
    clientContact: [{ id: CONTACT, clientId: CLIENT, nom: "Alice Fictive", statut: "actif" }],
    clientContactAdresse: [{ contactId: CONTACT, email: ALICE, nature: "pro", emailHash: h }],
    emailZohoEnvoye: [],
    emailManuelPieceJointe: [],
    emailManuel: [
      {
        id: id(9),
        cleIdempotence: "cle-projet-0123456789",
        entiteType: "Client",
        entiteId: CLIENT,
        clientId: CLIENT,
        projetId: PROJET,
        contactId: CONTACT,
        destinataireChiffre: encryptPii(ALICE),
        destinataireHash: h,
        destinataireNom: "Alice Fictive",
        expediteurNom: "Axion-IA",
        objet: "Votre projet",
        corpsSource: "Bonjour Alice, voici le texte source.",
        corpsHtml: "<p>Bonjour Alice</p>",
        corpsTexte: "Bonjour Alice",
        statut: "envoye",
        creeLe: new Date("2026-12-01T10:00:00Z"),
        envoyeLe: new Date("2026-12-01T10:05:00Z"),
      },
    ],
  });
  d.client = base.client;
});

describe("e-mail lié à un projet", () => {
  it("est neutralisé comme les autres : adresse pseudonymisée, contenu vidé, ligne et projet gardés", async () => {
    const lignes = (): Array<Record<string, unknown>> => base.tables["emailManuel"] ?? [];
    const r = await neutraliserEmailsManuelsPour(ALICE);
    expect(r.emailsNeutralises).toBe(1);
    expect(lignes()).toHaveLength(1);
    const l = lignes()[0] as Record<string, unknown>;
    expect(l["projetId"]).toBe(PROJET);
    expect(decryptPii(l["destinataireChiffre"] as string)).toBe(`erased:${h}@erased.local`);
    expect(l).toMatchObject({
      objet: OBJET_EMAIL_MANUEL_EFFACE,
      corpsSource: "",
      destinataireNom: null,
    });
    expect(JSON.stringify(l)).not.toContain("Bonjour Alice, voici");
    expect(d.supprimerR2).not.toHaveBeenCalled();
  });
});
