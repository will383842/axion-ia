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

import { prisma } from "@/lib/prisma";
import { cheminsToutesLesFichesPubliees } from "@/lib/equipe/hubs-type-lecture";
import { revaliderFichesEquipe } from "@/lib/equipe/revalider";
import {
  ALLUMAGE_PAGES_COLLABORATEURS,
  autoriserForcage,
  CLES_EQUIPE,
  ecrireInterrupteurEquipe,
  lireInterrupteursEquipe,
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
 * Basculer `equipe.hubs_par_type` change le niveau 3 du fil de toutes les fiches (ISR 24 h) : purge de
 * l'edge par lots ; hors contexte Next l'origine n'est pas invalidée (le fil se met à jour sous 24 h).
 * Jamais bloquant.
 */
async function revaliderFichesApresBascule(sortie: (l: string) => void): Promise<void> {
  try {
    const chemins = await cheminsToutesLesFichesPubliees();
    await revaliderFichesEquipe(chemins, "equipe-bascule-hubs");
    sortie(`Fiches publiées purgées de l'edge : ${chemins.length}`);
  } catch {
    sortie("Purge des fiches non faite : elles se mettent à jour sous 24 h.");
  }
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
  if (cleEquipe === CLES_EQUIPE.hubsParType) await revaliderFichesApresBascule(sortie);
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
