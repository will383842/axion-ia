/**
 * Carnet de l'apporteur (lot 10-D2) sur un vrai PostgreSQL : deux apporteurs isolés, champs en liste
 * fermée, chiffrement, export, effacement colonne par colonne sans aucune suppression, interrupteur.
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

import { construireCsvCarnet } from "@/features/apporteurs-reseau/carnet/export-csv";
import {
  ajouterEntreprise,
  ajouterPersonne,
  effacerCarnet,
  effacerPersonne,
  lireCarnet,
  modifierEntreprise,
  modifierPersonne,
  retirerEntreprise,
  type EcritureCarnet,
} from "@/features/apporteurs-reseau/carnet/service";
import {
  ajouterALaListe,
  empreinteTelephone,
  lireMaListe,
  modifierNote,
} from "@/features/apporteurs-reseau/ma-liste";
import { prisma } from "@/lib/prisma";
import { viderListeEtCarnet } from "@/lib/rgpd-erase";

const SIREN = "732829320";
const SIRET = "73282932000074";
let a: string;
let b: string;

const cree = (r: EcritureCarnet): string => {
  if (!r.ok) throw new Error(`refus inattendu : ${r.refus}`);
  return r.id;
};
const refuse = (r: string) => ({ ok: false, refus: r });

/** Une copie à transmettre, posée à la main : aucun code ne les écrit encore (lot 10-E). */
const transmission = (apporteurId: string, listeId: string, interlocuteurId: string) =>
  prisma.apporteurTransmission.create({
    data: {
      apporteurId,
      listeId,
      interlocuteurId,
      chargeChiffree: "copie",
      empreinte: "a".repeat(64),
      attesteInformationArt13: true,
      eventId: randomUUID(),
    },
    select: { id: true },
  });

const compte = (apporteurId: string) =>
  Promise.all([
    prisma.apporteurListe.count({ where: { apporteurId } }),
    prisma.apporteurListeInterlocuteur.count({ where: { apporteurId } }),
    prisma.apporteurTransmission.count({ where: { apporteurId } }),
  ]);

const FICHE_VIDE = {
  prenom: null,
  nom: null,
  fonction: null,
  emailChiffre: null,
  telephoneChiffre: null,
  emailHash: null,
  phoneHash: null,
};

beforeAll(() => {
  process.env["APPORTEUR_CARNET_ENABLED"] = "true";
  a = randomUUID();
  b = randomUUID();
});
afterAll(async () => {
  delete process.env["APPORTEUR_CARNET_ENABLED"];
  await prisma.$disconnect();
});

describe("saisie", () => {
  it("liste fermée, nom obligatoire, formats", async () => {
    const x = randomUUID();
    const liste = cree(await ajouterEntreprise(x, { entreprise: "  Atelier  X ", numero: SIRET }));
    expect((await lireCarnet(x))[0]).toMatchObject({
      entreprise: "Atelier X",
      siren: SIREN,
      siret: SIRET,
    });
    expect(await ajouterEntreprise(x, { entreprise: "Doublon", numero: SIREN })).toEqual(
      refuse("deja"),
    );
    expect(await ajouterEntreprise(x, { entreprise: " " })).toEqual(refuse("nom"));
    expect(await ajouterEntreprise(x, { entreprise: "Y", numero: "123" })).toEqual(
      refuse("numero"),
    );
    const enTrop = { entreprise: "Y", note: "texte libre" };
    expect(await ajouterEntreprise(x, enTrop)).toEqual(refuse("champ"));
    const personne = { nom: "Inventé", remarque: "texte libre" };
    expect(await ajouterPersonne(x, liste, personne)).toEqual(refuse("champ"));
    expect(await ajouterPersonne(x, liste, { nom: "" })).toEqual(refuse("nom"));
    expect(await ajouterPersonne(x, liste, { nom: "N", email: "faux" })).toEqual(refuse("email"));
    expect(await ajouterPersonne(x, liste, { nom: "N", telephone: "abc" })).toEqual(
      refuse("telephone"),
    );
    // Seul le nom est obligatoire.
    cree(await ajouterPersonne(x, liste, { nom: "Seul" }));
  });
});

