/** Textes des écrans « espace ressources » v2027 (maquette-espace-ressources). */
export const LIBELLE_FAMILLE: Record<string, string> = {
  formation: "Formations",
  un_a_un: "1-to-1",
  audit: "Audits",
};

export const TEXTES_DOCUMENTS = {
  phrase:
    "Supports, programmes et livrables de vos prestations. Un clic télécharge la dernière version.",
  videTitre: "Rien ici pour l’instant",
  videLigne: "Vos documents apparaissent ici dès que votre prestation les met à disposition.",
} as const;

export const TEXTES_CONNEXION = {
  titre: { avant: "Accéder à ", accent: "mes ressources" },
  phrase: "Un lien reçu par e-mail suffit, sans mot de passe.",
  erreur: "Ce lien de connexion ne fonctionne plus. Demandez-en un nouveau ci-dessous.",
} as const;
