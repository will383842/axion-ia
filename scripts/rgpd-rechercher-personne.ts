/**
 * RGPD — retrouver toutes les données d'une personne à partir de son email.
 *
 * POURQUOI CE SCRIPT EXISTE
 *
 * Les emails sont chiffrés en base (`encryptPii`, AES-256-GCM avec IV aléatoire).
 * Deux chiffrements du MÊME email donnent deux valeurs différentes : un
 * `WHERE email = '…'` ne peut donc rien trouver, et `pii-crypto.ts` le dit en
 * toutes lettres — « lookups exact-match par champ chiffré IMPOSSIBLES ».
 *
 * Sans outil, une demande d'accès ou d'effacement (RGPD art. 15 et 17) est
 * ininstruisable : on sait que la personne existe, on ne sait pas où.
 *
 * CE QUE FAIT CE SCRIPT, ET CE QU'IL NE FAIT PAS
 *
 * Il lit les tables concernées, DÉCHIFFRE en mémoire et compare. C'est un
 * balayage complet — acceptable aux volumes actuels (quelques dizaines de
 * lignes), pas au-delà. La solution durable est un `emailHash` (SHA-256 + sel)
 * écrit à côté du champ chiffré, que `pii-crypto.ts` annonce déjà comme « V1.5,
 * non livré » ; elle exige une colonne, une migration et un backfill sur des
 * données personnelles en production — donc une décision, pas un script.
 *
 * Il est en LECTURE SEULE. Il n'efface rien : l'effacement se décide au vu de
 * ce qu'il rend, et se fait ensuite pièce par pièce, avec les rétentions
 * légales en tête (une facture se conserve 10 ans, art. L123-22 C. com., même
 * après une demande d'effacement).
 *
 * ⚠️ Sa sortie contient des données personnelles en clair. Ne pas la rediriger
 * vers un fichier qui traînerait, ne pas la coller dans un ticket.
 *
 * Usage :
 *   pnpm tsx scripts/rgpd-rechercher-personne.ts jean.dupont@example.com
 *   pnpm tsx scripts/rgpd-rechercher-personne.ts "06 39 98 12 34"   (demandes du site seulement)
 */

import { PrismaClient } from "../prisma/generated/client";
import { decryptPii } from "../src/lib/pii-crypto";
import { hashEmailForLookup } from "../src/lib/security/email-hash";
import { lireTelephone } from "../src/lib/telephone";

const prisma = new PrismaClient();

/** Comparaison d'emails : insensible à la casse et aux espaces de bord. */
function memeEmail(chiffre: string | null, recherche: string): boolean {
  if (chiffre === null) return false;
  const clair = decryptPii(chiffre);
  if (typeof clair !== "string") return false;
  return clair.trim().toLowerCase() === recherche;
}

function memeTelephone(stocke: string | null, e164: string): boolean {
  if (!stocke) return false;
  try {
    const lu = lireTelephone(decryptPii(stocke));
    return lu.ok && lu.e164 === e164;
  } catch {
    return false;
  }
}

interface Trouvaille {
  readonly table: string;
  readonly id: string;
  readonly cree: string;
  readonly apercu: string;
}

