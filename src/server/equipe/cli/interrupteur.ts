// Commande du pilote (INT-1) : allume ou éteint un interrupteur `equipe.*`.
//
//   node_modules/.bin/tsx src/server/equipe/cli/interrupteur.ts <cle> <allumer|eteindre> \
//     --par <adresse e-mail d'un super administrateur> [--reglage] [--appliquer]
//   node_modules/.bin/tsx src/server/equipe/cli/interrupteur.ts \
//     --autoriser-forcage <adresse e-mail du compte> --par <super administrateur> [--appliquer]
//
// `--reglage` : la clé est un sous-réglage (ex. `equipe.examen_pages.vision`), pas une clé de la liste fermée.
// Sans `--appliquer` : essai à blanc, rien n'est écrit. À lancer dans le conteneur worker.
// Jamais importée par l'app ni par le worker.

import { STATUTS_PARCOURS_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { revaliderCheminsDepuisLeWorker } from "@/lib/equipe/revalider-distant";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { prisma } from "@/lib/prisma";
import {
  ALLUMAGE_PAGES_COLLABORATEURS,
  autoriserForcage,
  CLES_EQUIPE,
  ecrireInterrupteurEquipe,
  lireInterrupteursEquipe,
  PREREQUIS_ALLUMAGE,
  REGLAGES_EQUIPE,
  type CleEquipe,
  type CleReglageEquipe,
} from "../interrupteurs";

const CLES_PAGES_PUBLIQUES: readonly CleEquipe[] = [
  CLES_EQUIPE.contactPage,
  CLES_EQUIPE.miniFicheCarte,
  CLES_EQUIPE.llmsCollaborateurs,
  CLES_EQUIPE.blocRegions,
];

/**
 * Basculer `equipe.hubs_par_type` change le niveau 3 du fil de toutes les fiches (ISR 24 h). Cette commande
 * tourne hors de Next : `revalidatePath` y échoue et la purge de l'edge seule n'invaliderait pas l'origine.
 * Elle n'affirme donc rien qu'elle n'ait fait : les fiches se mettent à jour d'elles-mêmes sous 24 h.
 */
const MESSAGE_BASCULE_HUBS =
  "Fils d'Ariane des fiches : mise à jour sous 24 h (aucune purge faite ici).";

/** Ces interrupteurs décident si une page provisoire et son point de carte sont visibles. */
const CLES_PROVISOIRES: readonly string[] = [
  CLES_EQUIPE.pageProvisoire,
  CLES_EQUIPE.provisoireSurCarte,
  CLES_EQUIPE.fichesDepartementAffichage,
  CLES_EQUIPE.pagesGeneriquesIndexees,
];

/**
 * Recette 3823 D6 : la commande tourne hors de Next, donc sans `revalidatePath`. Sans revalidation, une personne
 * restait sur la carte (lien vers une 404) jusqu'à 1 h après l'extinction. On passe par la route interne : la
 * carte (étiquette), le hub, l'accueil, chaque page provisoire mise en ligne et les pages de sa zone.
 */
async function revaliderPagesProvisoires(sortie: (l: string) => void): Promise<void> {
  let membres: Array<{
    slug: string;
    departmentCode: string | null;
    citySlug: string | null;
    afficherVille: boolean;
  }> = [];
  try {
    membres = await prisma.teamMember.findMany({
      where: {
        category: "apporteur",
        provisoireEnLigneAt: { not: null },
        status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
      },
      select: { slug: true, departmentCode: true, citySlug: true, afficherVille: true },
      take: 2000,
    });
  } catch {
    sortie("Pages provisoires : liste illisible, seules la carte et /fr/equipe sont revalidées.");
  }
  const chemins = [
    "/fr/equipe",
    "/fr",
    ...membres.map((m) => `/fr/equipe/${m.slug}`),
    ...membres.flatMap((m) => cheminsZoneCollaborateur(m)),
  ];
  const ok = await revaliderCheminsDepuisLeWorker(chemins);
  sortie(
    ok
      ? `Carte et ${membres.length} page(s) provisoire(s) revalidées.`
      : "Revalidation distante en échec : la carte et les pages provisoires se mettent à jour sous 1 h.",
  );
}

function formaterDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export async function lancer(
  argv: readonly string[],
  sortie: (l: string) => void,
): Promise<number> {
  const args = [...argv];
  const appliquer = args.includes("--appliquer");
  const reglage = args.includes("--reglage");
  const valeurDe = (option: string): string | undefined => {
    const i = args.indexOf(option);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const par = valeurDe("--par");
  const cible = valeurDe("--autoriser-forcage");
  const valeurs = new Set([par, cible].filter((v): v is string => v !== undefined));
  const positionnels = args.filter((a) => !a.startsWith("--") && !valeurs.has(a));
  const [cle, verbe] = positionnels;

  const groupe = cible === undefined && !reglage && cle === "pages";
  if (cible === undefined && !groupe) {
    const permises = (
      reglage ? Object.values(REGLAGES_EQUIPE) : Object.values(CLES_EQUIPE)
    ) as string[];
    if (!cle || !permises.includes(cle)) {
      sortie(
        reglage
          ? "Réglage inconnu : il doit figurer dans la liste des réglages equipe.*."
          : "Clé inconnue : elle doit figurer dans la liste fermée des interrupteurs equipe.*.",
      );
      return 1;
    }
  }
  if (cible === undefined && verbe !== "allumer" && verbe !== "eteindre") {
    sortie("Action attendue : allumer ou eteindre.");
    return 1;
  }
  if (!par) {
    sortie("--par <adresse e-mail d'un super administrateur> est obligatoire.");
    return 1;
  }
  const admin = await prisma.adminUser.findUnique({
    where: { email: par },
    select: { id: true, role: true },
  });
  if (!admin || admin.role !== "super_admin") {
    sortie("--par doit désigner un super administrateur.");
    return 1;
  }

  if (cible !== undefined) {
    const compte = await prisma.adminUser.findUnique({
      where: { email: cible },
      select: { id: true },
    });
    if (!compte) {
      sortie("--autoriser-forcage doit désigner un compte existant.");
      return 1;
    }
    if (!appliquer) {
      sortie(
        "Essai à blanc : autoriserait ce compte à publier malgré l'examen. Ajouter --appliquer pour écrire.",
      );
      return 0;
    }
    const ids = await autoriserForcage(compte.id, admin.id);
    sortie(`Publication forcée : ${ids.length} compte(s) autorisé(s).`);
    return 0;
  }

  const actif = verbe === "allumer";
  if (groupe) {
    sortie(`Allumage des pages : ${ALLUMAGE_PAGES_COLLABORATEURS.join(", ")}`);
    if (!appliquer) {
      sortie(
        `Essai à blanc : ${actif ? "allumerait" : "éteindrait"} ces ${ALLUMAGE_PAGES_COLLABORATEURS.length} interrupteurs. Ajouter --appliquer pour écrire.`,
      );
      return 0;
    }
    for (const c of ALLUMAGE_PAGES_COLLABORATEURS)
      await ecrireInterrupteurEquipe(c, actif, admin.id);
    sortie("Pages à revalider : /fr/equipe et les fiches publiées");
    return 0;
  }
  const cleEquipe = cle as CleEquipe | CleReglageEquipe;
  const prerequis = actif
    ? (PREREQUIS_ALLUMAGE as Record<string, readonly CleEquipe[]>)[cleEquipe]
    : undefined;
  if (prerequis && prerequis.length > 0) {
    const etats = await lireInterrupteursEquipe(prerequis);
    const manquants = prerequis.filter((p) => !etats[p].actif);
    if (manquants.length > 0) {
      sortie(`Refusé : ${cle} demande d'abord ${manquants.join(", ")} allumé(s).`);
      return 1;
    }
  }
  const avant = (await lireInterrupteursEquipe([cleEquipe]))[cleEquipe];
  sortie(`${cle} : actuellement ${avant.actif ? "allumé" : "éteint"}.`);
  if (!appliquer) {
    sortie(
      `Essai à blanc : ${actif ? "allumerait" : "éteindrait"} ${cle}. Ajouter --appliquer pour écrire.`,
    );
    return 0;
  }

  await ecrireInterrupteurEquipe(cleEquipe, actif, admin.id);
  const apres = (await lireInterrupteursEquipe([cleEquipe]))[cleEquipe];
  sortie(
    apres.actif && apres.depuis
      ? `${cle} : allumé depuis le ${formaterDate(apres.depuis)}`
      : `${cle} : éteint`,
  );
  if (cleEquipe === CLES_EQUIPE.hubsParType) sortie(MESSAGE_BASCULE_HUBS);
  if (CLES_PROVISOIRES.includes(cleEquipe)) await revaliderPagesProvisoires(sortie);
  if ((CLES_PAGES_PUBLIQUES as readonly string[]).includes(cleEquipe)) {
    sortie("Pages à revalider : /fr/equipe et les fiches publiées");
  }
  return 0;
}

if (process.argv[1] && /interrupteur\.ts$/.test(process.argv[1]) && !process.env.VITEST) {
  lancer(process.argv.slice(2), (l) => console.log(l))
    .then((code) => process.exit(code))
    .catch(() => {
      console.error("Échec de la commande.");
      process.exit(1);
    });
}
