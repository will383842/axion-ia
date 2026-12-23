// Qui saluer dans un e-mail adressé au contact d'un client.
//
// `Client.contactCivilite` / `contactPrenom` / `contactNomFamille` sont la copie du
// contact de facturation ; `contactNom` (« Prénom Nom ») n'est jamais découpé.

/** Les colonnes du client à lire pour écrire à son contact. */
export const SELECT_CONTACT_CLIENT = {
  raisonSociale: true,
  contactNom: true,
  contactEmail: true,
  contactCivilite: true,
  contactPrenom: true,
  contactNomFamille: true,
} as const;

export interface ContactSalue {
  readonly contactCivilite?: string | null;
  readonly contactPrenom?: string | null;
  readonly contactNomFamille?: string | null;
}

/** Champs de charge lus par `salutation` ; un champ vide est omis. */
export function identiteContact(c: ContactSalue): {
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
} {
  return {
    ...(c.contactCivilite ? { civilite: c.contactCivilite } : {}),
    ...(c.contactPrenom ? { prenom: c.contactPrenom } : {}),
    ...(c.contactNomFamille ? { nomFamille: c.contactNomFamille } : {}),
  };
}
