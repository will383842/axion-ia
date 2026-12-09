// Crée (ou retrouve) des DOSSIERS D'APPORTEUR D'ESSAI, contresignés, pour la recette en production du 10/12/2026,
// et imprime le lien de leur espace (sans e-mail). À lancer DANS LE CONTENEUR WORKER (il a src/, tsx et la base) :
//
//   node_modules/.bin/tsx scripts/e2e-prod/creer-dossiers-essai.ts \
//     --essai Camille:<ADRESSE_ESSAI_1> --essai Paul:<ADRESSE_ESSAI_2> ...        # essai à blanc
//   ... --appliquer                                                               # écrit
//   node_modules/.bin/tsx scripts/e2e-prod/creer-dossiers-essai.ts --lister       # relit les dossiers ESSAI
//
// Gardes : adresse obligatoirement de la forme <persona>+essai@domaine ; nom de famille forcé à « ESSAI » ;
// note interne « ESSAI recette 10/12/2026 » ; contresignature datée de 20 jours (AVANT l'allumage
// d'equipe.invitation_auto : aucune invitation automatique ne partira jamais vers ces dossiers, on invite
// par le bouton de la console). Aucune ligne existante n'est modifiée, rien n'est supprimé.
import { urlDossier } from "@/features/apporteurs-reseau/jeton";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

export const NOM_ESSAI = "ESSAI";
export const NOTE_ESSAI = "ESSAI recette 10/12/2026 : dossier d'essai, à retirer le jour même";
const ADRESSE = /^[^@\s]+\+essai@[^@\s]+\.[a-z]{2,}$/i;
const PRENOM = /^[A-Za-zÀ-ÖØ-öø-ÿ' -]{2,40}$/;

export interface Demande {
  prenom: string;
  email: string;
}

export function lireDemandes(argv: readonly string[]): Demande[] {
  const demandes: Demande[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== "--essai") continue;
    const brut = argv[i + 1] ?? "";
    const j = brut.indexOf(":");
    const prenom = brut.slice(0, j).trim();
    const email = brut
      .slice(j + 1)
      .trim()
      .toLowerCase();
    if (j < 1 || !PRENOM.test(prenom)) throw new Error(`Prénom illisible : « ${brut} ».`);
    if (!ADRESSE.test(email)) {
      throw new Error(
        `Adresse refusée : « ${email} » (forme <persona>+essai@domaine obligatoire).`,
      );
    }
    demandes.push({ prenom, email });
  }
  return demandes;
}

async function lister(): Promise<void> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: { nom: NOM_ESSAI, noteInterne: NOTE_ESSAI },
    select: { id: true, prenom: true, statut: true, versionLien: true },
    orderBy: { creeAt: "asc" },
  });
  for (const a of lignes) {
    process.stdout.write(`${a.prenom}\t${a.statut}\t${a.id}\t${urlDossier(a.id, a.versionLien)}\n`);
  }
  process.stdout.write(`${lignes.length} dossier(s) d'essai.\n`);
}

async function creer(demandes: readonly Demande[], appliquer: boolean): Promise<void> {
  const contresigne = new Date(Date.now() - 20 * 86_400_000);
  for (const d of demandes) {
    const emailHash = hashEmailForLookup(d.email);
    if (!emailHash) throw new Error(`Empreinte impossible pour ${d.email}.`);
    const existant = await prisma.apporteurReseau.findUnique({
      where: { emailHash },
      select: { id: true, nom: true, noteInterne: true, versionLien: true },
    });
    if (existant) {
      if (existant.nom !== NOM_ESSAI || existant.noteInterne !== NOTE_ESSAI) {
        throw new Error(
          `${d.email} appartient à un dossier qui n'est PAS un dossier d'essai : arrêt.`,
        );
      }
      process.stdout.write(
        `${d.prenom}\tdéjà là\t${existant.id}\t${urlDossier(existant.id, existant.versionLien)}\n`,
      );
      continue;
    }
    if (!appliquer) {
      process.stdout.write(`${d.prenom}\tà créer (essai à blanc)\t${d.email}\n`);
      continue;
    }
    const a = await prisma.apporteurReseau.create({
      data: {
        statut: "signe",
        prenom: d.prenom,
        nom: NOM_ESSAI,
        email: encryptPii(d.email) as string,
        emailHash,
        noteInterne: NOTE_ESSAI,
        signeParApporteurAt: new Date(contresigne.getTime() - 86_400_000),
        signeParSocieteAt: contresigne,
      },
      select: { id: true, versionLien: true },
    });
    process.stdout.write(`${d.prenom}\tcréé\t${a.id}\t${urlDossier(a.id, a.versionLien)}\n`);
  }
  if (!appliquer) process.stdout.write("Essai à blanc : rien n'est écrit. Ajouter --appliquer.\n");
}

if (
  process.argv[1] &&
  /creer-dossiers-essai\.ts$/.test(process.argv[1]) &&
  !process.env["VITEST"]
) {
  const argv = process.argv.slice(2);
  const travail = argv.includes("--lister")
    ? lister()
    : creer(lireDemandes(argv), argv.includes("--appliquer"));
  travail
    .then(() => prisma.$disconnect())
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "Échec.");
      process.exit(1);
    });
}