describe("deux apporteurs, chiffrement, export", () => {
  it("aucun ne lit, ne modifie ni n'efface le carnet de l'autre", async () => {
    const liste = cree(await ajouterEntreprise(a, { entreprise: "Atelier A", ville: "Lyon" }));
    const listeB = cree(await ajouterEntreprise(b, { entreprise: "Atelier B" }));
    const fiche = cree(
      await ajouterPersonne(a, liste, {
        prenom: "Prénom",
        nom: "Inventé",
        fonction: "Gérance",
        email: "Contact@Exemple.test",
        telephone: "06 00 00 00 00",
      }),
    );

    expect((await lireCarnet(b)).map((e) => e.entreprise)).toEqual(["Atelier B"]);
    expect(await ajouterPersonne(b, liste, { nom: "Intrus" })).toEqual(refuse("indisponible"));
    expect(await modifierEntreprise(b, liste, { entreprise: "Volée" })).toEqual(
      refuse("indisponible"),
    );
    expect(await modifierPersonne(b, fiche, { nom: "Volé" })).toEqual(refuse("indisponible"));
    expect(await effacerPersonne(b, fiche)).toBe(false);
    expect(await retirerEntreprise(b, liste)).toBe(false);
    expect(await modifierPersonne(a, "pas-un-identifiant", { nom: "x" })).toEqual(
      refuse("indisponible"),
    );
    expect(listeB).not.toBe(liste);

    const brute = await prisma.apporteurListeInterlocuteur.findUniqueOrThrow({
      where: { id: fiche },
    });
    for (const clair of ["Prénom", "Inventé", "Gérance", "contact@exemple.test", "06 00"])
      expect(JSON.stringify(brute)).not.toContain(clair);
    expect(brute.emailHash).toMatch(/^[0-9a-f]{64}$/);
    expect(brute.phoneHash).toMatch(/^[0-9a-f]{64}$/);

    expect(construireCsvCarnet(await lireCarnet(a)).split("\r\n")[1]).toBe(
      "Atelier A;Lyon;;;Prénom;Inventé;Gérance;contact@exemple.test;06 00 00 00 00",
    );
  });
});

describe("effacements de l'apporteur", () => {
  it("une personne, puis une entreprise, puis tout : champs vidés, aucune ligne supprimée", async () => {
    const x = randomUUID();
    const l1 = cree(await ajouterEntreprise(x, { entreprise: "Une", ville: "Lyon" }));
    const l2 = cree(await ajouterEntreprise(x, { entreprise: "Deux" }));
    const complet = { nom: "Inventé", email: "p@exemple.test", telephone: "06 00 00 00 00" };
    const p1 = cree(await ajouterPersonne(x, l1, complet));
    const p2 = cree(await ajouterPersonne(x, l1, { ...complet, prenom: "Autre" }));
    const p3 = cree(await ajouterPersonne(x, l2, complet));
    const t1 = (await transmission(x, l1, p1)).id;
    const t2 = (await transmission(x, l1, p2)).id;
    const t3 = (await transmission(x, l2, p3)).id;
    const avant = await compte(x);
    const fiche = (id: string) =>
      prisma.apporteurListeInterlocuteur.findUniqueOrThrow({ where: { id } });
    const envoi = (id: string) => prisma.apporteurTransmission.findUniqueOrThrow({ where: { id } });

    expect(await effacerPersonne(x, p1)).toBe(true);
    expect(await effacerPersonne(x, p1)).toBe(false);
    expect(await fiche(p1)).toMatchObject({ ...FICHE_VIDE, effaceLe: expect.any(Date) });
    expect(await envoi(t1)).toMatchObject({ chargeChiffree: "[effacé]", etat: "retiree" });
    expect((await fiche(p2)).nom).not.toBeNull();
    expect((await envoi(t2)).etat).toBe("a_envoyer");

    expect(await retirerEntreprise(x, l1)).toBe(true);
    expect(await fiche(p2)).toMatchObject(FICHE_VIDE);
    expect((await envoi(t2)).etat).toBe("retiree");
    expect((await fiche(p3)).nom).not.toBeNull();
    expect((await envoi(t3)).etat).toBe("a_envoyer");
    expect((await lireCarnet(x)).map((e) => e.entreprise)).toEqual(["Deux"]);

    expect(await effacerCarnet(x)).toBe(true);
    expect(await lireCarnet(x)).toEqual([]);
    expect(await fiche(p3)).toMatchObject(FICHE_VIDE);
    for (const l of await prisma.apporteurListe.findMany({ where: { apporteurId: x } }))
      expect(l).toMatchObject({ denomination: null, ville: null, effaceLe: expect.any(Date) });
    expect(await compte(x)).toEqual(avant);

    const traces = await prisma.activityLog.findMany({
      where: { targetId: x, action: { startsWith: "apporteur.carnet." } },
      orderBy: { action: "asc" },
    });
    expect(traces.map((t) => t.action)).toEqual([
      "apporteur.carnet.entreprise_retiree",
      "apporteur.carnet.personne_effacee",
      "apporteur.carnet.tout_efface",
    ]);
    expect(JSON.stringify(traces.map((t) => t.changes))).not.toContain("exemple.test");
    // Le carnet des autres n'a pas bougé.
    expect((await lireCarnet(a))[0]?.personnes).toHaveLength(1);
  });
});

