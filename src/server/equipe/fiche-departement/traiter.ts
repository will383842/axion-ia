// Fiche locale par département (LOCAL-2, 2.1) : la tâche du worker.
//
// Ordre strict : interrupteur, état de la fiche, verrou, relecture, réservation du coût, appel, contrôle,
// enregistrement, rafraîchissement. Rien n'est écrit ni appelé tant qu'une étape précédente refuse.
// Aucune donnée de personne : le code du département seul entre et sort. Journal : codes courts.
// Jamais de repli vers une autre voie : la rotation des clés est celle de l'appel (`appel-recherche.ts`).

import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { rechercherFicheDepartement, ErreurRecherche, MODELE_FICHE } from "./appel-recherche";
import { cheminsApresPublication } from "./chemins";
import { controlerFiche, type ContexteControle } from "./controle";
import {
  libererCoutFiche,
  reserverCoutFiche,
  solderCoupureFiche,
  solderCoutFiche,
  type Reservation,
} from "./plafonds";
import { codeValide, type FicheDepartement } from "./schema";
import { enregistrerFiche, lireEtatFiche, type EtatFiche } from "./stockage";
import { JOURS_AVANT_NOUVEL_ESSAI, raisonDeNePasChercher, type IssueFiche } from "./traiter-regles";
import { prendreVerrouFiche, type VerrouFiche } from "./verrou";

export { ESSAIS_MAX, JOURS_AVANT_NOUVEL_ESSAI, raisonDeNePasChercher } from "./traiter-regles";
export type { IssueFiche } from "./traiter-regles";

export interface DependancesTraitement {
  actif?: (() => Promise<boolean>) | undefined;
  lireEtat?: ((code: string) => Promise<EtatFiche | null>) | undefined;
  prendreVerrou?: ((code: string) => Promise<VerrouFiche | null>) | undefined;
  reserver?: ((code: string, maintenant: Date) => Promise<Reservation>) | undefined;
  rechercher?: typeof rechercherFicheDepartement | undefined;
  contexte?:
    | ((code: string) => Promise<Pick<ContexteControle, "nomDepartement" | "villesDuDepartement">>)
    | undefined;
  controler?: typeof controlerFiche | undefined;
  enregistrer?: typeof enregistrerFiche | undefined;
  solder?: typeof solderCoutFiche | undefined;
  solderCoupure?: typeof solderCoupureFiche | undefined;
  liberer?: typeof libererCoutFiche | undefined;
  rafraichir?: ((code: string) => Promise<boolean>) | undefined;
  maintenant?: (() => Date) | undefined;
}

function journal(code: string, issue: string): void {
  console.warn(`[fiche-departement] ${code} : ${issue}`);
}

/** Communes du département connues du site (référentiel), avec le slug de la page ville quand il existe. */
async function contexteParDefaut(
  code: string,
): Promise<Pick<ContexteControle, "nomDepartement" | "villesDuDepartement">> {
  const nom = nomDepartementSansArticle(code) ?? "";
  const communes = await prisma.communeGeo.findMany({
    where: { departement: code },
    select: { nom: true },
    orderBy: { population: "desc" },
    take: 3000,
  });
  let slugs = new Map<string, string>();
  try {
    const villes = await prisma.city.findMany({
      where: { departmentCode: code },
      select: { name: true, slug: true },
      take: 3000,
    });
    slugs = new Map(villes.map((v) => [v.name.toLowerCase(), v.slug]));
  } catch {
    // Le slug est facultatif.
  }
  return {
    nomDepartement: nom,
    villesDuDepartement: communes.map((c) => ({
      nom: c.nom,
      slug: slugs.get(c.nom.toLowerCase()) ?? null,
    })),
  };
}

async function rafraichirParDefaut(code: string): Promise<boolean> {
  const { revaliderCheminsDepuisLeWorker } = await import("@/lib/equipe/revalider-distant");
  return revaliderCheminsDepuisLeWorker(await cheminsApresPublication(code));
}

