// Passe en « contresigné » des DOSSIERS D'APPORTEUR D'ESSAI créés par la console (« Nouvel apporteur »,
// nom ESSAI, adresse <persona>+essai@…), pour la recette en production du 10/12/2026, et imprime le lien
// de leur espace (sans e-mail). À lancer DANS LE CONTENEUR WORKER (il a src/, tsx et la base) :
//
//   node_modules/.bin/tsx scripts/e2e-prod/marquer-dossiers-essai.ts --id <uuid> --id <uuid> ...   # essai à blanc
//   ... --appliquer                                                                                 # écrit
//   node_modules/.bin/tsx scripts/e2e-prod/marquer-dossiers-essai.ts --lister                       # relit
//
// La création reste celle de la console (prénom, nom, adresse chiffrés ; aucune adresse n'est écrite ici).
// Gardes : le dossier doit porter le nom « ESSAI » ET une adresse de la forme <persona>+essai@domaine, et être
// encore « dossier en cours » (jamais signé pour de vrai). Contresignature datée de 20 jours, donc AVANT
// l'allumage d'equipe.invitation_auto : aucune invitation automatique ne partira vers ces dossiers (on invite
// par le bouton de la console). Rien n'est supprimé ; seuls statut, dates de signature et note interne changent.
import { urlDossier } from "@/features/apporteurs-reseau/jeton";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export const NOM_ESSAI = "ESSAI";
export const NOTE_ESSAI = "ESSAI recette 10/12/2026 : dossier d'essai, à retirer le jour même";
export const ADRESSE = /^[^@\s]+\+essai@[^@\s]+\.[a-z]{2,}$/i;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function lireIds(argv: readonly string[]): string[] {
  const ids: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== "--id") continue;
    const id = (argv[i + 1] ?? "").trim().toLowerCase();
    if (!UUID.test(id)) throw new Error(`Identifiant de dossier illisible : « ${id} ».`);
    ids.push(id);
  }
  return ids;
}

async function lister(): Promise<void> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: { noteInterne: NOTE_ESSAI },
    select: { id: true, prenom: true, statut: true, versionLien: true },
    orderBy: { creeAt: "asc" },
  });
  for (const a of lignes) {
    process.stdout.write(
      `${decryptPii(a.prenom)}\t${a.statut}\t${a.id}\t${urlDossier(a.id, a.versionLien)}\n`,
    );
  }
  process.stdout.write(`${lignes.length} dossier(s) d'essai.\n`);
}

async function marquer(ids: readonly string[], appliquer: boolean): Promise<void> {
  if (ids.length === 0) throw new Error("Aucun --id fourni.");
  const contresigne = new Date(Date.now() - 20 * 86_400_000);
  for (const id of ids) {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id },
      select: {
        id: true,
        prenom: true,
        nom: true,
        email: true,
        statut: true,
        noteInterne: true,
        versionLien: true,
      },
    });
    if (!a) throw new Error(`${id} : dossier introuvable, arrêt.`);
    const nom = decryptPii(a.nom);
    const email = decryptPii(a.email) ?? "";
    if (nom !== NOM_ESSAI || !ADRESSE.test(email)) {
      throw new Error(
        `${id} : ce n'est PAS un dossier d'essai (nom ESSAI et adresse +essai@ exigés), arrêt.`,
      );
    }
    if (a.statut === "signe" && a.noteInterne === NOTE_ESSAI) {
      process.stdout.write(
        `${decryptPii(a.prenom)}\tdéjà prêt\t${id}\t${urlDossier(id, a.versionLien)}\n`,
      );
      continue;
    }
    if (a.statut !== "dossier_en_cours") {
      throw new Error(`${id} : statut « ${a.statut} » inattendu pour un dossier d'essai, arrêt.`);
    }
    if (!appliquer) {
      process.stdout.write(`${decryptPii(a.prenom)}\tà marquer (essai à blanc)\t${id}\n`);
      continue;
    }
    await prisma.apporteurReseau.update({
      where: { id },
      data: {
        statut: "signe",
        noteInterne: NOTE_ESSAI,
        signeParApporteurAt: new Date(contresigne.getTime() - 86_400_000),
        signeParSocieteAt: contresigne,
      },
    });
    process.stdout.write(
      `${decryptPii(a.prenom)}\tmarqué\t${id}\t${urlDossier(id, a.versionLien)}\n`,
    );
  }
  if (!appliquer) process.stdout.write("Essai à blanc : rien n'est écrit. Ajouter --appliquer.\n");
}

if (
  process.argv[1] &&
  /marquer-dossiers-essai\.ts$/.test(process.argv[1]) &&
  !process.env["VITEST"]
) {
  const argv = process.argv.slice(2);
  const travail = argv.includes("--lister")
    ? lister()
    : marquer(lireIds(argv), argv.includes("--appliquer"));
  travail
    .then(() => prisma.$disconnect())
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "Échec.");
      process.exit(1);
    });
}
