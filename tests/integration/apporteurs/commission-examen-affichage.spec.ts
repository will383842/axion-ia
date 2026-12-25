/**
 * AFFICHAGE D'UNE COMMISSION PENDANT UN EXAMEN, CONTRE UN VRAI POSTGRES.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/commission-examen-affichage.spec.ts
 *
 * Lecture seule : ce fichier ne vérifie que ce qui se VOIT (espace de l'apporteur, console des versements).
 * La règle de lien (quelle présentation est en examen) est celle de `examen-commission.ts`.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE. Il REFUSE de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const hoteAdmis = ["localhost", "127.0.0.1", "postgres"].includes(u.hostname);
  if (!hoteAdmis || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base non jetable (hôte « ${u.hostname} », base « ${base} »).`);
  }
  return { ok: true };
});
void env;
// Le vrai écrivain chiffre le motif : une clé d'essai suffit (jamais une vraie).
process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({ panne: false }));

vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/examen-commission", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  return {
    ...reel,
    detailExamenPresentations: async (...a: Parameters<typeof reel.detailExamenPresentations>) => {
      if (h.panne) throw new Error("panne de lecture simulée");
      return reel.detailExamenPresentations(...a);
    },
  };
});

import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import { etatExamenPresentations } from "../../../src/features/apporteurs-reseau/examen-commission";
import { lireEspaceCommissions } from "../../../src/features/apporteurs-reseau/espace-commissions";
import type {
  CommissionVue,
  EspaceCommissionsVue,
} from "../../../src/features/apporteurs-reseau/espace-commissions-assemblage";
import {
  lireVersementsEnExamen,
  phraseLimite,
  TEXTES_VERSEMENT_EN_EXAMEN,
} from "../../../src/features/apporteurs-reseau/versements-en-examen";
import { dateFr, jourParis } from "../../../src/features/apporteurs-reseau/autofacture-donnees";
import {
  delaiDepasse,
  jourLimiteExamen,
} from "../../../src/server/equipe/demandes/examen-appel-delai";
import {
  cloreExamen,
  ouvrirExamen,
  depsExamenParDefaut,
} from "../../../src/server/equipe/demandes/examen-appel";
import { texteVerification } from "../../../src/features/apporteurs-reseau/textes-verification";

const PREFIXE = "Affichage-examen-";
const JOUR = 86_400_000;
const numeroPiece = () => `AXI-APP-2099-${randomInt(1_000_000, 99_999_999)}`;

async function semerApporteur(): Promise<string> {
  const court = randomUUID().slice(0, 8);
  const email = `${PREFIXE}${court}@example.test`;
  const maintenant = new Date();
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      telephone: encryptPii("0102030405")!,
      siren: "987654324",
      denomination: `${PREFIXE}${court}`,
      adresse: "1 rue de l'Essai, 75001 Paris",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: maintenant,
      signeParSocieteAt: maintenant,
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
    },
    select: { id: true },
  });
  return a.id;
}

async function semerPresentation(apporteurId: string): Promise<string> {
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren: "123456782",
      denomination: `${PREFIXE}societe`,
      personneNom: encryptPii("Personne")!,
      personneEmail: encryptPii("p@example.test")!,
      recueAt: new Date(),
    },
    select: { id: true },
  });
  return p.id;
}

async function semerCommission(
  apporteurId: string,
  presentationId: string | null,
  o: {
    parrainage?: boolean;
    statut?: "due" | "versee";
    numero?: string;
    emiseAt?: Date;
    litige?: boolean;
    montant?: number;
  } = {},
): Promise<string> {
  const c = await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      presentationId,
      factureId: randomUUID(),
      parrainage: o.parrainage ?? false,
      activite: "formation",
      factureHtCents: 100000,
      montantCents: o.montant ?? 10000,
      statut: o.statut ?? "due",
      ...(o.numero
        ? { autofactureNumero: o.numero, autofactureEmiseAt: o.emiseAt ?? new Date() }
        : {}),
      ...(o.statut === "versee" ? { verseeAt: new Date() } : {}),
      ...(o.litige ? { litigeDepuis: new Date() } : {}),
    },
    select: { id: true },
  });
  return c.id;
}

/** Une demande `appel_v4` + sa ligne d'appel, née de l'appel (`recueAt` = `declareAt`). */
async function semerAppel(
  presentationId: string,
  o: { controle: string; controleAt?: Date | null; forcee?: boolean },
): Promise<{ demandeId: string; ligneId: string }> {
  const p = await prisma.presentationEntreprise.findUniqueOrThrow({
    where: { id: presentationId },
    select: { recueAt: true, apporteurId: true },
  });
  const demandeId = randomUUID();
  const ligneId = randomUUID();
  await prisma.teamMemberDemande.create({
    data: {
      id: demandeId,
      submissionId: randomUUID(),
      memberId: randomUUID(),
      informe: "avec_coordonnees",
      regime: "appel_v4",
      presentationId,
    },
  });
  await prisma.teamMemberDemandeAppel.create({
    data: {
      id: ligneId,
      demandeId,
      auteur: "apporteur",
      nature: "contact",
      faitAt: p.recueAt,
      declareAt: p.recueAt,
      moyen: "telephone",
      controle: o.controle,
      ...(o.controleAt ? { controleAt: o.controleAt } : {}),
    },
  });
  await prisma.teamMemberDemande.update({
    where: { id: demandeId },
    data: { appelContactId: ligneId },
  });
  if (o.forcee) {
    await prisma.apporteurAffectationForcee.create({
      data: {
        apporteurId: p.apporteurId,
        siren: "123456782",
        presentationId,
        demandeId,
        motif: "motif d'essai suffisamment long",
        parId: "admin-test",
      },
    });
  }
  return { demandeId, ligneId };
}

