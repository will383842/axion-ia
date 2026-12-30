// @vitest-environment node

/**
 * ⛔ LES E-MAILS NON RANGÉS SUIVENT LA PERSONNE (lot « e-mails non rangés », PR 1).
 *
 *   1. EFFACEMENT : MISE À L'ÉCART (`ecarteLe`) par l'empreinte, jamais de suppression ; le contenu
 *      n'est pas touché ; la date du premier écart est gardée ; une autre personne est intacte ;
 *   2. table absente (app pas encore migrée) : rien à faire, sans lever, sans requête sur la table ;
 *   3. EXPORT : les textes sont déchiffrés ; un texte illisible est DIT, jamais rendu chiffré.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return d.client;
  },
}));

import { ADRESSE_EFFACEE } from "../../features/emails-non-ranges/valeurs";
import { decryptPii, encryptPii } from "../pii-crypto";
import { exporterEmailsNonRanges, type EmailNonRangeLu } from "../rgpd-echanges";
import { ecarterEmailsNonRangesParEmpreintes, ecarterEmailsNonRangesPour } from "../rgpd-erase";
import { hashEmailForLookup } from "../security/email-hash";

const ALICE = "alice.fictive@exemple-fictif.fr";
const ALICE_PERSO = "alice.perso@exemple-fictif.fr";
const BRUNO = "bruno.fictif@exemple-fictif.fr";
const h = (a: string): string => hashEmailForLookup(a) as string;
const PREMIER_ECART = new Date("2026-12-10T08:00:00Z");

interface Ligne {
  id: string;
  fromEmailHash: string;
  objetChiffre: string;
  ecarteLe: Date | null;
  categorie?: string;
  nomChiffre?: string | null;
  adresseChiffree?: string;
}
let lignes: Ligne[];
const interdit = vi.fn(() => {
  throw new Error("INTERDIT : on ne supprime jamais");
});
/** Ligne réservée OUVERTE (aucune ligne d'ici n'est traitée ni rangée). */
const reservee = (l: Ligne): boolean => l.categorie === "dpo-handicap";
const updateMany = vi.fn(
  async (a: {
    where: { fromEmailHash: { in: string[] }; ecarteLe: null; categorie?: string };
    data: Partial<Ligne>;
  }) => {
    const masquage = a.where.categorie !== undefined;
    const cibles = lignes.filter(
      (l) =>
        a.where.fromEmailHash.in.includes(l.fromEmailHash) &&
        l.ecarteLe === a.where.ecarteLe &&
        reservee(l) === masquage,
    );
    for (const l of cibles) Object.assign(l, a.data);
    return { count: cibles.length };
  },
);
const client = (tablePresente: boolean) => ({
  $queryRaw: async () => [{ ok: tablePresente }],
  emailNonRange: { updateMany, delete: interdit, deleteMany: interdit },
});

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "e".repeat(64);
  updateMany.mockClear();
  interdit.mockClear();
  lignes = [
    { id: "1", fromEmailHash: h(ALICE), objetChiffre: "enc:v1:a", ecarteLe: null },
    { id: "2", fromEmailHash: h(BRUNO), objetChiffre: "enc:v1:b", ecarteLe: null },
    { id: "3", fromEmailHash: h(ALICE), objetChiffre: "enc:v1:c", ecarteLe: PREMIER_ECART },
    { id: "4", fromEmailHash: h(ALICE_PERSO), objetChiffre: "enc:v1:d", ecarteLe: null },
  ];
  d.client = client(true);
});

