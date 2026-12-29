/**
 * Recette CRM du 28/12 sur un vrai PostgreSQL, à DEUX apporteurs : repère d'opposition, réponse neutre,
 * auteur d'un complément, demande d'effacement. Base jetable ; données inventées.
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
  process.env["APPORTEUR_COMPLETER_ENABLED"] = "true";
});
vi.mock("server-only", () => ({}));

import { prisma } from "@/lib/prisma";
import {
  lireComplementsATraiter,
  proposerComplement,
} from "@/features/apporteurs-reseau/completer/complements";
import { presentationsOpposees } from "@/features/apporteurs-reseau/opposition-adresse";
import { appliquerReponse } from "@/features/apporteurs-reseau/reponse-presentation";
import { lireEcartes } from "@/server/crm-sync/reseau-apporteur";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const essai = randomUUID().slice(0, 8);
const mail = (n: string) => `recette-${n}-${essai}@exemple.test`;
const ids: Record<"a" | "b", { apporteur: string; presentation: string }> = {
  a: { apporteur: "", presentation: "" },
  b: { apporteur: "", presentation: "" },
};

async function semer(n: "a" | "b", siren: string) {
  const apporteur = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii(`Prenom${n}`)!,
      nom: encryptPii(`Nom${n}`)!,
      email: encryptPii(mail(n))!,
      emailHash: hashEmailForLookup(mail(n))!,
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: `essai/${essai}/${n}.pdf`,
    },
    select: { id: true },
  });
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: apporteur.id,
      siren,
      denomination: `Société ${n} ${essai}`,
      personneNom: encryptPii("Camille Exemple")!,
      personneEmail: encryptPii(mail(`personne-${n}`))!,
      personneEmailHash: hashEmailForLookup(mail(`personne-${n}`))!,
      statut: "reservee",
      recueAt: new Date(),
    },
    select: { id: true },
  });
  ids[n] = { apporteur: apporteur.id, presentation: p.id };
}

const lignes = () =>
  (["a", "b"] as const).map((n) => ({
    id: ids[n].presentation,
    personneEmail: mail(`personne-${n}`),
  }));

beforeAll(async () => {
  await semer("a", "111111118");
  await semer("b", "222222226");
  // La personne de A s'est opposée ; l'apporteur B a demandé son effacement.
  await prisma.emailOpposition.create({
    data: { emailHash: hashEmailForLookup(mail("personne-a"))!, source: "essai" },
  });
  await prisma.emailOpposition.create({
    data: {
      emailHash: hashEmailForLookup(mail("b"))!,
      source: "essai",
      effacementDemandeLe: new Date(),
    },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("recette CRM, deux apporteurs", () => {
  it("le repère d'opposition ne vise que la présentation de la personne opposée", async () => {
    expect([...(await presentationsOpposees(lignes()))]).toEqual([ids.a.presentation]);
  });

  it("chaque complément porte le nom de SON auteur", async () => {
    for (const n of ["a", "b"] as const)
      await proposerComplement({
        apporteurId: ids[n].apporteur,
        presentationId: ids[n].presentation,
        type: "code_postal",
        valeur: "38000",
      });
    const lues = (await lireComplementsATraiter()).lignes.filter((l) =>
      l.entreprise.endsWith(essai),
    );
    expect(lues.map((l) => [l.entreprise[8], l.apporteur]).sort()).toEqual([
      ["a", "Prenoma Noma"],
      ["b", "Prenomb Nomb"],
    ]);
  });

  it("« Sans suite » : refusé si la personne n'est pas opposée, sinon seule la présentation visée change", async () => {
    const o = { civilite: "" as const, nomFamille: "" };
    expect((await appliquerReponse(ids.b.presentation, "sans_suite", o)).ok).toBe(false);
    await appliquerReponse(ids.a.presentation, "sans_suite", o);
    const statut = async (id: string) =>
      (await prisma.presentationEntreprise.findUniqueOrThrow({ where: { id } })).statut;
    expect(await statut(ids.a.presentation)).toBe("deja_connue");
    expect(await statut(ids.b.presentation)).toBe("reservee");
  });

  it("la demande d'effacement ne désigne que son apporteur", async () => {
    expect([...(await lireEcartes([ids.a.apporteur, ids.b.apporteur]))]).toEqual([ids.b.apporteur]);
  });
});
