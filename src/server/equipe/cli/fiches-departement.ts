// Commande du pilote (LOCAL-2, 2.6) : fiches locales par département.
//
//   node_modules/.bin/tsx src/server/equipe/cli/fiches-departement.ts --etat
//   node_modules/.bin/tsx src/server/equipe/cli/fiches-departement.ts --departement <code> [--appliquer]
//   node_modules/.bin/tsx src/server/equipe/cli/fiches-departement.ts --demarrage [--appliquer]
//
// `--etat` : pour chaque département connu en base, le statut, les essais et les motifs (codes seulement).
// `--departement` : traite UN département tout de suite, dans ce processus (une recherche payante).
// `--demarrage` : demande la fiche de tous les départements concernés sans attendre les 5 par passage.
// Les deux commandes qui peuvent dépenser sont des essais à blanc sans `--appliquer`. Les plafonds et
// l'interrupteur `equipe.fiches_departement` s'appliquent comme pour la tâche du worker.
// Sortie : codes et motifs, jamais de nom de personne. À lancer dans le conteneur worker. Jamais importée
// par l'app ni par le worker.

import { tousLesCodesDepartement } from "@/lib/equipe/departements-limitrophes";
import { demanderFicheDepartement } from "../fiche-departement/demander";
import { codesConcernesParDefaut } from "../fiche-departement/filet";
import { codeValide } from "../fiche-departement/schema";
import { lireEtatFiche } from "../fiche-departement/stockage";
import { raisonDeNePasChercher } from "../fiche-departement/traiter-regles";

export async function lancer(
  argv: readonly string[],
  sortie: (l: string) => void,
): Promise<number> {
  const args = [...argv];
  const appliquer = args.includes("--appliquer");
  const i = args.indexOf("--departement");
  const code = i >= 0 ? (args[i + 1] ?? "") : undefined;

  if (args.includes("--etat")) {
    let nombre = 0;
    for (const c of tousLesCodesDepartement()) {
      const etat = await lireEtatFiche(c);
      if (!etat) continue;
      nombre += 1;
      const ctl = etat.fiche?.controle;
      sortie(
        [
          c,
          etat.statut,
          `essais=${ctl?.essais ?? "?"}`,
          ctl?.prochainEssaiLe ? `prochain=${ctl.prochainEssaiLe.slice(0, 10)}` : "",
          ctl?.motifs.length ? `motifs=${ctl.motifs.join(",")}` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    }
    sortie(`${nombre} fiche(s) en base.`);
    return 0;
  }

  if (code !== undefined) {
    if (!codeValide(code)) {
      sortie("Code de département inconnu.");
      return 1;
    }
    if (!appliquer) {
      sortie(`Essai à blanc : lancerait une recherche pour ${code}. Ajouter --appliquer.`);
      return 0;
    }
    const { traiterFicheDepartement } = await import("../fiche-departement/traiter");
    const issue = await traiterFicheDepartement(code);
    sortie(`${code} : ${issue}`);
    return issue === "publiee" || issue === "brouillon" ? 0 : 1;
  }

  if (args.includes("--demarrage")) {
    const maintenant = new Date();
    const aFaire: string[] = [];
    for (const c of await codesConcernesParDefaut()) {
      if (!raisonDeNePasChercher(await lireEtatFiche(c), maintenant)) aFaire.push(c);
    }
    sortie(`${aFaire.length} département(s) à faire : ${aFaire.join(", ") || "aucun"}`);
    if (!appliquer) {
      sortie("Essai à blanc : rien demandé. Ajouter --appliquer.");
      return 0;
    }
    let demandes = 0;
    for (const c of aFaire) {
      const r = await demanderFicheDepartement(c);
      if (r.ok) demandes += 1;
      else sortie(`${c} : non demandé (${r.motif})`);
    }
    sortie(`${demandes} demande(s) posée(s).`);
    return 0;
  }

  sortie("Options : --etat | --departement <code> [--appliquer] | --demarrage [--appliquer]");
  return 1;
}

if (process.argv[1] && /fiches-departement\.ts$/.test(process.argv[1]) && !process.env.VITEST) {
  lancer(process.argv.slice(2), (l) => console.log(l))
    .then((c) => process.exit(c))
    .catch(() => {
      console.error("Échec de la commande.");
      process.exit(1);
    });
}