function ficheVide(
  code: string,
  motifs: string[],
  essais: number,
  maintenant: Date,
): FicheDepartement {
  return {
    version: 1,
    code,
    secteurs: [],
    metiers: [],
    villes: [],
    chiffres: [],
    controle: {
      le: maintenant.toISOString(),
      essais,
      prochainEssaiLe: new Date(
        maintenant.getTime() + JOURS_AVANT_NOUVEL_ESSAI * 86_400_000,
      ).toISOString(),
      motifs: motifs.map((m) => m.slice(0, 80)).slice(0, 50),
    },
  };
}

export async function traiterFicheDepartement(
  code: string,
  deps: DependancesTraitement = {},
): Promise<IssueFiche> {
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  if (!codeValide(code)) return "code_invalide";
  const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.fichesDepartement));
  const lireEtat = deps.lireEtat ?? lireEtatFiche;
  let verrou: VerrouFiche | null = null;
  try {
    // 1. Interrupteur.
    if (!(await actif())) return "eteint";
    // 2. Fiche existante.
    const avant = raisonDeNePasChercher(await lireEtat(code), maintenant);
    if (avant) return avant;
    // 3. Verrou par département, puis relecture de la fiche.
    verrou = await (deps.prendreVerrou ?? prendreVerrouFiche)(code);
    if (!verrou) return "verrou_tenu";
    const etat = await lireEtat(code);
    const apres = raisonDeNePasChercher(etat, maintenant);
    if (apres) return apres === "deja_publiee" ? "deja_publiee_apres_verrou" : apres;
    const essaisFaits = etat?.fiche?.controle.essais ?? 0;

    // 4. Contexte (lecture des communes) AVANT la réservation : une panne de lecture ne laisse rien de réservé.
    const ctxBase = await (deps.contexte ?? contexteParDefaut)(code);

    // 5. Réservation du coût (plafonds : absent = aucune recherche). La clé est choisie par la rotation
    // commune au moment de l'appel ; sans clé utilisable, la réservation est libérée et rien n'est compté.
    const reservation = await (deps.reserver ?? reserverCoutFiche)(code, maintenant);
    // Interrupteur éteint à la relecture sous verrou : même traitement que « plafond absent » (rien d'envoyé).
    if (!reservation.ok) {
      return reservation.motif === "interrupteur_eteint" ? "plafond_absent" : reservation.motif;
    }
    const solder = deps.solder ?? solderCoutFiche;
    const solderCoupure = deps.solderCoupure ?? solderCoupureFiche;
    const liberer = deps.liberer ?? libererCoutFiche;
    const enregistrer = deps.enregistrer ?? enregistrerFiche;
    // `solde` : vrai dès que la réservation a été soldée ou libérée (jamais deux fois).
    let solde = false;
    const ecrireEchec = async (motif: string): Promise<boolean> => {
      try {
        const r = await enregistrer(
          ficheVide(code, [motif], essaisFaits + 1, maintenant),
          "draft",
          maintenant,
        );
        return r.ecrit;
      } catch {
        return false;
      }
    };

    // 5 bis. Essai compté AVANT l'appel payant : brouillon « en cours » (essais + 1, nouvel essai dans 7 jours).
    // Un worker tué pendant l'appel ne permet ainsi jamais plus de ESSAIS_MAX appels payants. Écriture
    // impossible : réservation libérée, aucun appel. Le résultat reprend ce même compteur (jamais + 2).
    if (!(await ecrireEchec("en_cours"))) {
      try {
        await liberer(reservation.id);
      } catch {
        // Rien de plus à tenter.
      }
      journal(code, "ecriture_en_cours_refusee");
      return "ecriture_refusee";
    }
    const restaurer = async (): Promise<void> => {
      try {
        const avantFiche: FicheDepartement = etat?.fiche ?? {
          ...ficheVide(code, [], 0, maintenant),
          controle: { le: maintenant.toISOString(), essais: 0, prochainEssaiLe: null, motifs: [] },
        };
        await enregistrer(avantFiche, "draft", maintenant);
      } catch {
        // Le compteur reste incrémenté : côté prudent.
      }
    };

    try {
      // 6. Appel.
      let resultat;
      try {
        resultat = await (deps.rechercher ?? rechercherFicheDepartement)({
          code,
          nomDepartement: ctxBase.nomDepartement,
          reservation,
        });
      } catch (e) {
        const err = e instanceof ErreurRecherche ? e : null;
        const motif = err?.code ?? "inconnue";
        if (err && !err.facturable) {
          // Inclut « plafond_appel » (borne du tour au-dessus du plafond par appel) : rien d'envoyé, réservation
          // libérée ; la fiche passe au brouillon avec le motif et attend 7 jours (pas de boucle de nouvelles tentatives).
          await liberer(reservation.id);
          solde = true;
          // Aucune clé utilisable : rien n'a été dépensé et ce n'est pas un essai manqué.
          if (motif === "cles_indisponibles") {
            // L'essai compté d'avance est rendu : fiche d'avant restaurée, ou brouillon à zéro essai.
            await restaurer();
            journal(code, "cles_indisponibles");
            return "cles_indisponibles";
          }
        } else if (err?.coupure || !err) {
          await solderCoupure(reservation.id, reservation.reserveUsd, err?.coutAuMoinsUsd);
          solde = true;
        } else {
          await solder(reservation.id, {
            modele: MODELE_FICHE,
            jetonsEntree: err.usage.jetonsEntree,
            jetonsSortie: err.usage.jetonsSortie,
            recherches: err.usage.recherches,
          });
          solde = true;
        }
        // Échec technique : brouillon, un essai de plus, nouvel essai dans 7 jours. Aucune page rafraîchie.
        await enregistrer(
          ficheVide(code, [`appel_${motif}`], essaisFaits + 1, maintenant),
          "draft",
          maintenant,
        );
        journal(code, `erreur_appel ${motif}`);
        return "erreur_appel";
      }
      await solder(reservation.id, {
        modele: MODELE_FICHE,
        jetonsEntree: resultat.usage.jetonsEntree,
        jetonsSortie: resultat.usage.jetonsSortie,
        recherches: resultat.usage.recherches,
      });
      solde = true;

      // 7. Contrôle (la sortie du modèle n'est jamais crue).
      const controle = (deps.controler ?? controlerFiche)(resultat.brut, resultat.pages, {
        code,
        nomDepartement: ctxBase.nomDepartement,
        villesDuDepartement: ctxBase.villesDuDepartement,
        maintenant,
        essais: essaisFaits,
      });
      const essais = essaisFaits + 1;
      const fiche: FicheDepartement = {
        ...controle.fiche,
        controle: {
          ...controle.fiche.controle,
          essais,
          prochainEssaiLe: controle.publiable
            ? null
            : new Date(maintenant.getTime() + JOURS_AVANT_NOUVEL_ESSAI * 86_400_000).toISOString(),
        },
      };

      // 8. Enregistrement.
      const statut = controle.publiable ? "published" : "draft";
      const ecrit = await enregistrer(fiche, statut, maintenant);
      if (!ecrit.ecrit) {
        // L'appel est payé : l'essai est compté et le délai posé, sinon rien n'arrêterait la boucle.
        await ecrireEchec(`ecriture_${ecrit.raison}`);
        journal(code, `ecriture_refusee ${ecrit.raison}`);
        return "ecriture_refusee";
      }
      // 9. Rafraîchissement : seulement après une publication.
      if (statut === "published") {
        try {
          await (deps.rafraichir ?? rafraichirParDefaut)(code);
        } catch {
          journal(code, "rafraichissement_echec");
        }
        journal(code, "publiee");
        return "publiee";
      }
      journal(code, `brouillon ${controle.motifs.slice(0, 5).join(",")}`);
      return "brouillon";
    } catch {
      // Panne après la réservation : l'essai est déjà compté (5 bis) ; la réservation n'est jamais laissée
      // libre si l'appel a pu partir.
      if (!solde) {
        try {
          await solderCoupure(reservation.id, reservation.reserveUsd, undefined);
        } catch {
          // Rien de plus à tenter : la réservation reste au maximum, ce qui est le côté prudent.
        }
      }
      const ecrit = await ecrireEchec("panne_apres_appel");
      journal(code, ecrit ? "panne_apres_appel" : "panne_apres_appel_sans_ecriture");
      return ecrit ? "erreur_appel" : "panne";
    }
  } catch {
    journal(code, "panne");
    return "panne";
  } finally {
    if (verrou) await verrou.liberer();
  }
}
