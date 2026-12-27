/**
 * « Ma liste » (lot 10-D4) sur un vrai PostgreSQL : deux apporteurs isolés, retrait sans suppression,
 * export, effacement colonne par colonne des trois tables, contraintes CHECK et index unique partiel.
 * Ne tourne que sur une base jetable ; données inventées.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !/test|axion_ia_ci/i.test(u.pathname)
  )
    throw new Error("REFUS : ce test ne tourne que sur une base jetable.");
  process.env["PII_ENCRYPTION_KEY"] ||= "0123456789abcdef".repeat(4);
  process.env["EMAIL_HASH_SECRET"] ||= "secret-jetable-de-test-0123456789abcdef";
});
vi.mock("server-only", () => ({}));

import {
  ajouterALaListe,
  empreinteTelephone,
  lireMaListe,
  modifierNote,
  retirerDeLaListe,
} from "@/features/apporteurs-reseau/ma-liste";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { eraseReseauApporteurForEmail } from "@/lib/rgpd-erase";
import { exporterReseauApporteurPour } from "@/lib/rgpd-reseau-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const essai = randomUUID().slice(0, 8);
const mail = (n: string) => `ma-liste-${n}-${essai}@exemple.test`;
const mailPersonne = mail("personne");
let a: string;
let b: string;

async function apporteur(n: string): Promise<string> {
  const email = mail(n);
  const r = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(n)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: `essai/${essai}/${n}.pdf`,
    },
    select: { id: true },
  });
  return r.id;
}

/** Une fiche de carnet et une transmission, posées à la main : aucun écran ne les écrit encore. */
async function carnet(apporteurId: string, listeId: string, email: string) {
  const fiche = await prisma.apporteurListeInterlocuteur.create({
    data: {
      apporteurId,
      listeId,
      prenom: encryptPii("Prenom"),
      nom: encryptPii("Inventé"),
      fonction: encryptPii("Gérance"),
      emailChiffre: encryptPii(email),
      telephoneChiffre: encryptPii("06 00 00 00 00"),
      emailHash: hashEmailForLookup(email),
      phoneHash: empreinteTelephone("06 00 00 00 00"),
    },
  });
  const transmission = await prisma.apporteurTransmission.create({
    data: {
      apporteurId,
      listeId,
      interlocuteurId: fiche.id,
      chargeChiffree: encryptPii(`{"email":"${email}"}`)!,
      empreinte: "a".repeat(64),
      attesteInformationArt13: true,
      eventId: randomUUID(),
      dernierCode: "200",
    },
  });
  return { fiche: fiche.id, transmission: transmission.id };
}

