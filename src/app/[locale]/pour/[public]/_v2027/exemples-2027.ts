/**
 * Bouton « Voir l'exemple » de chaque tâche : l'adresse d'une page publiée qui montre vraiment cette tâche (cas
 * concret ou page « ce que l'IA fait »). Une tâche sans exemple fidèle est absente d'ici et n'affiche aucun bouton.
 * `exemples-2027.spec.ts` vérifie que chaque cas est publié ; le sens, lui, se relit à l'œil.
 */
export const EXEMPLES: Readonly<Record<string, string>> = {
  "crm-tenu-a-jour": "/fr/cas-concrets/compte-rendu-de-rendez-vous-dicte-et-classe",
  "devis-a-partir-de-vos-documents": "/fr/cas-concrets/devis-prepare-des-la-demande",
  "dossier-reponse-appel-d-offres": "/fr/cas-concrets/memoire-technique-premiere-version",
  "dossiers-de-subventions": "/fr/cas-concrets/plus-de-dossiers-de-subvention-deposes",
  "plannings-conges-absences": "/fr/cas-concrets/planning-d-equipe-avec-remplacements-proposes",
  "reduire-les-charges": "/fr/cas-concrets/reperez-hausses-et-abonnements-oublies",
  "repondre-aux-adherents": "/fr/cas-concrets/adherents-mieux-servis-questions-suivies",
  "repondre-aux-avis-clients": "/fr/cas-concrets/repondez-aux-avis-en-ligne-avec-calme",
  "repondre-aux-clients-24h-sur-24": "/fr/cas-concrets/assistant-qui-repond-sur-votre-site",
  "repondre-aux-usagers": "/fr/cas-concrets/demandes-des-habitants-suivies-jusqu-au-bout",
  "saisie-comptable-a-la-voix": "/fr/cas-concrets/dictez-vos-depenses-sur-le-moment",
  "saisie-comptable-des-factures": "/fr/cas-concrets/factures-fournisseurs-lues-des-l-arrivee",
  "surveiller-concurrents-et-marche": "/fr/cas-concrets/veille-concurrents-en-cinq-lignes",
  "tableaux-de-bord-sans-excel": "/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
  "videos-a-petit-budget": "/fr/cas-concrets/video-courte-montee-depuis-le-telephone",
};