describe("relecture 5393-A", () => {
  it("la personne notée avec son seul téléphone est effacée, pas celle d'un autre numéro", async () => {
    const x = randomUUID();
    const liste = cree(await ajouterEntreprise(x, { entreprise: "Une" }));
    const p1 = cree(await ajouterPersonne(x, liste, { nom: "A", telephone: "06 11 11 11 11" }));
    const p2 = cree(await ajouterPersonne(x, liste, { nom: "B", telephone: "06 22 22 22 22" }));
    const t1 = (await transmission(x, liste, p1)).id;
    const t2 = (await transmission(x, liste, p2)).id;

    await viderListeEtCarnet({ phoneHash: empreinteTelephone("+33 6 11 11 11 11")! });

    const fiche = (id: string) =>
      prisma.apporteurListeInterlocuteur.findUniqueOrThrow({ where: { id } });
    const envoi = (id: string) => prisma.apporteurTransmission.findUniqueOrThrow({ where: { id } });
    expect(await fiche(p1)).toMatchObject({ ...FICHE_VIDE, effaceLe: expect.any(Date) });
    expect((await envoi(t1)).etat).toBe("retiree");
    expect((await fiche(p2)).nom).not.toBeNull();
    expect((await envoi(t2)).etat).toBe("a_envoyer");
  });

  it("un texte qui commence comme un chiffré est refusé, note de « Ma liste » comprise", async () => {
    const x = randomUUID();
    const liste = cree(await ajouterEntreprise(x, { entreprise: "Une" }));
    for (const saisie of [
      { nom: "enc:v1:abc" },
      { nom: "\u0001enc:v1:abc" },
      { nom: "N", prenom: " enc:v1:abc" },
      { nom: "N", fonction: "enc:v1:abc" },
    ])
      expect(await ajouterPersonne(x, liste, saisie)).toEqual(refuse("champ"));
    const note = "\u0001 enc:v1:abc";
    expect(await ajouterALaListe(x, { nom: "Deux", ville: "", note })).toBe(false);
    expect(await modifierNote(x, liste, note)).toBe(false);
    expect((await lireCarnet(x)).map((e) => e.entreprise)).toEqual(["Une"]);
    expect((await lireMaListe(x))[0]?.note).toBeNull();
  });

  it("un émoji coupé à la limite ne laisse pas une moitié de caractère", async () => {
    const x = randomUUID();
    const nom = "a".repeat(199);
    const liste = cree(await ajouterEntreprise(x, { entreprise: `${nom}😀` }));
    cree(await ajouterPersonne(x, liste, { nom: "N", fonction: `${"b".repeat(119)}😀` }));
    const [lue] = await lireCarnet(x);
    expect(lue?.entreprise).toBe(nom);
    expect(lue?.personnes[0]?.fonction).toBe("b".repeat(119));
  });

  it("aucune personne ne survit à un retrait fait en même temps", async () => {
    const x = randomUUID();
    for (let i = 0; i < 100; i++) {
      const liste = cree(await ajouterEntreprise(x, { entreprise: `E${i}` }));
      await Promise.all([ajouterPersonne(x, liste, { nom: "N" }), retirerEntreprise(x, liste)]);
    }
    expect(
      await prisma.apporteurListeInterlocuteur.count({
        where: { apporteurId: x, effaceLe: null },
      }),
    ).toBe(0);
  }, 60_000);

  it("aucune personne ne survit à « Tout effacer » fait en même temps", async () => {
    for (let i = 0; i < 100; i++) {
      const x = randomUUID();
      const liste = cree(await ajouterEntreprise(x, { entreprise: "Une" }));
      const ajout = new Promise((r) => setTimeout(r, i % 4)).then(() =>
        ajouterPersonne(x, liste, { nom: "N" }),
      );
      await Promise.all([ajout, effacerCarnet(x)]);
      expect(
        await prisma.apporteurListeInterlocuteur.count({
          where: { apporteurId: x, effaceLe: null },
        }),
      ).toBe(0);
    }
  }, 60_000);
});

