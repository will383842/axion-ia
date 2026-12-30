/**
 * Gestes de la console sur les carnets, sur un vrai PostgreSQL, à DEUX apporteurs : effacer à la demande
 * d'une personne, copie et effacement après la fin du contrat, relance d'un envoi en échec.
 * Ne tourne que sur une base jetable ; données inventées.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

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
  apporteursDontLeCarnetContient,
  fichesDuNumero,
} from "@/features/apporteurs-reseau/carnet/comptage";
import {
  copieDuCarnet,
  datesDesEffacementsDemandes,
  effacerCarnetDeFinDeContrat,
  effacerDesCarnets,
  etatDuCarnetPourLaConsole,
  relancerEnvoiEnEchec,
} from "@/features/apporteurs-reseau/carnet/console";
import {
  ajouterEntreprise,
  ajouterPersonne,
  lireCarnet,
} from "@/features/apporteurs-reseau/carnet/service";
import { empreinteTelephone } from "@/features/apporteurs-reseau/ma-liste";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const essai = randomUUID().slice(0, 8);
const EMAIL = `personne-${essai}@exemple.test`;
const TELEPHONE = "06 12 34 56 78";
let a: string;
let b: string;
let admin: string;

async function apporteur(nom: string): Promise<string> {
  const email = `cc-${nom}-${essai}@exemple.test`;
  const { id } = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Camille")!,
      nom: encryptPii(nom)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
    },
    select: { id: true },
  });
  return id;
}

async function noter(apporteurId: string, saisie: Parameters<typeof ajouterPersonne>[2]) {
  const e = await ajouterEntreprise(apporteurId, { entreprise: `Atelier ${randomUUID()}` });
  if (!e.ok) throw new Error(e.refus);
  const p = await ajouterPersonne(apporteurId, e.id, saisie);
  if (!p.ok) throw new Error(p.refus);
  return { listeId: e.id, personneId: p.id };
}

const noms = async (id: string) =>
  (await lireCarnet(id)).flatMap((e) => e.personnes.map((p) => p.nom)).sort();

beforeAll(async () => {
  process.env["APPORTEUR_CARNET_ENABLED"] = "true";
  a = await apporteur("Alpha");
  b = await apporteur("Beta");
  admin = (
    await prisma.adminUser.create({
      data: { name: "Essai", email: `admin-${essai}@exemple.test`, passwordHash: "x" },
      select: { id: true },
    })
  ).id;
});
afterAll(async () => {
  delete process.env["APPORTEUR_CARNET_ENABLED"];
  await prisma.$disconnect();
});

describe("« Effacer des carnets »", () => {
  it("compte, efface chez les deux, par e-mail comme par téléphone, et informe sans nom", async () => {
    await noter(a, { nom: "Visée", email: EMAIL });
    await noter(a, { nom: "Gardée", email: `autre-${essai}@exemple.test` });
    const parTel = await noter(b, { nom: "Visée", telephone: TELEPHONE });
    const emailHash = hashEmailForLookup(EMAIL);
    const phoneHash = empreinteTelephone(TELEPHONE);

    expect(await apporteursDontLeCarnetContient({ emailHash })).toEqual([a]);
    expect(
      (await apporteursDontLeCarnetContient({ emailHash, phoneHash, nom: "visee" })).sort(),
    ).toEqual([a, b].sort());

    const personne = { emailHash, phoneHash, nom: "visee", fiches: [parTel.personneId] };
    expect(await effacerDesCarnets(admin, personne)).toBe(2);
    expect(await noms(a)).toEqual(["Gardée"]);
    expect(await noms(b)).toEqual([]);
    expect(await apporteursDontLeCarnetContient({ emailHash, phoneHash, nom: "visee" })).toEqual(
      [],
    );
    expect(await datesDesEffacementsDemandes(a)).toHaveLength(1);
    expect(await datesDesEffacementsDemandes(b)).toHaveLength(1);

    const traces = await prisma.activityLog.findMany({ where: { targetId: { in: [a, b] } } });
    expect(JSON.stringify(traces.map((t) => t.changes))).not.toMatch(/Visée|exemple\.test|06/);
  });

  it("sans empreinte, rien n'est compté ni effacé", async () => {
    expect(await effacerDesCarnets(admin, {})).toBe(0);
    expect(await noms(a)).toEqual(["Gardée"]);
  });
});

describe("« Effacer des carnets » : jamais une autre personne, jamais une fausse annonce", () => {
  // Neufs à chaque passage : l'essai se rejoue sur la même base.
  const NUMEROS = [1, 2, 3].map(() => `06${String(randomInt(1e8)).padStart(8, "0")}`);
  const numero = (n: string) => ({ phoneHash: empreinteTelephone(n), nom: "Visée" });

  it("numéro partagé : le collègue reste, et l'écran sait qu'il en reste un", async () => {
    const c = await apporteur("Gamma");
    const visee = await noter(c, { nom: "Visée", telephone: NUMEROS[0]! });
    await noter(c, { nom: "Collègue", telephone: NUMEROS[0]! });
    const fiches = [visee.personneId];
    expect((await fichesDuNumero(numero(NUMEROS[0]!))).autresNoms).toBe(1);
    expect(await effacerDesCarnets(admin, { ...numero(NUMEROS[0]!), nom: "", fiches })).toBe(0);
    expect(await effacerDesCarnets(admin, { ...numero(NUMEROS[0]!), fiches })).toBe(1);
    expect(await noms(c)).toEqual(["Collègue"]);
  });

  it("deux collègues au même numéro : chaque fiche est montrée, seule la fiche cochée part", async () => {
    const c = await apporteur("Zeta");
    const d = await apporteur("Eta");
    const tel = `06${String(randomInt(1e8)).padStart(8, "0")}`;
    const nora = await noter(c, { prenom: "Nora", nom: "Vasseur", telephone: tel });
    await noter(c, { prenom: "Paul", nom: "Vasseur", telephone: tel });
    // Écrite d'un bloc dans le champ Nom.
    const bloc = await noter(d, { nom: "Nora Vasseur", telephone: tel });
    const phoneHash = empreinteTelephone(tel);

    const trouvees = await fichesDuNumero({ phoneHash, nom: "Vasseur" });
    expect(trouvees.fiches.map((f) => `${f.prenom ?? ""}|${f.nom}`).sort()).toEqual([
      "Nora|Vasseur",
      "Paul|Vasseur",
      "|Nora Vasseur",
    ]);
    expect(trouvees.autresNoms).toBe(0);
    // Rien de coché : rien ne part.
    expect(await effacerDesCarnets(admin, { phoneHash, nom: "Vasseur" })).toBe(0);
    expect(await noms(c)).toHaveLength(2);

    const fiches = [nora.personneId, bloc.personneId];
    expect(await effacerDesCarnets(admin, { phoneHash, nom: "Vasseur", fiches })).toBe(2);
    expect((await lireCarnet(c)).flatMap((e) => e.personnes.map((p) => p.prenom))).toEqual([
      "Paul",
    ]);
    expect(await noms(d)).toEqual([]);
    expect(await datesDesEffacementsDemandes(c)).toHaveLength(1);
    expect(await datesDesEffacementsDemandes(d)).toHaveLength(1);
  });

  it("une fiche cochée qui ne répond pas à la recherche n'est pas effacée", async () => {
    const c = await apporteur("Theta");
    const tel = `06${String(randomInt(1e8)).padStart(8, "0")}`;
    const autre = await noter(c, { nom: "Durand", telephone: tel });
    const phoneHash = empreinteTelephone(tel);
    const fiches = [autre.personneId];
    expect(await effacerDesCarnets(admin, { phoneHash, nom: "Vasseur", fiches })).toBe(0);
    expect(await noms(c)).toEqual(["Durand"]);
  });

  it("deux gestes en même temps : l'apporteur est informé une seule fois", async () => {
    const c = await apporteur("Delta");
    const visee = await noter(c, { nom: "Visée", telephone: NUMEROS[1]! });
    const n = { ...numero(NUMEROS[1]!), fiches: [visee.personneId] };
    const rendus = await Promise.all([effacerDesCarnets(admin, n), effacerDesCarnets(admin, n)]);
    expect(rendus.sort()).toEqual([0, 1]);
    expect(await datesDesEffacementsDemandes(c)).toHaveLength(1);
  });

  it("ancien numéro resté dans une copie transmise : montré, la COPIE seule est vidée", async () => {
    const c = await apporteur("Iota");
    const d = await apporteur("Kappa");
    const ancien = `06${String(randomInt(1e8)).padStart(8, "0")}`;
    const nouveau = `07${String(randomInt(1e8)).padStart(8, "0")}`;
    const chezC = await noter(c, { prenom: "Nora", nom: "Vasseur", telephone: nouveau });
    await noter(d, { nom: "Durand", telephone: ancien });
    const copie = await prisma.apporteurTransmission.create({
      data: {
        id: randomUUID(),
        apporteurId: c,
        listeId: chezC.listeId,
        interlocuteurId: chezC.personneId,
        chargeChiffree: encryptPii(
          JSON.stringify({ personne: { prenom: "Nora", nom: "Vasseur", telephone: ancien } }),
        )!,
        empreinte: "a".repeat(64),
        attesteInformationArt13: true,
        eventId: randomUUID(),
      },
      select: { id: true },
    });
    const personne = { phoneHash: empreinteTelephone(ancien), nom: "Vasseur" };

    const trouvees = await fichesDuNumero(personne);
    expect(trouvees.fiches).toEqual([
      expect.objectContaining({ id: chezC.personneId, copieSeule: true, nom: "Vasseur" }),
    ]);
    expect(await apporteursDontLeCarnetContient(personne)).toEqual([c]);
    expect(await effacerDesCarnets(admin, { ...personne, fiches: [chezC.personneId] })).toBe(1);

    const apres = await prisma.apporteurTransmission.findUniqueOrThrow({ where: { id: copie.id } });
    expect(apres.effaceLe).not.toBeNull();
    // La fiche, qui porte un autre numéro, reste.
    expect(await noms(c)).toEqual(["Vasseur"]);
    expect(await noms(d)).toEqual(["Durand"]);
    expect((await fichesDuNumero(personne)).fiches).toEqual([]);
  });

  it("effacement en panne : rien n'est annoncé", async () => {
    const c = await apporteur("Epsilon");
    const visee = await noter(c, { nom: "Visée", telephone: NUMEROS[2]! });
    await prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION essai_panne() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'panne'; END $$`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER essai_panne BEFORE UPDATE ON apporteur_liste_interlocuteurs FOR EACH ROW EXECUTE FUNCTION essai_panne()`,
    );
    try {
      const n = { ...numero(NUMEROS[2]!), fiches: [visee.personneId] };
      await expect(effacerDesCarnets(admin, n)).rejects.toThrow();
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER essai_panne ON apporteur_liste_interlocuteurs`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION essai_panne()`);
    }
    expect(await noms(c)).toEqual(["Visée"]);
    expect(await datesDesEffacementsDemandes(c)).toEqual([]);
  });
});

describe("envoi en échec", () => {
  it("se relance pour son apporteur seulement, et une seule fois", async () => {
    const { listeId, personneId } = await noter(a, { nom: "Envoi" });
    const { id } = await prisma.apporteurTransmission.create({
      data: {
        apporteurId: a,
        listeId,
        interlocuteurId: personneId,
        chargeChiffree: "copie",
        empreinte: "a".repeat(64),
        attesteInformationArt13: true,
        eventId: randomUUID(),
        dernierCode: "fige_422",
        essais: 1,
      },
      select: { id: true },
    });
    expect((await etatDuCarnetPourLaConsole(a)).envoisEnEchec).toMatchObject([{ code: "422" }]);
    expect((await etatDuCarnetPourLaConsole(b)).envoisEnEchec).toEqual([]);
    expect(await relancerEnvoiEnEchec(admin, b, id)).toBe(false);
    expect(await relancerEnvoiEnEchec(admin, a, id)).toBe(true);
    expect(await relancerEnvoiEnEchec(admin, a, id)).toBe(false);
    expect(await prisma.apporteurTransmission.findUnique({ where: { id } })).toMatchObject({
      dernierCode: null,
      etat: "a_envoyer",
    });
  });
});

describe("fin de contrat", () => {
  it("contrat en cours : ni copie ni effacement", async () => {
    expect(await copieDuCarnet(admin, a)).toBeNull();
    expect(await effacerCarnetDeFinDeContrat(admin, a)).toBe(false);
    expect((await etatDuCarnetPourLaConsole(a)).contratTermine).toBe(false);
    expect(await noms(a)).toContain("Gardée");
  });

  it("contrat résilié : copie et effacement de CE carnet seul, même carnet éteint", async () => {
    await noter(b, { nom: "Reste" });
    await prisma.apporteurReseau.update({ where: { id: a }, data: { resilieAt: new Date() } });
    delete process.env["APPORTEUR_CARNET_ENABLED"];

    expect((await etatDuCarnetPourLaConsole(a)).aDesDonnees).toBe(true);
    const csv = await copieDuCarnet(admin, a);
    expect(csv).toContain("Gardée");
    expect(csv).not.toContain("Reste");
    expect(await effacerCarnetDeFinDeContrat(admin, a)).toBe(true);
    expect((await etatDuCarnetPourLaConsole(a)).aDesDonnees).toBe(false);

    process.env["APPORTEUR_CARNET_ENABLED"] = "true";
    expect(await noms(a)).toEqual([]);
    expect(await noms(b)).toEqual(["Reste"]);
  });
});
