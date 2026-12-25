/**
 * Semence commune des tests « chaîne e-mails » : apporteurs fictifs (`@exemple.invalid`, chiffrés avec la clé d'essai),
 * administrateur d'essai, déclaration par la VRAIE action serveur, puis nettoyage de ce qui a été semé.
 */
import { randomUUID } from "node:crypto";

import { expect } from "vitest";

const luhn = (v: string) => {
  let somme = 0;
  for (let i = 0; i < v.length; i++) {
    let x = Number(v[v.length - 1 - i]);
    if (i % 2 === 1) {
      x *= 2;
      if (x > 9) x -= 9;
    }
    somme += x;
  }
  return somme % 10 === 0;
};
const avecCle = (base: string) => {
  for (let d = 0; d < 10; d++) if (luhn(`${base}${d}`)) return `${base}${d}`;
  throw new Error("clé introuvable");
};

/** « 23 janvier 2027 » : 60e jour de Paris, le jour de la saisie comptant pour le premier (contrat art. 3.2). */
export function dateAttendue(saisie: Date): string {
  const [a, m, j] = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" })
    .format(saisie)
    .split("-")
    .map(Number) as [number, number, number];
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(a, m - 1, j + 59)));
}

export async function creerSemence(prisma: typeof import("@/lib/prisma").prisma) {
  const pii = await import("@/lib/pii-crypto");
  const empreinte = await import("@/lib/security/email-hash");
  const jeton = await import("@/features/apporteurs-reseau/jeton");
  const actions = await import("@/app/apporteur/dossier/[id]/[jeton]/actions-declaration");

  const apporteurs: string[] = [];
  const presentations: string[] = [];
  const adminId = randomUUID();
  let compteur = 0;

  await prisma.adminUser.create({
    data: {
      id: adminId,
      name: "Administration d'essai",
      email: `admin-${adminId}@exemple.invalid`,
      passwordHash: "x",
      role: "super_admin",
    },
  });

  async function apporteur(signature: object | null = { version: "2.8" }) {
    const id = randomUUID();
    apporteurs.push(id);
    const email = `apporteur-${id}@exemple.invalid`;
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: pii.encryptPii("Dominique"),
        nom: pii.encryptPii("Essai"),
        email: pii.encryptPii(email),
        emailHash: empreinte.hashEmailForLookup(email)!,
        signeParApporteurAt: new Date(),
        signeParSocieteAt: new Date(),
        ...(signature ? { signatureApporteur: signature } : {}),
      },
    });
    return { id, email, jeton: jeton.jetonDossier(id, 1)! };
  }

  /** Une déclaration par la vraie action serveur, avec le lien personnel du dossier. */
  async function declarer(a: { id: string }) {
    const n = ++compteur;
    const siren = avecCle(
      `6${String(Date.now() % 10000).padStart(4, "0")}${String(n).padStart(3, "0")}`,
    );
    const entreprise = `Atelier Fictif ${siren}`;
    const personneEmail = `personne-${n}-${a.id}@exemple.invalid`;
    const fd = new FormData();
    for (const [cle, valeur] of Object.entries({
      id: a.id,
      jeton: jeton.jetonDossier(a.id, 1)!,
      prevenue: "on",
      siret: avecCle(`${siren}0001`),
      denomination: entreprise,
      personnePrenom: "Camille",
      personneNomFamille: "Essai",
      adresseRue: "1 rue de l'Essai",
      adresseCodePostal: "69001",
      adresseVille: "Lyon",
      adresseOrigine: "saisie",
      personneFonction: "Direction",
      personneEmail,
      dateContact: new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
        new Date(),
      ),
    }))
      fd.set(cle, valeur);
    const r = await actions.declarerEntrepriseAction(fd);
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    const p = await prisma.presentationEntreprise.findFirstOrThrow({
      where: { apporteurId: a.id, siren },
      select: { id: true, recueAt: true },
    });
    presentations.push(p.id);
    const reservation = await prisma.presentationReservation.findUnique({
      where: { presentationId: p.id },
    });
    return {
      id: p.id,
      recueAt: p.recueAt,
      entreprise,
      personneEmail,
      terme: reservation?.reserveeJusquAt,
    };
  }

  async function nettoyer() {
    await prisma.emailLog.deleteMany({
      where: { entityId: { in: [...apporteurs, ...presentations] } },
    });
    const ou = { presentationId: { in: presentations } };
    await prisma.propositionRendezVousPresentation.deleteMany({ where: ou });
    await prisma.presentationReservation.deleteMany({ where: ou });
    await prisma.presentationEtablissement.deleteMany({ where: ou });
    await prisma.presentationCoordonnees.deleteMany({ where: ou }).catch(() => undefined);
    await prisma.presentationEntreprise
      .deleteMany({ where: { id: { in: presentations } } })
      .catch(() => undefined);
    await prisma.apporteurReseau
      .deleteMany({ where: { id: { in: apporteurs } } })
      .catch(() => undefined);
    await prisma.activityLog.deleteMany({ where: { adminUserId: adminId } }).catch(() => undefined);
    await prisma.adminUser.deleteMany({ where: { id: adminId } }).catch(() => undefined);
  }

  return { adminId, apporteur, declarer, nettoyer };
}

export type Semence = Awaited<ReturnType<typeof creerSemence>>;