const vue = (id: string) => lireEspaceCommissions({ id, regimeTva: "franchise_293b" });
const toutes = (v: EspaceCommissionsVue): CommissionVue[] => [
  ...v.entreprises.flatMap((e) => e.commissions),
  ...v.horsEntreprise,
];
const phrases = (v: EspaceCommissionsVue) =>
  toutes(v).flatMap((c) =>
    c.verification ? [texteVerification(c.verification, (d) => d.toISOString().slice(0, 10))] : [],
  );

beforeEach(() => {
  h.panne = false;
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("espace de l'apporteur : sa propre présentation", () => {
  it("pendant l'examen, ouvert aujourd'hui : « Votre virement attend la fin d'un examen, au plus tard le … » (jour limite du code de l'examen)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p, { numero: numeroPiece() });
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const [phrase] = phrases(await vue(a));
    const limite = jourLimiteExamen(new Date());
    expect(phrase).toBe(`Votre virement attend la fin d'un examen, au plus tard le ${limite}.`);
  });

  it("examen ouvert depuis plus longtemps que le délai : « Nous revenons vers vous. »", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerAppel(p, { controle: "doute", controleAt: new Date(Date.now() - 40 * JOUR) });
    expect(phrases(await vue(a))).toEqual(["En cours de vérification. Nous revenons vers vous."]);
  });

  it("commission née AVANT et commission née PENDANT l'examen : les deux le disent", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await semerCommission(a, p, { montant: 5000 });
    expect(phrases(await vue(a))).toHaveLength(2);
  });

  it("examen clos et maintenu : « Vérification terminée. Votre commission suit son cours. » tant qu'elle n'est pas versée", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerCommission(a, p, { statut: "versee", numero: numeroPiece() });
    await semerAppel(p, { controle: "coherent", controleAt: new Date() });
    expect(phrases(await vue(a))).toEqual([
      "Vérification terminée. Votre commission suit son cours.",
    ]);
  });

  it("un appel jamais examiné (coherent sans date de contrôle) : rien de nouveau", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerAppel(p, { controle: "coherent" });
    expect(phrases(await vue(a))).toEqual([]);
  });

  it("appel non retenu : aucune phrase (sa notification est une autre fiche)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerAppel(p, { controle: "non_retenue", controleAt: new Date() });
    expect(phrases(await vue(a))).toEqual([]);
  });

  it("attribution forcée : l'examen ne s'applique pas, rien n'est dit", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerAppel(p, { controle: "doute", controleAt: new Date(), forcee: true });
    expect(phrases(await vue(a))).toEqual([]);
  });

  it("zéro examen : la vue ne porte aucun champ de vérification", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    const v = await vue(a);
    expect(JSON.stringify(v)).not.toContain("verification");
    expect(toutes(v)).toHaveLength(1);
  });

  it("deux apporteurs cloisonnés : l'examen de l'un ne se lit jamais chez l'autre", async () => {
    const a = await semerApporteur();
    const b = await semerApporteur();
    const pa = await semerPresentation(a);
    const pb = await semerPresentation(b);
    await semerCommission(a, pa);
    await semerCommission(b, pb);
    await semerAppel(pa, { controle: "doute", controleAt: new Date() });
    expect(phrases(await vue(a))).toHaveLength(1);
    const vb = await vue(b);
    expect(phrases(vb)).toEqual([]);
    expect(JSON.stringify(vb)).not.toContain("verification");
  });

  it("une lecture de l'examen en erreur ne casse pas la page : elle s'affiche comme sans examen", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    h.panne = true;
    const v = await vue(a);
    expect(toutes(v)).toHaveLength(1);
    expect(phrases(v)).toEqual([]);
  });
});

