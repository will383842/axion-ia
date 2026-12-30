/**
 * Une prime validée sans avenant se voit dans l'espace, contre un vrai Postgres. Données et montants INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-sans-avenant-postgres.spec.ts
 */
import { randomUUID } from "node:crypto";

import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const alertes = vi.hoisted(() => [] as Array<{ code: string; cibleId: string }>);
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string; cibleId: string }) => {
    alertes.push(a);
    return true;
  },
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

const MOTIF = "la facture à établir par l'apporteur";

describe.skipIf(!jetable)("prime validée sans avenant, dans l'espace", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let lire: typeof import("@/features/apporteurs-reseau/espace-commissions").lireEspaceCommissions;
  const challengeId = randomUUID();
  const personnes: string[] = [];
  const maintenant = new Date("2027-01-20T10:00:00Z");

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ lireEspaceCommissions: lire } =
      await import("@/features/apporteurs-reseau/espace-commissions"));
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2026-12-01"),
        finLe: new Date("2026-12-31"),
        paiementJusquAu: new Date("2027-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 7_000,
        reglement: "Versée au plus tard le 30 janvier 2027.",
        statut: "publie",
        publieAt: new Date("2026-12-01"),
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.apporteurFactureRecue.deleteMany({ where: { apporteurId: { in: personnes } } });
      await tx.challengePrime.deleteMany({ where: { challengeId } });
      await tx.challengeApporteur.deleteMany({ where: { id: challengeId } });
      await tx.commissionApporteur.deleteMany({ where: { apporteurId: { in: personnes } } });
    });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: personnes } } });
    await prisma.$disconnect();
  });

  async function personne() {
    const id = randomUUID();
    personnes.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "000000000",
        regimeTva: "franchise_293b",
      },
    });
    return id;
  }

  async function prime(
    apporteurId: string,
    montantCents: number,
    statut: "due" | "en_attente_vigilance" | "a_valider" = "due",
    plus: Record<string, unknown> = {},
  ) {
    const primeId = randomUUID();
    const c =
      statut === "a_valider"
        ? null
        : await prisma.commissionApporteur.create({
            data: {
              apporteurId,
              factureId: primeId,
              activite: "prime_challenge",
              palier: `challenge:${challengeId}`,
              factureHtCents: 0,
              montantCents,
              statut,
              regleAppliquee: "prime_challenge",
              autofactureAttenteMotif: MOTIF,
              ...plus,
            },
          });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: c ? "validee" : "a_valider",
        atteintLe: new Date("2027-01-02T10:00:00Z"),
        nbJournees: 2,
        preuves: [],
        commissionId: c?.id ?? null,
      },
    });
    return c?.id ?? "";
  }

  const vueDe = (id: string) => lire({ id, regimeTva: "franchise_293b" }, maintenant);

  async function ecrans(id: string) {
    const vue = await vueDe(id);
    const { VueMesCommissions } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_vues/VueMesCommissions");
    const { VueMesCommissionsV10 } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/VueMesCommissionsV10");
    const props: ComponentProps<typeof VueMesCommissions> = {
      dossier: { id, prenom: "Alex" },
      contexte: { mode: "apporteur", id, jeton: "j", base: `/apporteur/dossier/${id}/j` },
      vue,
      releves: [],
      sousContrat: false,
    };
    return [VueMesCommissions, VueMesCommissionsV10].map((V) =>
      renderToStaticMarkup(createElement(V, props))
        .replace(/&#x27;/g, "'")
        .replace(/\s/g, " "),
    );
  }

  it("chacun voit SA prime, dans les deux espaces, et rien avant la validation", async () => {
    const a = await personne();
    const b = await personne();
    const c = await personne();
    await prime(a, 71_300);
    await prime(b, 82_900);
    await prime(c, 93_100, "a_valider");

    for (const html of await ecrans(a)) {
      expect(html).toContain("Prime validée");
      expect(html).toContain("Envoyez-nous votre facture à contact@axion-ia.com");
      expect(html).toContain(
        "au plus tard 30 jours après sa réception, ou plus tôt si le règlement",
      );
      expect(html).toContain("713,00 €");
      expect(html).not.toContain("829,00");
      expect(html).not.toContain("Commission : ");
    }
    for (const html of await ecrans(b)) {
      expect(html).toContain("829,00 €");
      expect(html).not.toContain("713,00");
    }
    for (const html of await ecrans(c)) {
      expect(html).not.toContain("Prime validée");
      expect(html).not.toContain("931,00");
    }
    // Aucune pièce ni virement : rien n'est calculé de plus.
    const vue = await vueDe(a);
    expect(vue.virements).toEqual([]);
    expect(vue.pieces).toEqual([]);
  });

  it("facture d'une AUTRE personne qui cite la ligne : elle ne compte pas", async () => {
    const a = await personne();
    const b = await personne();
    const ligne = await prime(a, 12_700);
    await prisma.apporteurFactureRecue.create({
      data: {
        apporteurId: b,
        numeroFournisseur: "F-9",
        numeroNorme: "F9",
        dateFacture: new Date("2027-01-10"),
        recueLe: new Date("2027-01-11"),
        regimeTva: "franchise_293b",
        totalHtCents: 12_700,
        totalTvaCents: 0,
        totalTtcCents: 12_700,
        commissionIds: [ligne],
        cleR2: `essai-autre-${b}`,
        sha256: "0".repeat(64),
        taille: 1,
        saisiePar: "adm-1",
      },
    });
    for (const html of await ecrans(a)) {
      expect(html).toContain("Envoyez-nous votre facture");
      expect(html).not.toContain("Nous avons reçu votre facture");
    }
  });

  it("« Pourquoi ce montant ? » suit la ligne de la prime", async () => {
    const p = await personne();
    const id = await prime(p, 71_300);
    const lignes = new Map();
    const vue = await lire({ id: p, regimeTva: "franchise_293b" }, maintenant, lignes);
    expect(lignes.get(vue.horsEntreprise[0])).toBe(id);
  });

  it("pièces attendues : dit aussi ; facture reçue : on ne la redemande pas", async () => {
    const a = await personne();
    const ligne = await prime(a, 71_300, "en_attente_vigilance");
    for (const html of await ecrans(a)) {
      expect(html).toContain("Envoyez-nous votre facture");
      expect(html).toContain("attestation de vigilance");
    }
    await prisma.apporteurFactureRecue.create({
      data: {
        apporteurId: a,
        numeroFournisseur: "F-1",
        numeroNorme: "F1",
        dateFacture: new Date("2027-01-10"),
        recueLe: new Date("2027-01-11"),
        regimeTva: "franchise_293b",
        totalHtCents: 71_300,
        totalTvaCents: 0,
        totalTtcCents: 71_300,
        commissionIds: [ligne],
        cleR2: "essai",
        sha256: "0".repeat(64),
        taille: 1,
        saisiePar: "adm-1",
      },
    });
    for (const html of await ecrans(a)) {
      expect(html).toContain("Nous avons reçu votre facture");
      expect(html).not.toContain("Envoyez-nous votre facture");
    }
    await prisma.apporteurFactureRecue.updateMany({
      where: { apporteurId: a },
      data: { statut: "refusee", motifCode: "montant", decideePar: "adm-1", decideeAt: maintenant },
    });
    const [ancien, nouveau] = await ecrans(a);
    expect(ancien).toContain("Envoyez-nous votre facture");
    // Le nouvel espace dit le refus, son motif et l'adresse où renvoyer la facture.
    expect(nouveau).toContain("Facture à refaire");
    expect(nouveau).toContain(
      "Votre facture est à refaire : le montant n'est pas le bon. Renvoyez-la à contact@axion-ia.com.",
    );
    expect(nouveau).not.toContain("Envoyez-nous votre facture");
    for (const html of [ancien, nouveau])
      expect(html).not.toContain("Nous avons reçu votre facture");
  });

  it("pièces attendues : aucun délai ; suspendue : la vraie cause, aucune demande de facture", async () => {
    const p = await personne();
    await prime(p, 71_300, "en_attente_vigilance");
    for (const h of await ecrans(p)) {
      expect(h).toContain("Envoyez-nous votre facture à contact@axion-ia.com");
      expect(h).toContain("attestation de vigilance");
      expect(h).not.toContain("30 jours après sa réception");
    }
    const r = await personne();
    await prime(r, 71_300, "due", {
      litigeDepuis: new Date("2027-01-10"),
      litigeMotif: "[encaissement rejeté] x",
    });
    expect((await vueDe(r)).horsEntreprise[0]!.etat).toBe("suspendue_paiement");
    const [ancien] = await ecrans(r);
    expect(ancien).toContain("Prime : 713,00");
    expect(ancien).not.toContain("conteste");
    for (const h of await ecrans(r)) expect(h).not.toContain("Envoyez-nous votre facture");
  });

  it("25 commissions + la prime, jamais repliée, dans les deux états", async () => {
    const { VueMesCommissionsV10 } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/VueMesCommissionsV10");
    const p = await personne();
    await prime(p, 71_300);
    const vue = await vueDe(p);
    const l0 = vue.horsEntreprise[0]!;
    for (const etat of ["facture_a_envoyer", "facture_a_controler"] as const) {
      const autres = Array.from({ length: 25 }, (_, i) => ({
        ...l0,
        prime: undefined,
        etat: "due" as const,
        cle: "x" + i,
        nature: "N" + i,
        factureLe: new Date(2026, 5, i + 1),
      }));
      const v = { ...vue, horsEntreprise: [...autres, { ...l0, etat }] } as typeof vue;
      const h = renderToStaticMarkup(
        createElement(VueMesCommissionsV10, {
          dossier: { id: p, prenom: "Alex" },
          contexte: { mode: "apporteur", id: p, jeton: "j", base: "/x" },
          vue: v,
          releves: [],
          sousContrat: false,
        } as never),
      );
      const pli = h.indexOf('<details class="mt-3">');
      expect(pli).toBeGreaterThan(0);
      expect(h.indexOf("Prime validée")).toBeGreaterThan(0);
      expect(h.indexOf("Prime validée")).toBeLessThan(pli);
    }
  });

  it("prime gelée : ni « détail à envoyer » ni « toujours due » à l'équipe", async () => {
    const { etapeFactureRecue } = await import("@/features/apporteurs-reseau/etape-facture-recue");
    vi.stubEnv("APPORTEUR_PRIMES_SUR_FACTURE_ENABLED", "true");
    const gelee = await prime(await personne(), 71_300, "due", {
      litigeDepuis: new Date("2027-01-10"),
      litigeMotif: "Essai",
    });
    const libre = await prime(await personne(), 82_900);
    const codes = async (ligne: string, quand: string) => {
      alertes.length = 0;
      await etapeFactureRecue(new Date(quand));
      return alertes.filter((a) => a.cibleId === ligne).map((a) => a.code);
    };
    // Avant la date promise (30 janvier), puis après.
    const avant = "2027-01-18T10:00:00Z";
    const apres = "2027-02-10T10:00:00Z";
    expect(await codes(libre, avant)).toContain("prime_detail_a_envoyer");
    expect(await codes(gelee, avant)).toEqual([]);
    expect(await codes(libre, apres)).toContain("prime_due_sans_facture");
    expect(await codes(gelee, apres)).toEqual([]);
    // Gel levé : les alertes reviennent.
    await prisma.commissionApporteur.update({
      where: { id: gelee },
      data: { litigeDepuis: null, litigeMotif: null },
    });
    expect(await codes(gelee, apres)).toContain("prime_due_sans_facture");
    vi.unstubAllEnvs();
  });
});
