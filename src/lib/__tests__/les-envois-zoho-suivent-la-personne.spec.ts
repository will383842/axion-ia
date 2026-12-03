// @vitest-environment node

/**
 * ⛔ LES E-MAILS ÉCRITS À LA MAIN DANS ZOHO SUIVENT LA PERSONNE (2026-12).
 *
 *   1. EXPORT art. 15 : les lignes de `emails_zoho_envoyes` sont retrouvées par l'EMPREINTE de
 *      l'adresse ; l'extrait est déchiffré ; jamais l'adresse du destinataire ; une autre personne
 *      est absente ;
 *   2. EFFACEMENT art. 17 : NEUTRALISATION (règle S8), jamais suppression — objet et extrait vidés,
 *      ligne et clé unique gardées, `deleteMany` jamais appelé ; une autre personne intacte.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  client: null as unknown,
  lignes: [] as Array<Record<string, unknown>>,
}));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return d.client;
  },
}));

import {
  dossierEnMemoire,
  fiche,
} from "../../features/dossier-client/__tests__/_dossier-en-memoire";
import { decryptPii, encryptPii } from "../pii-crypto";
import { exporterDossierClientPour } from "../rgpd-dossier-client";
import { neutraliserEnvoisZohoParEmpreintes, neutraliserEnvoisZohoPour } from "../rgpd-erase";
import { hashEmailForLookup } from "../security/email-hash";

const ALICE = "alice.fictive@exemple-fictif.fr";
const BRUNO = "bruno.fictif@exemple-fictif.fr";
const h = (a: string): string => hashEmailForLookup(a) as string;
const CLIENT = "00000000-0000-4000-8000-0000000000c1";
const CONTACT = "00000000-0000-4000-8000-0000000000a1";

/** `SELECT to_regclass(...)` : la table existe. */
const TABLE_PRESENTE = { $queryRaw: async () => [{ ok: true }] };
const TABLE_ABSENTE = { $queryRaw: async () => [{ ok: false }] };

function ligne(p: Record<string, unknown>): Record<string, unknown> {
  return {
    id: `id-${String(p["zohoMessageId"])}`,
    destinataireHash: h(ALICE),
    expediteur: "contact@axion-ia.com",
    envoyeLe: new Date("2026-12-03T10:00:00Z"),
    objet: "Suite à notre échange",
    extraitChiffre: encryptPii("Bonjour Alice, voici le point."),
    internetMessageId: "<x@zoho>",
    effaceLe: null,
    ...p,
  };
}

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "e".repeat(64);
  d.lignes = [
    ligne({ zohoMessageId: "1" }),
    ligne({ zohoMessageId: "2", destinataireHash: h(BRUNO), objet: "Pour Bruno" }),
  ];
});

function baseExport(): unknown {
  const base = dossierEnMemoire({
    client: [fiche({ id: CLIENT, raisonSociale: "Entreprise Fictive" })],
    clientContact: [{ id: CONTACT, clientId: CLIENT, nom: "Alice Fictive", statut: "actif" }],
    clientContactAdresse: [
      { contactId: CONTACT, email: ALICE, nature: "pro", emailHash: h(ALICE) },
    ],
    emailManuel: [],
    emailZohoEnvoye: [],
  });
  const tables = base.tables as Record<string, Array<Record<string, unknown>>>;
  return new Proxy(base.client as Record<string, unknown>, {
    get(cible, nom: string) {
      if (nom === "emailZohoEnvoye") {
        return {
          findMany: async (a: { where: { destinataireHash: { in: string[] } } }) =>
            d.lignes.filter((l) =>
              a.where.destinataireHash.in.includes(l["destinataireHash"] as string),
            ),
        };
      }
      if (nom !== "clientContact") return cible[nom];
      return {
        ...(cible[nom] as object),
        findMany: async () =>
          (tables["clientContact"] ?? []).map((c) => ({
            ...c,
            fonction: null,
            telephone: null,
            partiLe: null,
            oppositionIaLe: null,
            client: { raisonSociale: "Entreprise Fictive" },
            adresses: tables["clientContactAdresse"] ?? [],
          })),
      };
    },
  });
}

describe("export art. 15", () => {
  it("rend les lignes de la personne (extrait déchiffré), jamais son adresse, rien d'une autre personne", async () => {
    d.client = baseExport();
    const r = await exporterDossierClientPour(ALICE);
    expect(r.emailsZohoEcritsALaMain).toEqual([
      {
        envoyeLe: new Date("2026-12-03T10:00:00Z"),
        expediteur: "contact@axion-ia.com",
        objet: "Suite à notre échange",
        extrait: "Bonjour Alice, voici le point.",
      },
    ]);
    const texte = JSON.stringify(r.emailsZohoEcritsALaMain);
    expect(texte).not.toContain(ALICE);
    expect(texte).not.toContain("Pour Bruno");
    expect(texte).not.toContain("enc:v");
  });

  it("une ligne effacée rend objet et extrait `null`", async () => {
    d.lignes = [
      ligne({ zohoMessageId: "1", objet: "", extraitChiffre: null, effaceLe: new Date() }),
    ];
    d.client = baseExport();
    const r = await exporterDossierClientPour(ALICE);
    expect(r.emailsZohoEcritsALaMain[0]).toMatchObject({ objet: null, extrait: null });
  });
});