async function main(): Promise<void> {
  const argument = process.argv[2];
  const numero = argument && !argument.includes("@") ? lireTelephone(argument) : null;
  if (!argument || (numero && !numero.ok)) {
    console.error("Usage : pnpm tsx scripts/rgpd-rechercher-personne.ts <email ou téléphone>");
    process.exit(1);
  }
  const recherche = argument.trim().toLowerCase();
  const trouvailles: Trouvaille[] = [];
  if (numero) {
    console.log("⚠️ Un téléphone n'est cherché que dans les demandes du site (submissions).");
  }

  // ── Soumissions du formulaire de contact unifié ────────────────────────────
  const soumissions = await prisma.submission.findMany({
    select: {
      id: true,
      contactEmail: true,
      contactName: true,
      contactPhone: true,
      submittedAt: true,
      type: true,
    },
  });
  for (const s of soumissions) {
    const trouvee = numero?.ok
      ? memeTelephone(s.contactPhone, numero.e164)
      : memeEmail(s.contactEmail, recherche);
    if (trouvee) {
      trouvailles.push({
        table: "submissions",
        id: s.id,
        cree: s.submittedAt.toISOString().slice(0, 10),
        apercu: `${decryptPii(s.contactName) ?? "—"} · ${s.type}`,
      });
    }
  }

  // Téléphone : seules les demandes du site sont fouillées, et rien d'autre n'est annoncé.
  if (numero) {
    console.log(`\nBalayé : ${soumissions.length} soumissions.\n`);
    for (const t of trouvailles) {
      console.log(`  ${t.table.padEnd(20)} ${t.cree}  ${t.id}  ${t.apercu}`);
    }
    console.log(
      trouvailles.length === 0
        ? "Aucune donnée trouvée pour ce numéro dans les demandes du site."
        : `\n${trouvailles.length} enregistrement(s).`,
    );
    console.log(
      "⚠️ Candidatures, podcasts, stagiaires et apporteurs n'ont PAS été cherchés :\n" +
        "   relancer avec l'adresse e-mail si elle est connue. Avant tout effacement,\n" +
        "   vérifier les obligations légales de conservation (factures, pièces Qualiopi).",
    );
    await prisma.$disconnect();
    return;
  }

  // ── Candidatures ──────────────────────────────────────────────────────────
  const candidatures = await prisma.jobApplication.findMany({
    select: { id: true, email: true, firstName: true, lastName: true, submittedAt: true },
  });
  for (const c of candidatures) {
    if (memeEmail(c.email, recherche)) {
      trouvailles.push({
        table: "job_applications",
        id: c.id,
        cree: c.submittedAt.toISOString().slice(0, 10),
        apercu: `${decryptPii(c.firstName) ?? ""} ${decryptPii(c.lastName) ?? ""}`.trim(),
      });
    }
  }

  // ── Demandes podcast ──────────────────────────────────────────────────────
  const podcasts = await prisma.podcastRequest.findMany({
    select: { id: true, email: true, leaderName: true, createdAt: true },
  });
  for (const p of podcasts) {
    if (memeEmail(p.email, recherche)) {
      trouvailles.push({
        table: "podcast_requests",
        id: p.id,
        cree: p.createdAt.toISOString().slice(0, 10),
        apercu: decryptPii(p.leaderName) ?? "—",
      });
    }
  }

  // ── Stagiaires — email NON chiffré, mais on le cherche aussi : une demande
  //    RGPD ne distingue pas les tables, et l'oublier donnerait une réponse
  //    incomplète, ce qui est précisément ce que l'article 15 sanctionne.
  const stagiaires = await prisma.trainee.findMany({
    where: { email: { equals: recherche, mode: "insensitive" } },
    select: { id: true, nom: true, prenom: true, createdAt: true, deletedAt: true },
  });
  for (const t of stagiaires) {
    trouvailles.push({
      table: "trainees",
      id: t.id,
      cree: t.createdAt.toISOString().slice(0, 10),
      apercu: `${t.prenom} ${t.nom}${t.deletedAt ? " (supprimé logiquement)" : ""}`,
    });
  }

  // ── Apporteur : fiche réseau (ApporteurReseau) et fiche Équipe (TeamMember),
  //    retrouvées par l'empreinte HMAC de l'e-mail (colonnes `email_hash` /
  //    `contact_email_hash`), puis historique des photos (team_member_photos).
  //    Lecture seule, sans contenu sensible : id, état, date de création.
  const empreinte = hashEmailForLookup(recherche);
  let photosCompte = 0;
  if (empreinte) {
    // Changements d'adresse e-mail (plan 2026-12-12) : une adresse QUITTÉE ou récemment prise ne figure plus sur la
    // fiche ; les lignes de `apporteur_changements_email` la retrouvent par l'empreinte, ancienne ou nouvelle. On les
    // LISTE seulement : le dossier n'est JAMAIS rattaché à la recherche par cette voie (l'adresse d'historique peut
    // être celle d'un tiers) ; l'opérateur vérifie l'identité avant de rattacher le dossier (correction PR 3592).
    // Table pas encore migrée : rien.
    let changements: Array<{ id: string; apporteurId: string; demandeeAt: Date }> = [];
    try {
      changements = await prisma.apporteurChangementEmail.findMany({
        where: { OR: [{ ancienEmailHash: empreinte }, { nouvelEmailHash: empreinte }] },
        select: { id: true, apporteurId: true, demandeeAt: true },
      });
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
    }
    const apporteurs = await prisma.apporteurReseau.findMany({
      where: { emailHash: empreinte },
      select: { id: true, creeAt: true },
    });
    for (const c of changements) {
      trouvailles.push({
        table: "apporteur_changements_email",
        id: c.id,
        cree: c.demandeeAt.toISOString().slice(0, 10),
        apercu: `changement d'adresse e-mail du dossier ${c.apporteurId} (adresse ancienne ou nouvelle) : vérifier l'identité avant de rattacher ce dossier`,
      });
    }
    const fiches = await prisma.teamMember.findMany({
      where: {
        OR: [
          { contactEmailHash: empreinte },
          ...(apporteurs.length > 0
            ? [{ apporteurReseauId: { in: apporteurs.map((a) => a.id) } }]
            : []),
        ],
      },
      select: { id: true, createdAt: true, apporteurReseauId: true },
    });
    for (const a of apporteurs) {
      trouvailles.push({
        table: "apporteurs_reseau",
        id: a.id,
        cree: a.creeAt.toISOString().slice(0, 10),
        apercu: "fiche apporteur",
      });
    }
    for (const f of fiches) {
      trouvailles.push({
        table: "team_members",
        id: f.id,
        cree: f.createdAt.toISOString().slice(0, 10),
        apercu: "fiche Équipe",
      });
    }
    const memberIds = fiches.map((f) => f.id);
    const apporteurIds = apporteurs.map((a) => a.id);
    if (memberIds.length > 0 || apporteurIds.length > 0) {
      const photos = await prisma.teamMemberPhoto.findMany({
        where: {
          OR: [
            ...(memberIds.length > 0 ? [{ memberId: { in: memberIds } }] : []),
            ...(apporteurIds.length > 0 ? [{ apporteurId: { in: apporteurIds } }] : []),
          ],
        },
        select: { id: true, etat: true, creeAt: true },
        orderBy: { creeAt: "asc" },
      });
      photosCompte = photos.length;
      for (const ph of photos) {
        trouvailles.push({
          table: "team_member_photos",
          id: ph.id,
          cree: ph.creeAt.toISOString().slice(0, 10),
          apercu: `état : ${ph.etat}`,
        });
      }
    }
  }

  // ── Restitution ───────────────────────────────────────────────────────────
  console.log(`\nRecherche : ${recherche}`);
  console.log(
    `Balayé : ${soumissions.length} soumissions, ${candidatures.length} candidatures, ` +
      `${podcasts.length} demandes podcast, + les stagiaires et l'apporteur (${photosCompte} photo(s)).\n`,
  );

  if (trouvailles.length === 0) {
    console.log("Aucune donnée trouvée pour cette adresse.");
    console.log(
      "⚠️ Absence de résultat ≠ absence de données : ce script ne couvre que les\n" +
        "   tables à email chiffré recensées ci-dessus. Vérifier aussi les pièces\n" +
        "   nominatives (documents générés, émargements) par le nom.",
    );
  } else {
    for (const t of trouvailles) {
      console.log(`  ${t.table.padEnd(20)} ${t.cree}  ${t.id}  ${t.apercu}`);
    }
    console.log(`\n${trouvailles.length} enregistrement(s).`);
    console.log(
      "\nAvant tout effacement : une facture se conserve 10 ans (art. L123-22 C. com.)\n" +
        "et une pièce Qualiopi 3 ans après la fin de l'action. L'effacement RGPD ne\n" +
        "prime pas sur une obligation légale de conservation — il faut alors répondre\n" +
        "en le motivant, pas supprimer.",
    );
  }

  await prisma.$disconnect();
}

void main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