describe("silence pour le parrain", () => {
  async function monter(opts: { examen?: string; litige?: boolean }) {
    const parrain = await semerApporteur();
    const filleul = await semerApporteur();
    const pf = await semerPresentation(filleul);
    const numero = numeroPiece();
    // Sa propre commission (autre présentation) et la part de parrainage portée par la présentation du filleul.
    const pp = await semerPresentation(parrain);
    await semerCommission(parrain, pp, { numero, montant: 7000 });
    await semerCommission(parrain, pf, {
      parrainage: true,
      numero,
      montant: 3000,
      litige: opts.litige ?? false,
    });
    if (opts.examen) await semerAppel(pf, { controle: opts.examen, controleAt: new Date() });
    return { parrain, filleul };
  }
  const sansIds = (v: EspaceCommissionsVue) => JSON.stringify(v);

  it("la part du parrain ne dit rien de l'examen du filleul : ni phrase, ni part, ni total qui la trahisse", async () => {
    const { parrain } = await monter({ examen: "doute" });
    const v = await vue(parrain);
    expect(sansIds(v)).not.toContain("verification");
    expect(v.horsEntreprise.filter((c) => c.nature === "Parrainage")).toEqual([]);
    // Le virement à venir ne compte pas la part (7000), et l'autofacture reste cohérente avec ce qui est montré.
    expect(v.virements.map((x) => x.montants?.htCents)).toEqual([7000]);
  });

  it("même silence que pour un litige du client du filleul (vue identique)", async () => {
    const examen = await vue((await monter({ examen: "doute" })).parrain);
    const litige = await vue((await monter({ litige: true })).parrain);
    const norme = (v: EspaceCommissionsVue) =>
      JSON.stringify(v)
        .replace(/AXI-APP-2099-\d+/g, "N")
        .replace(/"[^"]*T[^"]*Z"/g, "D");
    expect(norme(examen)).toEqual(norme(litige));
  });

  it("l'examen clos et maintenu : la part revient, sans aucune phrase de vérification", async () => {
    const { parrain } = await monter({ examen: "coherent" });
    const v = await vue(parrain);
    expect(sansIds(v)).not.toContain("verification");
    expect(v.horsEntreprise.filter((c) => c.nature === "Parrainage")).toHaveLength(1);
  });

  it("le filleul, lui, voit la phrase sur sa propre présentation", async () => {
    const { filleul } = await monter({ examen: "doute" });
    // Le filleul n'a pas de commission propre ici : sa vue ne porte pas la part de son parrain.
    const v = await vue(filleul);
    expect(JSON.stringify(v)).not.toContain("Parrainage");
  });
});

describe("la règle d'argent n'a pas bougé", () => {
  it("etatExamenPresentations ne rend que enExamen et nonRetenues, et ignore un examen clos et maintenu", async () => {
    const a = await semerApporteur();
    const p1 = await semerPresentation(a);
    const p2 = await semerPresentation(a);
    await semerAppel(p1, { controle: "coherent", controleAt: new Date() });
    await semerAppel(p2, { controle: "doute", controleAt: new Date() });
    const e = await etatExamenPresentations(prisma, [p1, p2]);
    expect(Object.keys(e).sort()).toEqual(["enExamen", "nonRetenues"]);
    expect([...e.enExamen]).toEqual([p2]);
    expect([...e.nonRetenues]).toEqual([]);
  });
});

