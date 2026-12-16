// G9-11, plan §3 et §4 : phase PROPOSER. AUCUNE écriture en base, aucun accès
// base : elle lit les pages et les images publiques et écrit des fichiers.
//
//   tsx scripts/image-bank/reecriture/proposer.mjs --lots L0 --plafond-usd 90 \
//     --deja-usd <dépense des runs précédents> --depense <fichier hors dossier> --dossier travail [--parallele 6] [--refaire slug,slug]
//
// `--lots L0` (par défaut) : calibration de 10 fiches, puis la chaîne s'arrête.
// Environnement : ANTHROPIC_API_KEY_COMPTE_B, repli ANTHROPIC_API_KEY_COMPTE_A.

import { join } from "node:path";

import { controlerUnicite } from "../../../src/server/image-bank/reecriture/unicite.ts";

import { Compteur, PlafondAtteint, creerClient, plafondRestant } from "./client-api.mjs";
import { STATUTS_DEFINITIFS, etatNeuf, traiterFiche } from "./chaine.mjs";
import { ecrireJson, enParallele, estLance, lireArguments, lireJson, liste } from "./commun.mjs";
import { groupes, lotsDemandes, repartir } from "./lots.mjs";
import { blocImage, inventorier } from "./pages-publiques.mjs";
import { planifier } from "./roles/pilote.mjs";
import { ecrireTableau, fichierProposition, lirePropositions } from "./tableau.mjs";

/**
 * Contrôle d'ensemble. Les fiches déjà `confirmee` (passées par ce contrôle lors
 * d'un run précédent, donc peut-être appliquées) ne bougent jamais : c'est la
 * NOUVELLE fiche trop proche qui repasse en correction. Les autres sont confirmées.
 */
export function retrograder(etats) {
  const retrogradees = [];
  const validees = etats
    .filter((e) => e.statut === "validee")
    .sort((a, b) => a.slug.localeCompare(b.slug));
  const comparee = (e) => ({ ...e.fiche, slug: e.slug });
  const gardees = validees.filter((e) => e.confirmee).map(comparee);
  for (const etat of validees.filter((e) => !e.confirmee)) {
    const fiche = comparee(etat);
    // Dans les deux sens : une ancienne ne doit pas non plus devenir fautive.
    const ratees = controlerUnicite(fiche, gardees);
    for (const ancienne of gardees) {
      for (const m of controlerUnicite(ancienne, [fiche])) {
        if (m.champ !== "*") ratees.push({ ...m, proche: etat.slug });
      }
    }
    if (ratees.length === 0) {
      gardees.push(fiche);
      etat.confirmee = true;
      continue;
    }
    etat.statut = etat.arbitre ? "refusee" : "en_correction";
    delete etat.avertissements;
    etat.rates = [...new Set(ratees.map((m) => m.critere))];
    etat.retours = ratees.map((m) => ({
      critere: m.critere,
      champ: m.champ,
      raison: `${m.message} : ${m.proche}`,
    }));
    etat.historique = [
      ...(etat.historique ?? []),
      { tour: "ensemble", retours: [...etat.retours] },
    ];
    retrogradees.push(etat);
  }
  return retrogradees;
}

export async function proposer(options) {
  const dossier = options.dossier ?? "travail";
  const lots = lotsDemandes(options.lots);
  const refaire = new Set(liste(options.refaire));
  const compteur = new Compteur(
    plafondRestant(options["plafond-usd"], options["deja-usd"]),
    options.depense ?? join(dossier, "depense.json"),
  );
  const appel = creerClient({
    cles: [process.env.ANTHROPIC_API_KEY_COMPTE_B, process.env.ANTHROPIC_API_KEY_COMPTE_A],
    compteur,
  });

  const inventaire = await inventorier();
  ecrireJson(join(dossier, "inventaire.json"), inventaire);
  const pages = repartir(inventaire.fiches).filter((p) => lots.includes(p.lot));
  console.log(
    `${inventaire.fiches.length} fiches lues (${inventaire.illisibles.length} illisibles), ${pages.length} dans ${lots.join(", ")}. Plafond ${compteur.plafond} $.`,
  );

  const deja = new Map(lirePropositions(dossier).map((e) => [e.slug, e]));
  for (const slug of refaire) deja.delete(slug);
  const acceptees = [...deja.values()]
    .filter((e) => e.statut === "validee")
    .map((e) => ({ ...e.fiche, slug: e.slug }));
  const anglesPris = [...deja.values()].filter((e) => e.fiche).map((e) => e.fiche.angle);
  const sauver = (etat) =>
    ecrireJson(fichierProposition(dossier, etat.lot, etat.slug), { ...etat, cout_usd: undefined });

  let plafondAtteint = false;
  const arreter = (erreur) => {
    if (!(erreur instanceof PlafondAtteint)) return false;
    plafondAtteint = true;
    console.warn(`::warning::${erreur.message}. La chaîne s'arrête proprement.`);
    return true;
  };

  for (const groupe of groupes(pages)) {
    if (plafondAtteint) break;
    const aFaire = groupe.fiches.filter(
      (p) => !STATUTS_DEFINITIFS.includes(deja.get(p.slug)?.statut),
    );
    if (aFaire.length === 0) continue;

    const fichierPlan = join(dossier, "plans", `${groupe.nom}.json`);
    let plan = lireJson(fichierPlan);
    if (!plan) {
      try {
        const images = {};
        await enParallele(groupe.fiches, 4, async (page) => {
          try {
            images[page.slug] = await blocImage(page, { largeur: 640 });
          } catch (erreur) {
            console.warn(`Vignette de ${page.slug} illisible : ${erreur.message}`);
          }
        });
        plan = await planifier({ appel, groupe, images });
        ecrireJson(fichierPlan, plan);
      } catch (erreur) {
        if (arreter(erreur)) break;
        console.warn(`Plan du groupe ${groupe.nom} indisponible : ${erreur.message}`);
        plan = {};
        // Écrit quand même : une reprise ne repaie pas un appel pilote qui échoue.
        ecrireJson(fichierPlan, plan);
      }
    }

    await enParallele(
      aFaire,
      Number(options.parallele) || 6,
      async (page) => {
        const etat = deja.get(page.slug) ?? etatNeuf(page);
        delete etat.erreur;
        if (etat.statut === "erreur") etat.statut = "en_correction";
        try {
          await traiterFiche({
            appel,
            page,
            image: await blocImage(page),
            etat,
            acceptees,
            anglesPris: [...anglesPris],
            consignePilote: plan[page.slug] ?? null,
            sauver,
          });
          anglesPris.push(etat.fiche.angle);
        } catch (erreur) {
          if (!arreter(erreur)) {
            // Coupée = déjà payée, et le resterait : définitif (`--refaire` pour réessayer).
            etat.statut = erreur.coupee ? "refusee" : "erreur";
            etat.erreur = String(erreur.message ?? erreur).slice(0, 300);
          }
          sauver(etat);
        }
        console.log(`${page.lot} ${page.slug} : ${etat.statut} (${etat.tours} tour(s))`);
      },
      () => plafondAtteint,
    );
  }

  const etats = lirePropositions(dossier);
  retrograder(etats);
  for (const etat of etats) sauver(etat);
  const tableau = ecrireTableau(dossier);
  console.log(
    `Terminé : ${tableau.validees} validée(s), ${tableau.refusees} refusée(s), ${tableau.erreurs} erreur(s).`,
  );
  return { tableau, plafondAtteint };
}

if (estLance(import.meta.url)) {
  await proposer(lireArguments());
}
