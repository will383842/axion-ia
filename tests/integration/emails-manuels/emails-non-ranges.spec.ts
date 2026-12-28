/**
 * E-mails reçus « non rangés » sur un VRAI Postgres (lot du 28/12/2026, PR 1) : contraintes de la table,
 * mise à l'écart sans suppression, aller-retour chiffré jusqu'à l'export, aucune autre table touchée.
 * `pnpm test:integration tests/integration/emails-manuels`. Données fictives ; aucun envoi, aucun réseau.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});

import { PrismaClient } from "../../../prisma/generated/client";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { exporterEmailsNonRanges } from "../../../src/lib/rgpd-echanges";
import {
  ecarterEmailsNonRangesPour,
  effacerCibleParAdresses,
  rejouerEffacements,
} from "../../../src/lib/rgpd-erase";
import { chiffrerTexteOuNull } from "../../../src/features/emails-non-ranges/chiffrer-texte";
import {
  CATEGORIES_NON_RANGES,
  DOSSIERS_NON_RANGES,
  SITUATIONS_NON_RANGES,
} from "../../../src/features/emails-non-ranges/valeurs";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";

const db = new PrismaClient();
const PREFIXE = `t-${randomUUID().slice(0, 8)}`;
const adresse = (qui: string): string => `${PREFIXE}-${qui}@exemple-fictif.fr`;
const hash = (a: string): string => hashEmailForLookup(a) as string;
let n = 0;
const donnees = (a: string, plus: Record<string, unknown> = {}) => ({
  zohoMessageId: `${PREFIXE}-${++n}`,
  dossier: "reception",
  recuLe: new Date("2026-12-20T10:00:00Z"),
  fromEmailHash: hash(a),
  adresseChiffree: encryptPii(a),
  objetChiffre: encryptPii("Objet fictif"),
  categorie: "autre",
  destinataire: "boite@exemple-fictif.fr",
  situation: "inconnu",
  ...plus,
});
const lignes = (a: string) =>
  db.emailNonRange.findMany({
    where: { fromEmailHash: hash(a) },
    orderBy: { zohoMessageId: "asc" },
  });

beforeAll(() => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
});
afterAll(async () => {
  await db.emailNonRange.deleteMany({ where: { zohoMessageId: { startsWith: PREFIXE } } });
  await db.empreinteInterdite.deleteMany({
    where: { cibleId: { in: [hash(adresse("alice")), hash(adresse("bruno"))] } },
  });
  await db.empreinteInterdite.deleteMany({ where: { cibleId: PREFIXE } });
  await db.emailOpposition.deleteMany({ where: { source: PREFIXE } });
  await db.$disconnect();
});

describe("table emails_non_ranges", () => {
  it("un même message Zoho n'entre pas deux fois (P2002)", async () => {
    const d = donnees(adresse("doublon"));
    await db.emailNonRange.create({ data: d });
    await expect(db.emailNonRange.create({ data: d })).rejects.toMatchObject({ code: "P2002" });
  });

  it.each(["adresseChiffree", "nomChiffre", "objetChiffre", "extraitChiffre"])(
    "la base refuse %s en clair",
    async (champ) => {
      const a = adresse("clair");
      await expect(
        db.emailNonRange.create({ data: donnees(a, { [champ]: "valeur en clair" }) }),
      ).rejects.toThrow(/emails_non_ranges_\w+_check/);
      expect(await lignes(a)).toHaveLength(0);
    },
  );

  it("la base refuse une adresse à la place de l'empreinte", async () => {
    const a = adresse("empreinte");
    await expect(
      db.emailNonRange.create({ data: donnees(a, { fromEmailHash: a }) }),
    ).rejects.toThrow(/emails_non_ranges_hash_check/);
  });
});

describe("valeurs permises", () => {
  it.each([
    ["dossier", DOSSIERS_NON_RANGES],
    ["categorie", CATEGORIES_NON_RANGES],
    ["situation", SITUATIONS_NON_RANGES],
  ] as const)(
    "%s : chaque valeur du fichier partagé entre, une autre est refusée",
    async (c, valeurs) => {
      const a = adresse(`valeurs-${c}`);
      for (const v of valeurs) {
        await db.emailNonRange.create({
          data: donnees(a, { objetChiffre: null, [c]: v }),
        });
      }
      await expect(
        db.emailNonRange.create({ data: donnees(a, { objetChiffre: null, [c]: "inconnue" }) }),
      ).rejects.toThrow(new RegExp(`emails_non_ranges_${c}_check`));
      expect(await lignes(a)).toHaveLength(valeurs.length);
    },
  );

  it.each(["objetChiffre", "extraitChiffre"])(
    "dpo-handicap : %s refusé, même chiffré ; à la création comme à la mise à jour",
    async (champ) => {
      const a = adresse(`sans-texte-${champ}`);
      const sansTexte = { categorie: "dpo-handicap", objetChiffre: null };
      const texte = { [champ]: encryptPii("Texte fictif") };
      await expect(
        db.emailNonRange.create({ data: donnees(a, { ...sansTexte, ...texte }) }),
      ).rejects.toThrow(/emails_non_ranges_sans_texte_check/);
      const l = await db.emailNonRange.create({ data: donnees(a, sansTexte) });
      await expect(db.emailNonRange.update({ where: { id: l.id }, data: texte })).rejects.toThrow(
        /emails_non_ranges_sans_texte_check/,
      );
    },
  );

  it("objet et nom vides : la fonction du relevé rend NULL, la ligne entre", async () => {
    const a = adresse("vide");
    await db.emailNonRange.create({
      data: donnees(a, {
        nomChiffre: chiffrerTexteOuNull(""),
        objetChiffre: chiffrerTexteOuNull("  "),
      }),
    });
    expect((await lignes(a))[0]).toMatchObject({ nomChiffre: null, objetChiffre: null });
  });
});

describe("rejeu après restauration, personnes sans fiche", () => {
  it("la marque et la trace d'une demande écartent ce qui les précède ; le reste, non", async () => {
    const quand = new Date("2026-12-25T00:00:00Z");
    const qui = ["marquee", "tracee", "opposee", "levee", "tierce", "candidate"].map(adresse);
    const [marquee, tracee, opposee, levee, tierce, candidate] = qui as [
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    await db.emailOpposition.createMany({
      data: [
        { emailHash: hash(marquee), source: PREFIXE, effacementDemandeLe: quand },
        { emailHash: hash(opposee), source: PREFIXE },
      ],
    });
    const trace = {
      nature: "effacement",
      origine: "cible_adresses",
      cibleId: PREFIXE,
      creeLe: quand,
    };
    await db.empreinteInterdite.createMany({
      data: [
        { ...trace, empreinte: hash(tracee) },
        { ...trace, empreinte: hash(levee), leveeLe: quand },
        { ...trace, empreinte: hash(candidate), origine: "candidature" },
      ],
    });
    // Autres fichiers de test : ce qu'ils ont laissé à rejouer ne doit pas fausser le compte.
    await rejouerEffacements({ appliquer: true });
    for (const a of qui) await db.emailNonRange.create({ data: donnees(a) });
    const recuLe = new Date("2026-12-26T00:00:00Z");
    const tardifs = [];
    for (const a of [marquee, tracee]) {
      tardifs.push(await db.emailNonRange.create({ data: donnees(a, { recuLe }) }));
    }
    const total = await db.emailNonRange.count();

    expect(await rejouerEffacements()).toMatchObject({
      reappliquees: 2,
      emailsNonRangesAEcarter: 2,
      emailsNonRangesAVerifier: 3,
    });
    await rejouerEffacements({ appliquer: true });
    const ecarte = async (a: string): Promise<boolean> => (await lignes(a))[0]!.ecarteLe !== null;
    expect([
      await ecarte(marquee),
      await ecarte(tracee),
      await ecarte(opposee),
      await ecarte(levee),
      await ecarte(tierce),
      await ecarte(candidate),
    ]).toEqual([true, true, false, false, false, false]);
    expect(
      await db.emailNonRange.count({
        where: { id: { in: tardifs.map((l) => l.id) }, ecarteLe: null },
      }),
    ).toBe(2);
    expect(await db.emailNonRange.count()).toBe(total);
    expect((await rejouerEffacements()).reappliquees).toBe(0);
  });
});

describe("effacement et export", () => {
  it("met à l'écart sans supprimer ni vider ; l'export rend encore les textes", async () => {
    const [alice, bruno] = [adresse("alice"), adresse("bruno")];
    for (const a of [alice, alice, bruno]) await db.emailNonRange.create({ data: donnees(a) });
    const total = await db.emailNonRange.count();
    const avant = await lignes(alice);

    const quand = new Date("2026-12-28T09:00:00Z");
    expect(await ecarterEmailsNonRangesPour(alice.toUpperCase(), quand)).toEqual({ ecartes: 2 });
    expect(await ecarterEmailsNonRangesPour(alice)).toEqual({ ecartes: 0 });
    // Le geste humain (aucune fiche pour cette adresse) passe par la même mise à l'écart, date gardée.
    await effacerCibleParAdresses([alice, bruno]);

    expect(await db.emailNonRange.count()).toBe(total);
    const apres = await lignes(alice);
    expect(apres.map((l) => l.ecarteLe)).toEqual([quand, quand]);
    expect(apres.map((l) => l.objetChiffre)).toEqual(avant.map((l) => l.objetChiffre));
    expect((await lignes(bruno))[0]!.ecarteLe).toBeInstanceOf(Date);
    expect(exporterEmailsNonRanges(apres).emails[0]).toMatchObject({
      adresse: alice,
      objet: "Objet fictif",
      misALEcartLe: quand,
    });
  });
});