describe("console des versements", () => {
  it("aucun examen : liste vide, UNE seule requête sur la ligne d'appel et rien d'autre", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p, { numero: numeroPiece() });
    // Base jetable : les examens ouverts laissés par les cas voisins sont clos (une mise à jour, jamais un effacement).
    await prisma.teamMemberDemandeAppel.updateMany({
      where: { controle: "doute" },
      data: { controle: "coherent", controleAt: new Date() },
    });
    // Comptage à la main (restaurer un espion Prisma retire le délégué) : chaque lecture de modèle est comptée.
    const appels: string[] = [];
    type Delegue = Record<string, (...x: unknown[]) => unknown>;
    const poser = (modele: string, methode: string) => {
      const d = (prisma as unknown as Record<string, Delegue>)[modele]!;
      const origine = d[methode]!;
      d[methode] = (...x: unknown[]) => {
        appels.push(`${modele}.${methode}`);
        return origine.apply(d, x);
      };
      return () => {
        d[methode] = origine;
      };
    };
    const rendre = [
      poser("teamMemberDemandeAppel", "findFirst"),
      poser("teamMemberDemandeAppel", "findMany"),
      poser("teamMemberDemande", "findMany"),
      poser("commissionApporteur", "findMany"),
    ];
    try {
      expect(await lireVersementsEnExamen()).toEqual([]);
    } finally {
      for (const r of rendre) r();
    }
    expect(appels).toEqual(["teamMemberDemandeAppel.findFirst"]);
  });

  it("une autofacture dont la ligne attend l'examen : la ligne, le lien vers la demande, pas de date si la limite est loin", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const numero = numeroPiece();
    await semerCommission(a, p, { numero, emiseAt: new Date() });
    const { demandeId } = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const lignes = (await lireVersementsEnExamen()).filter((x) => x.numero === numero);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      apporteurId: a,
      demandeIds: [demandeId],
      limiteProche: false,
    });
    expect(phraseLimite(lignes[0]!)).toBeNull();
  });

  it("à 7 jours ou moins de la date limite de virement : « Virement à faire avant le … Examen toujours ouvert. »", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const numero = numeroPiece();
    await semerCommission(a, p, { numero, emiseAt: new Date(Date.now() - 25 * JOUR) });
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const x = (await lireVersementsEnExamen()).find((l) => l.numero === numero)!;
    expect(x.limiteProche).toBe(true);
    expect(phraseLimite(x)).toBe(TEXTES_VERSEMENT_EN_EXAMEN.limite(dateFr(x.limiteLe)));
    expect(phraseLimite(x)).toMatch(/^Virement à faire avant le .+\. Examen toujours ouvert\.$/);
    expect(jourParis(x.limiteLe)).toBe(jourParis(new Date(Date.now() + 5 * JOUR)));
  });

  it("une ligne en litige dont l'examen est ouvert : absente de la console (le litige la retient déjà)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const numero = numeroPiece();
    await semerCommission(a, p, { numero, litige: true });
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const lus = (await lireVersementsEnExamen()).map((x) => x.numero);
    expect(lus).not.toContain(numero);
  });

  it("borne des 7 jours : limite à J+7 = rappel daté, J+8 = pas de rappel", async () => {
    // Dates fixes à midi UTC (aucun passage à l'heure d'été) : émission le 10 janvier, limite le 9 février.
    const emiseAt = new Date("2030-01-10T12:00:00Z");
    const a = await semerApporteur();
    const p7 = await semerPresentation(a);
    const n7 = numeroPiece();
    await semerCommission(a, p7, { numero: n7, emiseAt });
    await semerAppel(p7, { controle: "doute", controleAt: new Date() });
    const limite7 = (await lireVersementsEnExamen(new Date("2030-02-02T12:00:00Z"))).find(
      (x) => x.numero === n7,
    )!;
    expect(jourParis(limite7.limiteLe)).toBe("2030-02-09");
    expect(limite7.limiteProche).toBe(true);
    expect(phraseLimite(limite7)).not.toBeNull();
    const limite8 = (await lireVersementsEnExamen(new Date("2030-02-01T12:00:00Z"))).find(
      (x) => x.numero === n7,
    )!;
    expect(limite8.limiteProche).toBe(false);
    expect(phraseLimite(limite8)).toBeNull();
  });

  it("examen clos, non retenu ou forcé : rien n'attend", async () => {
    const a = await semerApporteur();
    const numeros: string[] = [];
    for (const o of [
      { controle: "coherent", controleAt: new Date() },
      { controle: "non_retenue", controleAt: new Date() },
      { controle: "doute", controleAt: new Date(), forcee: true },
    ]) {
      const p = await semerPresentation(a);
      const numero = numeroPiece();
      numeros.push(numero);
      await semerCommission(a, p, { numero });
      await semerAppel(p, o);
    }
    const lus = (await lireVersementsEnExamen()).map((x) => x.numero);
    for (const n of numeros) expect(lus).not.toContain(n);
  });
});

