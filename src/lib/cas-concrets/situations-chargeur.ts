/**
 * Chargeur des pages de SITUATION. SERVEUR SEULEMENT : le contenu ne part jamais en entier au navigateur.
 *
 * Validation au chargement (une fois par processus) : schéma strict, nom du fichier = adresse, requête principale
 * unique, aucun cas en double dans une page, chaque identifiant de cas présent au catalogue. Un contenu invalide lève.
 *
 * Ajouter une situation = son fichier ici, son image dans `public/images/cas-concrets/situations/`, UNE ligne à `BRUTS`.
 */
import "server-only";

import { CatalogueInvalideError, casParId } from "./chargeur";
import { idsDesCas, schemaSituation, type Situation } from "./situations";

/* eslint-disable @typescript-eslint/no-require-imports */
const BRUTS: Readonly<Record<string, unknown>> = {
  "absences-remplacements-et-interim": require("../../content/cas-concrets/situations/absences-remplacements-et-interim.json"),
  "appels-et-demandes-manques": require("../../content/cas-concrets/situations/appels-et-demandes-manques.json"),
  "association-adherents-et-financements-en-baisse": require("../../content/cas-concrets/situations/association-adherents-et-financements-en-baisse.json"),
  "association-ou-commune-avec-peu-de-bras": require("../../content/cas-concrets/situations/association-ou-commune-avec-peu-de-bras.json"),
  "avancer-l-argent-et-facturer-trop-tard": require("../../content/cas-concrets/situations/avancer-l-argent-et-facturer-trop-tard.json"),
  "beaucoup-de-travail-peu-de-marge": require("../../content/cas-concrets/situations/beaucoup-de-travail-peu-de-marge.json"),
  "chantiers-qui-depassent-le-budget": require("../../content/cas-concrets/situations/chantiers-qui-depassent-le-budget.json"),
  "charges-de-personnel-trop-lourdes": require("../../content/cas-concrets/situations/charges-de-personnel-trop-lourdes.json"),
  "clients-mecontents-retards-et-reclamations": require("../../content/cas-concrets/situations/clients-mecontents-retards-et-reclamations.json"),
  "clients-qui-exigent-des-preuves": require("../../content/cas-concrets/situations/clients-qui-exigent-des-preuves.json"),
  "clients-qui-paient-en-retard": require("../../content/cas-concrets/situations/clients-qui-paient-en-retard.json"),
  "comptes-rendus-et-rapports-le-soir": require("../../content/cas-concrets/situations/comptes-rendus-et-rapports-le-soir.json"),
  "connaitre-ses-chiffres-avant-le-bilan": require("../../content/cas-concrets/situations/connaitre-ses-chiffres-avant-le-bilan.json"),
  "creer-son-entreprise-les-premiers-mois": require("../../content/cas-concrets/situations/creer-son-entreprise-les-premiers-mois.json"),
  "developper-son-entreprise-sans-embaucher": require("../../content/cas-concrets/situations/developper-son-entreprise-sans-embaucher.json"),
  "devis-sans-reponse": require("../../content/cas-concrets/situations/devis-sans-reponse.json"),
  "devis-trop-longs-a-faire": require("../../content/cas-concrets/situations/devis-trop-longs-a-faire.json"),
  "dirigeant-deborde-tout-passe-par-vous": require("../../content/cas-concrets/situations/dirigeant-deborde-tout-passe-par-vous.json"),
  "dossiers-incomplets-pieces-manquantes": require("../../content/cas-concrets/situations/dossiers-incomplets-pieces-manquantes.json"),
  "entreprise-en-difficulte-de-tresorerie": require("../../content/cas-concrets/situations/entreprise-en-difficulte-de-tresorerie.json"),
  "entreprise-invisible-sur-internet": require("../../content/cas-concrets/situations/entreprise-invisible-sur-internet.json"),
  "erreurs-reprises-et-malfacons": require("../../content/cas-concrets/situations/erreurs-reprises-et-malfacons.json"),
  "factures-et-dossiers-rejetes": require("../../content/cas-concrets/situations/factures-et-dossiers-rejetes.json"),
  "faire-revenir-ses-clients": require("../../content/cas-concrets/situations/faire-revenir-ses-clients.json"),
  "fournisseurs-trop-chers": require("../../content/cas-concrets/situations/fournisseurs-trop-chers.json"),
  "frais-generaux-et-abonnements-trop-chers": require("../../content/cas-concrets/situations/frais-generaux-et-abonnements-trop-chers.json"),
  "manque-de-clients-carnet-de-commandes-vide": require("../../content/cas-concrets/situations/manque-de-clients-carnet-de-commandes-vide.json"),
  "messages-clients-sans-reponse": require("../../content/cas-concrets/situations/messages-clients-sans-reponse.json"),
  "ne-plus-rater-une-echeance": require("../../content/cas-concrets/situations/ne-plus-rater-une-echeance.json"),
  "ouvrir-et-piloter-plusieurs-adresses": require("../../content/cas-concrets/situations/ouvrir-et-piloter-plusieurs-adresses.json"),
  "pannes-et-materiel-mal-suivi": require("../../content/cas-concrets/situations/pannes-et-materiel-mal-suivi.json"),
  "perdre-des-clients-sans-comprendre": require("../../content/cas-concrets/situations/perdre-des-clients-sans-comprendre.json"),
  "perte-d-un-gros-client": require("../../content/cas-concrets/situations/perte-d-un-gros-client.json"),
  "pertes-invendus-et-gaspillage": require("../../content/cas-concrets/situations/pertes-invendus-et-gaspillage.json"),
  "piratage-panne-sinistre-ou-absence": require("../../content/cas-concrets/situations/piratage-panne-sinistre-ou-absence.json"),
  "preparer-un-rendez-vous-avec-la-banque": require("../../content/cas-concrets/situations/preparer-un-rendez-vous-avec-la-banque.json"),
  "prix-et-devis-trop-bas": require("../../content/cas-concrets/situations/prix-et-devis-trop-bas.json"),
  "recruter-et-garder-ses-salaries": require("../../content/cas-concrets/situations/recruter-et-garder-ses-salaries.json"),
  "rendez-vous-manques-et-places-vides": require("../../content/cas-concrets/situations/rendez-vous-manques-et-places-vides.json"),
  "repondre-aux-appels-d-offres-sans-y-passer-ses-nuits": require("../../content/cas-concrets/situations/repondre-aux-appels-d-offres-sans-y-passer-ses-nuits.json"),
  "tout-repose-sur-une-seule-personne": require("../../content/cas-concrets/situations/tout-repose-sur-une-seule-personne.json"),
  "tout-ressaisir-plusieurs-fois": require("../../content/cas-concrets/situations/tout-ressaisir-plusieurs-fois.json"),
  "travail-fait-mais-pas-facture": require("../../content/cas-concrets/situations/travail-fait-mais-pas-facture.json"),
  "trop-de-route-et-de-carburant": require("../../content/cas-concrets/situations/trop-de-route-et-de-carburant.json"),
  "trop-de-stock-argent-immobilise": require("../../content/cas-concrets/situations/trop-de-stock-argent-immobilise.json"),
  "trop-de-temps-administratif": require("../../content/cas-concrets/situations/trop-de-temps-administratif.json"),
  "vendre-en-ligne-sans-perdre-sa-marge": require("../../content/cas-concrets/situations/vendre-en-ligne-sans-perdre-sa-marge.json"),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** Valide des contenus bruts (`{ adresse: contenu }`). `existe` : le cas est-il au catalogue ? */
export function validerSituations(
  bruts: Readonly<Record<string, unknown>>,
  existe: (id: string) => boolean,
): ReadonlyArray<Situation> {
  const defauts: string[] = [];
  const situations: Situation[] = [];
  const requetes = new Map<string, string>();
  for (const [nom, brut] of Object.entries(bruts)) {
    const lu = schemaSituation.safeParse(brut);
    if (!lu.success) {
      for (const p of lu.error.issues) defauts.push(`${nom} · ${p.path.join(".")} : ${p.message}`);
      continue;
    }
    const s = lu.data;
    if (s.slug !== nom) defauts.push(`${nom} · le fichier porte l'adresse ${s.slug}`);
    const deja = requetes.get(s.requete_principale);
    if (deja) defauts.push(`${nom} · requête principale déjà prise par ${deja}`);
    requetes.set(s.requete_principale, nom);
    const ids = idsDesCas(s);
    if (new Set(ids).size !== ids.length) defauts.push(`${nom} · un cas figure deux fois`);
    for (const id of new Set([...ids, ...s.cas_lies.map((c) => c.code)]))
      if (!existe(id)) defauts.push(`${nom} · cas absent du catalogue : ${id}`);
    situations.push(s);
  }
  if (defauts.length > 0) throw new CatalogueInvalideError(defauts);
  return situations;
}

let memo: ReadonlyArray<Situation> | null = null;

/** Toutes les situations, OUVERTES OU NON. Pour l'affichage public, passer par `situations-publication.ts`. */
export function toutesLesSituations(): ReadonlyArray<Situation> {
  memo ??= validerSituations(BRUTS, (id) => casParId(id) !== null);
  return memo;
}