beforeAll(async () => {
  a = await apporteur("a");
  b = await apporteur("b");
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("deux apporteurs", () => {
  it("chacun ne lit, ne note et ne retire que ses lignes", async () => {
    expect(
      await ajouterALaListe(a, { nom: "  Atelier   A ", ville: "Lyon", note: "note de A" }),
    ).toBe(true);
    expect(await ajouterALaListe(b, { nom: "Atelier B", ville: "", note: "" })).toBe(true);
    expect(await ajouterALaListe(a, { nom: "   ", ville: "x", note: "x" })).toBe(false);

    const deA = await lireMaListe(a);
    expect(deA).toEqual([
      { id: expect.any(String), denomination: "Atelier A", ville: "Lyon", note: "note de A" },
    ]);
    expect((await lireMaListe(b)).map((l) => l.denomination)).toEqual(["Atelier B"]);

    // La note est chiffrée en base.
    const brute = await prisma.apporteurListe.findUniqueOrThrow({ where: { id: deA[0]!.id } });
    expect(brute.note).not.toContain("note de A");

    expect(await modifierNote(b, deA[0]!.id, "volée")).toBe(false);
    expect(await retirerDeLaListe(b, deA[0]!.id)).toBe(false);
    expect(await modifierNote(a, "pas-un-identifiant", "x")).toBe(false);
    expect((await lireMaListe(a))[0]!.note).toBe("note de A");
  });

  it("retirer date la ligne et vide la note, sans la supprimer", async () => {
    await ajouterALaListe(a, { nom: "À retirer", ville: "Lyon", note: "secret" });
    const id = (await lireMaListe(a)).find((l) => l.denomination === "À retirer")!.id;
    expect(await retirerDeLaListe(a, id)).toBe(true);
    expect(await modifierNote(a, id, "retour")).toBe(false);
    const brute = await prisma.apporteurListe.findUniqueOrThrow({ where: { id } });
    expect(brute.note).toBeNull();
    expect(brute.retireeLe).toBeInstanceOf(Date);
    expect((await lireMaListe(a)).map((l) => l.id)).not.toContain(id);
  });
});

describe("contraintes de la base", () => {
  const ligne = (data: Record<string, unknown>) =>
    prisma.apporteurListe.create({
      data: { apporteurId: randomUUID(), denomination: "x", ...data },
    });

  it("index unique partiel : une entreprise une seule fois parmi les lignes actives", async () => {
    const apporteurId = randomUUID();
    const premiere = await ligne({ apporteurId, siren: "123456789" });
    await expect(ligne({ apporteurId, siren: "123456789" })).rejects.toThrow();
    await ligne({ siren: "123456789" }); // un autre apporteur
    await prisma.apporteurListe.update({
      where: { id: premiere.id },
      data: { retireeLe: new Date() },
    });
    await ligne({ apporteurId, siren: "123456789" }); // après retrait
  });

  it("CHECK : nom obligatoire, formats, note vidée au retrait, attestation", async () => {
    await expect(ligne({ denomination: null })).rejects.toThrow();
    await expect(ligne({ siren: "12" })).rejects.toThrow();
    await expect(ligne({ siret: "12" })).rejects.toThrow();
    await expect(ligne({ retireeLe: new Date(), note: "n" })).rejects.toThrow();
    await expect(
      prisma.apporteurListeInterlocuteur.create({
        data: { apporteurId: a, listeId: randomUUID(), nom: "x", effaceLe: new Date() },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.apporteurTransmission.create({
        data: {
          apporteurId: a,
          listeId: randomUUID(),
          chargeChiffree: "x",
          empreinte: "b".repeat(64),
          attesteInformationArt13: false,
          eventId: randomUUID(),
        },
      }),
    ).rejects.toThrow();
  });
});

describe("export et effacement", () => {
  const videFiche = {
    prenom: null,
    nom: null,
    fonction: null,
    emailChiffre: null,
    telephoneChiffre: null,
    emailHash: null,
    phoneHash: null,
  };
  const videTransmission = {
    chargeChiffree: "[effacé]",
    empreinte: "0".repeat(64),
    dernierCode: null,
    etat: "retiree",
  };

  it("la personne notée : export avec la source, puis effacement de SES fiches seulement", async () => {
    const liste = (await lireMaListe(a))[0]!;
    const sienne = await carnet(a, liste.id, mailPersonne);
    const autre = await carnet(a, liste.id, mail("autre-tiers"));

    const export1 = await exporterReseauApporteurPour(mailPersonne);
    expect(export1.fichesCarnet).toEqual([
      expect.objectContaining({
        saisiePar: "Test a",
        entreprise: "Atelier A",
        nom: "Inventé",
        email: mailPersonne,
        transmissions: [
          expect.objectContaining({ contenu: expect.stringContaining(mailPersonne) }),
        ],
      }),
    ]);

    await eraseReseauApporteurForEmail(mailPersonne);
    const lire = (id: string) =>
      prisma.apporteurListeInterlocuteur.findUniqueOrThrow({ where: { id } });
    const envoi = (id: string) => prisma.apporteurTransmission.findUniqueOrThrow({ where: { id } });
    expect(await lire(sienne.fiche)).toMatchObject({ ...videFiche, effaceLe: expect.any(Date) });
    expect(await envoi(sienne.transmission)).toMatchObject({
      ...videTransmission,
      effaceLe: expect.any(Date),
    });
    expect((await lire(autre.fiche)).nom).not.toBeNull();
    expect((await envoi(autre.transmission)).etat).toBe("a_envoyer");
    // La liste de l'apporteur n'est pas touchée par la demande d'un tiers.
    expect((await lireMaListe(a))[0]!.note).toBe("note de A");
  });

  it("l'apporteur : export de sa liste, puis chaque colonne vidée, aucune ligne supprimée", async () => {
    const export1 = await exporterReseauApporteurPour(mail("a"));
    expect(export1.apporteur?.maListe?.map((l) => l.entreprise).sort()).toEqual([
      "Atelier A",
      "À retirer",
    ]);
    expect(export1.apporteur?.maListe?.find((l) => l.entreprise === "Atelier A")?.note).toBe(
      "note de A",
    );
    expect(export1.apporteur?.carnet).toEqual([
      { entreprise: "Atelier A", saisiLe: expect.any(Date), transmisLe: [expect.any(Date)] },
    ]);
    expect(JSON.stringify(export1.apporteur?.carnet)).not.toContain("Inventé");

    // Toutes les colonnes remplies, pour prouver qu'aucune n'est oubliée.
    await prisma.apporteurListe.updateMany({
      where: { apporteurId: a, retireeLe: null },
      data: {
        siren: "987654321",
        siret: "98765432100011",
        codePostal: "69000",
        siteWeb: "https://exemple.test",
        estMedia: true,
      },
    });
    const compte = () =>
      Promise.all([
        prisma.apporteurListe.count({ where: { apporteurId: a } }),
        prisma.apporteurListeInterlocuteur.count({ where: { apporteurId: a } }),
        prisma.apporteurTransmission.count({ where: { apporteurId: a } }),
      ]);
    const avant = await compte();
    // La date d'un premier effacement (celui de la personne notée) est une preuve : jamais réécrite.
    const dejaEffacees = () =>
      prisma.apporteurListeInterlocuteur.findMany({
        where: { apporteurId: a, effaceLe: { not: null } },
        select: { id: true, effaceLe: true },
        orderBy: { id: "asc" },
      });
    const dates = await dejaEffacees();
    expect(dates).toHaveLength(1);
    await eraseReseauApporteurForEmail(mail("a"));
    expect(await compte()).toEqual(avant);
    expect(await dejaEffacees()).toEqual(expect.arrayContaining(dates));

    for (const l of await prisma.apporteurListe.findMany({ where: { apporteurId: a } })) {
      expect(l).toMatchObject({
        denomination: null,
        siren: null,
        siret: null,
        codePostal: null,
        ville: null,
        siteWeb: null,
        estMedia: false,
        note: null,
        effaceLe: expect.any(Date),
      });
    }
    for (const f of await prisma.apporteurListeInterlocuteur.findMany({
      where: { apporteurId: a },
    }))
      expect(f).toMatchObject({ ...videFiche, effaceLe: expect.any(Date) });
    for (const t of await prisma.apporteurTransmission.findMany({ where: { apporteurId: a } }))
      expect(t).toMatchObject({ ...videTransmission, effaceLe: expect.any(Date) });
    expect(await lireMaListe(a)).toEqual([]);
    // L'autre apporteur garde sa liste.
    expect((await lireMaListe(b)).map((l) => l.denomination)).toEqual(["Atelier B"]);
  });
});

describe("empreinte de téléphone", () => {
  it("la même pour les écritures d'un même numéro", () => {
    const ref = empreinteTelephone("+33600000000");
    expect(ref).toMatch(/^[0-9a-f]{64}$/);
    for (const v of [
      "06 00 00 00 00",
      "06.00.00.00.00",
      "0033 6 00 00 00 00",
      "+33 (0)6 00 00 00 00",
      "+33 06 00 00 00 00",
    ])
      expect(empreinteTelephone(v)).toBe(ref);
    expect(empreinteTelephone("07 00 00 00 00")).not.toBe(ref);
    expect(empreinteTelephone("pas un numéro")).toBeNull();
  });
});