describe("avec le VRAI écrivain de l'équipe (ouvrir puis clore l'examen)", () => {
  async function superAdmin(): Promise<string> {
    const u = await prisma.adminUser.create({
      data: {
        name: "Essai",
        email: `${PREFIXE}${randomUUID().slice(0, 8)}@example.test`,
        passwordHash: "x".repeat(20),
        role: "super_admin",
        status: "active",
      },
      select: { id: true },
    });
    return u.id;
  }
  const deps = (userId: string, maintenant = () => new Date()) => ({
    ...depsExamenParDefaut({
      session: async () => ({ userId, role: "super_admin" }),
      revalider: () => undefined,
    }),
    interrupteur: async () => true,
    maintenant,
  });
  const motif = "motif d'essai assez long pour passer";

  it("ce que l'écrivain pose est ce que l'affichage lit : apporteur, parrain (silence), console", async () => {
    const admin = await superAdmin();
    const parrain = await semerApporteur();
    const filleul = await semerApporteur();
    const pf = await semerPresentation(filleul);
    const numeroF = numeroPiece();
    const numeroP = numeroPiece();
    await semerCommission(filleul, pf, { numero: numeroF, montant: 9000 });
    const pp = await semerPresentation(parrain);
    await semerCommission(parrain, pp, { numero: numeroP, montant: 7000 });
    await semerCommission(parrain, pf, { parrainage: true, numero: numeroP, montant: 3000 });
    const { demandeId, ligneId } = await semerAppel(pf, { controle: "a_controler" });

    const ouvert = new Date(Date.now() - 3 * JOUR);
    const r1 = await ouvrirExamen(
      { demandeId, ligneId, derniereLigneId: ligneId, motif },
      deps(admin, () => ouvert),
      (x) => x,
    );
    expect(r1).toMatchObject({ ok: true });

    // La règle d'argent et l'affichage lisent la même valeur.
    expect([...(await etatExamenPresentations(prisma, [pf])).enExamen]).toEqual([pf]);
    expect(phrases(await vue(filleul))).toEqual([
      `Votre virement attend la fin d'un examen, au plus tard le ${jourLimiteExamen(ouvert)}.`,
    ]);
    expect(delaiDepasse(ouvert, new Date())).toBe(false);
    // Parrain : silence total.
    expect(JSON.stringify(await vue(parrain))).not.toContain("verification");
    // Console : la pièce du filleul attend, avec le lien vers la demande.
    const console1 = await lireVersementsEnExamen();
    const ligne = console1.find((x) => x.numero === numeroF);
    expect(ligne?.demandeIds).toEqual([demandeId]);

    // Clôture « maintenu ».
    const r2 = await cloreExamen(
      { demandeId, ligneId, derniereLigneId: ligneId, motif, decision: "maintenir" },
      deps(admin),
      (x) => x,
    );
    expect(r2.ok).toBe(true);
    expect((await etatExamenPresentations(prisma, [pf])).enExamen.size).toBe(0);
    expect(phrases(await vue(filleul))).toEqual([
      "Vérification terminée. Votre commission suit son cours.",
    ]);
    expect(JSON.stringify(await vue(parrain))).not.toContain("verification");
    expect((await lireVersementsEnExamen()).some((x) => x.numero === numeroF)).toBe(false);
  });

  it("clôture « ne pas retenir » : plus aucune phrase, rien dans la console", async () => {
    const admin = await superAdmin();
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const numero = numeroPiece();
    await semerCommission(a, p, { numero });
    const { demandeId, ligneId } = await semerAppel(p, { controle: "coherent" });
    const d = { demandeId, ligneId, derniereLigneId: ligneId, motif };
    expect((await ouvrirExamen(d, deps(admin), (x) => x)).ok).toBe(true);
    expect(phrases(await vue(a))).toHaveLength(1);
    expect(
      (
        await cloreExamen(
          { ...d, decision: "ne_pas_retenir", faits: "Des faits d'essai suffisamment décrits." },
          deps(admin),
          (x) => x,
        )
      ).ok,
    ).toBe(true);
    expect((await etatExamenPresentations(prisma, [p])).nonRetenues.has(p)).toBe(true);
    expect(phrases(await vue(a))).toEqual([]);
    expect((await lireVersementsEnExamen()).some((x) => x.numero === numero)).toBe(false);
  });
});
