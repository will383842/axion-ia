/**
 * Vérifications d'entreprise (article 3.5) sur un vrai PostgreSQL, à DEUX apporteurs : ce qui est
 * écrit, la réserve de 30 jours, l'export et l'effacement. Base jetable ; données inventées.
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
  process.env["PII_ENCRYPTION_KEY"] ||= "ab".repeat(32);
  process.env["EMAIL_HASH_SECRET"] ||= "secret-jetable-de-test-pour-les-verifications";
});
vi.mock("server-only", () => ({}));

import { annuaireOuvertPour } from "@/features/apporteurs-reseau/annuaire/ouverture";
import { PREFIXE_NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import { prendreEnCharge } from "@/features/apporteurs-reseau/prise-en-charge-societe";
import {
  abstentionsDesVerifications,
  enregistrerFicheOuverte,
  enregistrerVerification,
  finReserveVerification,
} from "@/features/apporteurs-reseau/verifications-enregistrees";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { eraseReseauApporteurForEmail } from "@/lib/rgpd-erase";
import { exporterReseauApporteurPour } from "@/lib/rgpd-reseau-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";

/** 14 chiffres tirés au sort : aucune ligne d'un autre passage ne porte ce numéro. */
const siretNeuf = () =>
  String(parseInt(randomUUID().slice(0, 8), 16))
    .padStart(10, "7")
    .slice(0, 9) + "00012";