describe("double clic", () => {
  it("deux envois en même temps : une entreprise, une personne ; une autre saisie compte", async () => {
    const x = randomUUID();
    const deux = async (f: () => Promise<EcritureCarnet>) =>
      (await Promise.all([f(), f()])).map(cree);
    for (const entreprise of [
      { entreprise: "Sans numéro", ville: "Lyon" },
      { entreprise: "Avec numéro", numero: SIRET },
    ]) {
      const [l1, l2] = await deux(() => ajouterEntreprise(x, entreprise));
      expect(l1).toBe(l2);
      const [p1, p2] = await deux(() =>
        ajouterPersonne(x, l1!, { nom: "Inventé", telephone: "06 00 00 00 00" }),
      );
      expect(p1).toBe(p2);
      cree(await ajouterPersonne(x, l1!, { nom: "Inventé", telephone: "06 11 11 11 11" }));
    }
    expect((await lireCarnet(x)).map((e) => e.personnes.length)).toEqual([2, 2]);
    // Passé le délai, la même saisie est un nouveau geste.
    await prisma.apporteurListe.updateMany({
      where: { apporteurId: x },
      data: { creeLe: new Date(Date.now() - 60_000) },
    });
    cree(await ajouterEntreprise(x, { entreprise: "Sans numéro", ville: "Lyon" }));
    expect(await lireCarnet(x)).toHaveLength(3);
  });
});

describe("interrupteur éteint", () => {
  it("rien n'est lu ni écrit", async () => {
    const liste = (await lireCarnet(a))[0]!;
    const fiche = liste.personnes[0]!.id;
    const avant = await compte(a);
    delete process.env["APPORTEUR_CARNET_ENABLED"];
    try {
      expect(await lireCarnet(a)).toEqual([]);
      expect(await ajouterEntreprise(a, { entreprise: "Z" })).toEqual(refuse("indisponible"));
      expect(await ajouterPersonne(a, liste.id, { nom: "Z" })).toEqual(refuse("indisponible"));
      expect(await effacerPersonne(a, fiche)).toBe(false);
      expect(await retirerEntreprise(a, liste.id)).toBe(false);
      expect(await effacerCarnet(a)).toBe(false);
      expect(await compte(a)).toEqual(avant);
    } finally {
      process.env["APPORTEUR_CARNET_ENABLED"] = "true";
    }
    expect((await lireCarnet(a))[0]!.personnes).toHaveLength(1);
  });
});