describe("effacement art. 17", () => {
  it("NEUTRALISE par l'empreinte (update, jamais delete), une autre personne n'est pas touchée", async () => {
    const updateMany = vi.fn(
      async (a: {
        where: { destinataireHash: { in: string[] } };
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const l of d.lignes) {
          if (a.where.destinataireHash.in.includes(l["destinataireHash"] as string)) {
            Object.assign(l, a.data);
            count += 1;
          }
        }
        return { count };
      },
    );
    const deleteMany = vi.fn(() => {
      throw new Error("INTERDIT : on ne supprime jamais (règle S8)");
    });
    d.client = {
      ...TABLE_PRESENTE,
      emailZohoEnvoye: { updateMany, deleteMany, delete: deleteMany },
    };

    expect(await neutraliserEnvoisZohoPour(ALICE.toUpperCase())).toEqual({ neutralises: 1 });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(d.lignes).toHaveLength(2); // la ligne et sa clé unique restent
    expect(d.lignes[0]).toMatchObject({ objet: "", extraitChiffre: null, internetMessageId: null });
    expect(d.lignes[0]!["effaceLe"]).toBeInstanceOf(Date);
    expect(d.lignes[1]).toMatchObject({ objet: "Pour Bruno", effaceLe: null });
    expect(decryptPii(d.lignes[1]!["extraitChiffre"] as string)).toContain("Alice");

    // Idempotente.
    expect(await neutraliserEnvoisZohoPour(ALICE)).toEqual({ neutralises: 1 });
  });

  it("table absente (P2021) : rien à faire, sans lever", async () => {
    const updateMany = vi.fn();
    d.client = { ...TABLE_ABSENTE, emailZohoEnvoye: { updateMany } };
    expect(await neutraliserEnvoisZohoPour(ALICE)).toEqual({ neutralises: 0 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("adresse vide : aucune requête", async () => {
    d.client = {};
    expect(await neutraliserEnvoisZohoPour("")).toEqual({ neutralises: 0 });
  });
});

describe("effacement par empreintes (toutes les adresses d'une personne)", () => {
  it("deux adresses d'un même contact : les deux sont neutralisées, jamais de delete", async () => {
    const ALICE_PERSO = "alice.perso@exemple-fictif.fr";
    d.lignes.push(
      ligne({ zohoMessageId: "3", destinataireHash: h(ALICE_PERSO), objet: "Sur l'adresse perso" }),
    );
    const updateMany = vi.fn(
      async (a: {
        where: { destinataireHash: { in: string[] } };
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const l of d.lignes) {
          if (a.where.destinataireHash.in.includes(l["destinataireHash"] as string)) {
            Object.assign(l, a.data);
            count += 1;
          }
        }
        return { count };
      },
    );
    const deleteMany = vi.fn(() => {
      throw new Error("INTERDIT : on ne supprime jamais (règle S8)");
    });
    d.client = {
      ...TABLE_PRESENTE,
      emailZohoEnvoye: { updateMany, deleteMany, delete: deleteMany },
    };

    expect(await neutraliserEnvoisZohoParEmpreintes([h(ALICE), h(ALICE_PERSO)])).toEqual({
      neutralises: 2,
    });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(d.lignes).toHaveLength(3);
    for (const i of [0, 2]) {
      expect(d.lignes[i]).toMatchObject({
        objet: "",
        extraitChiffre: null,
        internetMessageId: null,
      });
      expect(d.lignes[i]!["effaceLe"]).toBeInstanceOf(Date);
    }
    expect(d.lignes[1]).toMatchObject({ objet: "Pour Bruno", effaceLe: null });
  });

  it("liste vide : aucune requête ; table absente : sans lever", async () => {
    d.client = {};
    expect(await neutraliserEnvoisZohoParEmpreintes([])).toEqual({ neutralises: 0 });
    const updateMany = vi.fn();
    // 🔴 La table est vérifiée AVANT (`to_regclass`) : un P2021 levé dans une transaction la ferait
    // passer en 25P02 et bloquerait la suite — il ne peut pas être rattrapé après coup.
    d.client = { ...TABLE_ABSENTE, emailZohoEnvoye: { updateMany } };
    expect(await neutraliserEnvoisZohoParEmpreintes([h(ALICE)])).toEqual({ neutralises: 0 });
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe("🔴 la date du premier effacement est gardée", () => {
  it("les deux neutralisations ne touchent que les lignes `effaceLe: null`", async () => {
    const updateMany = vi.fn(async () => ({ count: 0 }));
    d.client = { ...TABLE_PRESENTE, emailZohoEnvoye: { updateMany } };
    await neutraliserEnvoisZohoPour(ALICE);
    await neutraliserEnvoisZohoParEmpreintes([h(ALICE)]);
    expect(updateMany).toHaveBeenCalledTimes(2);
    for (const appel of updateMany.mock.calls as unknown as Array<[{ where: object }]>) {
      expect(appel[0].where).toMatchObject({ effaceLe: null });
    }
  });
});