async function apporteur(version = "2.13", note: string | null = null) {
  const email = `v-${randomUUID()}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Camille"),
      nom: encryptPii("Fictif"),
      email: encryptPii(email),
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      signatureApporteur: { version },
      noteInterne: note,
    },
  });
  return { id: a.id, email };
}
const lignes = (apporteurId: string) =>
  prisma.apporteurVerification.findMany({ where: { apporteurId }, orderBy: { verifieeAt: "asc" } });
const LE = new Date("2026-12-01T10:00:00Z");

let a = { id: "", email: "" };
let b = { id: "", email: "" };
beforeAll(async () => {
  a = await apporteur();
  b = await apporteur();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.$disconnect();
});

describe("écriture", () => {
  it("« Vérifier » : une ligne par vérification, avec la réponse", async () => {
    const siret = siretNeuf();
    await enregistrerVerification(a.id, siret, "disponible", LE);
    await enregistrerVerification(a.id, siret, "non_disponible", LE);
    expect(await lignes(a.id)).toMatchObject([
      { origine: "verifier", siren: siret.slice(0, 9), siret, verifieeAt: LE },
      { origine: "verifier", siren: siret.slice(0, 9), siret, verifieeAt: LE },
    ]);
    expect((await lignes(a.id)).map((l) => l.reponse).sort()).toEqual([
      "disponible",
      "non_disponible",
    ]);
  });
  it("« Trouver » : une ligne par établissement et par jour de Paris, par apporteur", async () => {
    const c = await apporteur();
    const [x, y] = [siretNeuf(), siretNeuf()];
    await enregistrerFicheOuverte(c.id, x, LE);
    await enregistrerFicheOuverte(c.id, y, LE);
    const soir = new Date("2026-12-01T22:59:00Z");
    await Promise.all([
      enregistrerFicheOuverte(c.id, x, soir),
      enregistrerFicheOuverte(c.id, x, soir),
    ]);
    expect(await lignes(c.id)).toHaveLength(2);
    expect(await lignes(c.id)).toMatchObject([
      { origine: "trouver", reponse: "disponible", verifieeAt: LE },
      { origine: "trouver", reponse: "disponible", verifieeAt: LE },
    ]);
    // Minuit passé à Paris : un autre jour.
    await enregistrerFicheOuverte(c.id, x, new Date("2026-12-01T23:01:00Z"));
    expect(await lignes(c.id)).toHaveLength(3);
    await enregistrerFicheOuverte(b.id, x, LE);
    expect(await lignes(b.id)).toHaveLength(1);
  });
});

describe("la réserve de 30 jours", () => {
  it("du jour de la vérification au trentième jour qui suit, puis plus rien", async () => {
    const siret = siretNeuf();
    const siren = siret.slice(0, 9);
    await enregistrerVerification(b.id, siret, "disponible", LE);
    const fin = await finReserveVerification(siren, siret, LE);
    expect(fin?.toISOString()).toBe("2026-12-31T22:59:59.999Z");
    expect(await finReserveVerification(siren, siret, new Date("2026-12-31T22:59:00Z"))).toEqual(
      fin,
    );
    expect(await finReserveVerification(siren, siret, new Date("2026-12-31T23:00:00Z"))).toBeNull();
  });
  it("la prise en charge de l'entreprise entière est concernée, un autre établissement non", async () => {
    const siret = siretNeuf();
    const siren = siret.slice(0, 9);
    await enregistrerVerification(b.id, siret, "disponible", LE);
    expect(await finReserveVerification(siren, null, LE)).not.toBeNull();
    expect(await finReserveVerification(siren, `${siren}00020`, LE)).toBeNull();
  });
  it("contrat d'avant la 2.6 : l'entreprise entière", async () => {
    const siret = siretNeuf();
    const siren = siret.slice(0, 9);
    await enregistrerVerification((await apporteur("2.3")).id, siret, "disponible", LE);
    expect(await finReserveVerification(siren, `${siren}00020`, LE)).not.toBeNull();
  });
  it("un dossier d'essai n'impose rien", async () => {
    const siret = siretNeuf();
    const essai = await apporteur("2.13", `${PREFIXE_NOTE_ESSAI} recette`);
    await enregistrerVerification(essai.id, siret, "disponible", LE);
    expect(await finReserveVerification(siret.slice(0, 9), siret, LE)).toBeNull();
  });
  it.each(["non_disponible", "deja_a_vous"] as const)(
    "réponse « %s » : aucune réserve",
    async (r) => {
      const siret = siretNeuf();
      await enregistrerVerification(b.id, siret, r, LE);
      expect(await finReserveVerification(siret.slice(0, 9), siret, LE)).toBeNull();
    },
  );
});

describe("la liste « ne pas démarcher »", () => {
  const pour = async (siret: string, le = LE) =>
    (await abstentionsDesVerifications(le)).filter((f) => f.cle.startsWith(siret.slice(0, 9)));

  it("l'établissement vérifié, par « Vérifier » ou par la fiche, jusqu'au 30e jour qui suit", async () => {
    const [x, y] = [siretNeuf(), siretNeuf()];
    await enregistrerVerification(b.id, x, "disponible", LE);
    await enregistrerFicheOuverte(b.id, y, LE);
    expect(await pour(x)).toEqual([{ cle: x, finLe: "2026-12-31" }]);
    expect(await pour(y)).toEqual([{ cle: y, finLe: "2026-12-31" }]);
    expect(await pour(x, new Date("2026-12-31T22:59:00Z"))).toHaveLength(1);
    expect(await pour(x, new Date("2026-12-31T23:01:00Z"))).toEqual([]);
  });

  it("contrat d'avant la 2.6 : l'entreprise entière", async () => {
    const x = siretNeuf();
    await enregistrerVerification((await apporteur("2.3")).id, x, "disponible", LE);
    expect(await pour(x)).toEqual([{ cle: x.slice(0, 9), finLe: "2026-12-31" }]);
  });

  it("autre réponse, dossier d'essai ou personne effacée : rien", async () => {
    const [x, y, z] = [siretNeuf(), siretNeuf(), siretNeuf()];
    await enregistrerVerification(b.id, x, "non_disponible", LE);
    const essai = await apporteur("2.13", `${PREFIXE_NOTE_ESSAI} recette`);
    await enregistrerVerification(essai.id, y, "disponible", LE);
    const parti = await apporteur();
    await enregistrerVerification(parti.id, z, "disponible", LE);
    await eraseReseauApporteurForEmail(parti.email);
    for (const s of [x, y, z]) expect(await pour(s)).toEqual([]);
  });

  it("déclarée ensuite par le même apporteur : levée (veille) ; la réserve d'un autre demeure", async () => {
    const x = siretNeuf();
    const [c, d] = [await apporteur(), await apporteur()];
    await enregistrerVerification(c.id, x, "disponible", LE);
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: c.id,
        siren: x.slice(0, 9),
        denomination: "SOCIETE FICTIVE",
        personneNom: "Essai",
        personneEmail: "Essai",
        recueAt: new Date(LE.getTime() + 3_600_000),
      },
    });
    const etab = (siret: string) => ({ presentationId: p.id, siret, entreprise: false });
    // Un autre établissement de la même entreprise : la réserve reste.
    await prisma.presentationEtablissement.create({ data: etab(`${x.slice(0, 9)}00020`) });
    expect(await pour(x)).toEqual([{ cle: x, finLe: "2026-12-31" }]);
    await prisma.presentationEtablissement.updateMany({
      where: { presentationId: p.id },
      data: { siret: x },
    });
    expect(await pour(x)).toEqual([{ cle: x, finLe: "2026-11-30" }]);
    await enregistrerVerification(d.id, x, "disponible", LE);
    expect((await pour(x)).map((f) => f.finLe).sort()).toEqual(["2026-11-30", "2026-12-31"]);
  });
});

describe("la demande vient de l'entreprise elle-même", () => {
  it("la réserve n'empêche pas la prise en charge née de sa demande d'appel", async () => {
    const x = siretNeuf();
    const siren = x.slice(0, 9);
    await enregistrerVerification(b.id, x, "disponible", LE);
    expect(await finReserveVerification(siren, x, LE)).not.toBeNull();
    expect(await prendreEnCharge(siren, x, "systeme", "offre caduque", LE)).toMatchObject({
      ok: true,
    });
  });
});

it("« Trouver » : ouvert au contrat 2.13 seulement, fermé éteint", async () => {
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  expect(await annuaireOuvertPour(a.id)).toBe(true);
  for (const v of ["2.6", "2.11", "2.12", "illisible"])
    expect(await annuaireOuvertPour((await apporteur(v)).id)).toBe(false);
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "");
  expect(await annuaireOuvertPour(a.id)).toBe(false);
});

describe("export et effacement", () => {
  it("chacun ne reçoit que ses lignes ; l'effacement vide les numéros et garde la ligne", async () => {
    const [x, y] = [await apporteur(), await apporteur()];
    const [sx, sy] = [siretNeuf(), siretNeuf()];
    await enregistrerVerification(x.id, sx, "disponible", LE);
    await enregistrerVerification(y.id, sy, "disponible", LE);
    const exporte = JSON.stringify(await exporterReseauApporteurPour(x.email));
    expect(exporte).toContain(sx);
    expect(exporte).not.toContain(sy);

    await eraseReseauApporteurForEmail(x.email);
    const [l] = await lignes(x.id);
    expect(l).toMatchObject({ siren: null, siret: null, reponse: "disponible", verifieeAt: LE });
    expect(l!.effaceeAt).not.toBeNull();
    expect(await lignes(y.id)).toMatchObject([{ siret: sy, effaceeAt: null }]);
  });
  it("la base refuse une ligne sans numéro qui n'est pas effacée", async () => {
    await expect(
      prisma.apporteurVerification.create({
        data: { apporteurId: a.id, origine: "verifier", reponse: "disponible" },
      }),
    ).rejects.toThrow();
  });
});