describe("effacement : mise à l'écart, jamais de suppression", () => {
  it("pose `ecarteLe` sur les lignes de la personne ; nombre de lignes et contenu inchangés", async () => {
    const quand = new Date("2026-12-28T09:00:00Z");
    expect(await ecarterEmailsNonRangesPour(` ${ALICE.toUpperCase()} `, quand)).toEqual({
      ecartes: 1,
    });
    expect(lignes).toHaveLength(4);
    expect(lignes.map((l) => l.ecarteLe)).toEqual([quand, null, PREMIER_ECART, null]);
    expect(lignes.map((l) => l.objetChiffre)).toEqual([
      "enc:v1:a",
      "enc:v1:b",
      "enc:v1:c",
      "enc:v1:d",
    ]);
    // Premier appel : le masquage des réservées (aucune ici) ; second : l'écart, qui ne pose que la date.
    expect(Object.keys(updateMany.mock.calls[1]![0].data)).toEqual(["ecarteLe"]);
    expect(interdit).not.toHaveBeenCalled();
    // Rejouée : plus rien à écarter.
    expect(await ecarterEmailsNonRangesPour(ALICE)).toEqual({ ecartes: 0 });
  });

  it("par empreintes : toutes les adresses de la personne, sans toucher les autres", async () => {
    const r = await ecarterEmailsNonRangesParEmpreintes([h(ALICE), h(ALICE_PERSO), ""]);
    expect(r).toEqual({ ecartes: 2 });
    expect(lignes[1]!.ecarteLe).toBeNull();
  });

  it("ligne réservée ouverte : gardée visible, sans nom ni adresse, rien de supprimé", async () => {
    lignes[0]!.categorie = "dpo-handicap";
    lignes[0]!.nomChiffre = "enc:v1:nom";
    expect(await ecarterEmailsNonRangesPour(ALICE)).toEqual({ ecartes: 0 });
    expect(lignes[0]).toMatchObject({ ecarteLe: null, nomChiffre: null, objetChiffre: "enc:v1:a" });
    expect(decryptPii(lignes[0]!.adresseChiffree!)).toBe(ADRESSE_EFFACEE);
    expect(interdit).not.toHaveBeenCalled();
  });

  it("table absente, adresse vide ou liste vide : aucune écriture, sans lever", async () => {
    expect(await ecarterEmailsNonRangesPour("")).toEqual({ ecartes: 0 });
    expect(await ecarterEmailsNonRangesParEmpreintes([])).toEqual({ ecartes: 0 });
    d.client = client(false);
    expect(await ecarterEmailsNonRangesPour(ALICE)).toEqual({ ecartes: 0 });
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe("export art. 15", () => {
  const lue = (p: Partial<EmailNonRangeLu> = {}): EmailNonRangeLu => ({
    recuLe: new Date("2026-12-20T10:00:00Z"),
    dossier: "reception",
    adresseChiffree: encryptPii(ALICE),
    nomChiffre: encryptPii("Alice Fictive"),
    objetChiffre: encryptPii("Demande de devis"),
    extraitChiffre: encryptPii("Bonjour, je souhaite"),
    categorie: "client-prospect",
    destinataire: "boite@exemple-fictif.fr",
    aPieceJointe: true,
    traiteLe: null,
    ecarteLe: null,
    ...p,
  });

  it("rend les textes déchiffrés et les dates, sans avertissement", () => {
    expect(exporterEmailsNonRanges([lue({ ecarteLe: PREMIER_ECART })])).toEqual({
      emails: [
        {
          recuLe: new Date("2026-12-20T10:00:00Z"),
          dossier: "reception",
          adresse: ALICE,
          nom: "Alice Fictive",
          objet: "Demande de devis",
          extrait: "Bonjour, je souhaite",
          categorie: "client-prospect",
          destinataire: "boite@exemple-fictif.fr",
          pieceJointe: true,
          traiteLe: null,
          misALEcartLe: PREMIER_ECART,
        },
      ],
      avertissements: [],
    });
  });

  it("objet et extrait non gardés (dpo@, handicap@) : `null`, sans avertissement", () => {
    const r = exporterEmailsNonRanges([lue({ objetChiffre: null, extraitChiffre: null })]);
    expect(r.emails[0]).toMatchObject({ objet: null, extrait: null });
    expect(r.avertissements).toEqual([]);
  });

  it("texte illisible (abîmé, ou clé absente) : `null` et UN avertissement, jamais de chiffré", () => {
    const abime = exporterEmailsNonRanges([lue({ objetChiffre: "enc:v1:abime" }), lue()]);
    expect(abime.emails[0]!.objet).toBeNull();
    expect(abime.emails[1]!.objet).toBe("Demande de devis");
    expect(abime.avertissements).toHaveLength(1);
    // La vraie adresse de contact, jamais le nom technique d'un champ de l'export.
    expect(abime.avertissements[0]).toContain("contact@axion-ia.com");
    expect(abime.avertissements[0]).not.toMatch(/notice\.|contactDpo/);

    const lignesLues = [lue()];
    delete process.env["PII_ENCRYPTION_KEY"];
    const sansCle = exporterEmailsNonRanges(lignesLues);
    expect(sansCle.emails[0]).toMatchObject({ adresse: null, nom: null, objet: null });
    expect(sansCle.avertissements).toHaveLength(1);
    expect(JSON.stringify([abime, sansCle])).not.toMatch(/enc:v|key missing/);
  });
});
