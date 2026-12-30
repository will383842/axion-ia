/**
 * Pastille et « Ce qui se passe ensuite » de la famille « apporteurs » (lot E5, maquette 05).
 *
 * Module PUR. Il LIT le nom d'envoi, le titre du gabarit et la charge posée par l'émetteur ; il ne calcule rien
 * et n'écrit aucun fait que le corps ne dit pas dans la MÊME variante.
 *
 * ── Pastille ────────────────────────────────────────────────────────────────────────────────────────────────
 * Une étiquette neutre de rubrique (« Votre dossier », « Vos commissions »…), posée seulement :
 *   - sur un nom listé ci-dessous (les gabarits adressés à l'apporteur ou au candidat) ;
 *   - quand le gabarit n'a pas posé son propre surtitre (le gabarit prime, voir `habillage`) ;
 *   - quand le titre ne commence pas déjà par ces mots (jamais « Votre dossier » au-dessus de « Votre dossier… »).
 * Jamais sur : `lead-apporteur-*` (« candidature » dans une variante, « demande » dans le tunnel vidéo : décision de
 * Will du 10/10, l'étiquette ne doit pas trancher), `apporteur-invitation-*` (variantes de l'offre), les `garde-*`,
 * `apporteur-challenge-annonce`, `apporteur-demande-avis`, et `entreprise-prise-de-contact-apporteur` (adressé à
 * une entreprise, pas à un apporteur). Aucun libellé ne contient « apporteur d'affaires ».
 *
 * ── Ce qui se passe ensuite ────────────────────────────────────────────────────────────────────────────────
 * SEULEMENT où le corps le dit déjà, mot pour mot dans le sens, dans la variante rendue :
 *   - `apporteur-dossier-recu` (une seule variante) : « Nous vérifions votre dossier ; vous recevrez votre contrat
 *     contresigné par e-mail. Si un élément manque, nous vous le dirons par e-mail. » ;
 *   - `apporteur-apres-echange`, premier envoi (`rappel` absent) ET bouton présent (`demandeUrl` en https, comme le
 *     gabarit) : « un clic suffit : vous recevrez votre contrat, à lire et à signer en ligne. Ce clic ne vous engage
 *     à rien : vous signerez seulement si le contrat vous convient. » (les rappels n'ont pas cette phrase : pas de bloc).
 * Aucune durée, aucune condition, aucun montant n'est ajouté. Les deux corps sont en français quel que soit `locale`.
 */

export interface EtapeApporteurs {
  readonly titre: string;
  readonly detail?: string;
}

export interface EtapesApporteurs {
  readonly titre: string;
  readonly etapes: readonly EtapeApporteurs[];
}

type Payload = Readonly<Record<string, unknown>>;

export const TITRE_ETAPES_APPORTEURS = "Ce qui se passe ensuite";

const RUBRIQUES: Readonly<Record<string, readonly string[]>> = {
  "Votre échange": [
    "apporteur-echange-confirme",
    "apporteur-echange-rappel-j1",
    "apporteur-echange-rappel",
    "apporteur-apres-echange",
    "apporteur-issue-absent",
    "apporteur-issue-retenu",
    "apporteur-issue-non-retenu",
  ],
  "Votre candidature": ["candidature-commercial-confirmee"],
  "Votre dossier": [
    "apporteur-dossier-lien",
    "apporteur-kbis-a-deposer",
    "apporteur-dossier-a-completer",
    "apporteur-pieces-a-renvoyer",
    "apporteur-dossier-refuse",
    "apporteur-dossier-recu",
  ],
  "Votre contrat": [
    "apporteur-contrat-signe",
    "apporteur-avenant-propose",
    "apporteur-avenant-relance",
    "apporteur-avenant-enregistre",
    "apporteur-avenant-appel-enregistre",
    "apporteur-regime-tva",
    "apporteur-manquement",
    "apporteur-resiliation-notifiee",
    "apporteur-resiliation-effective",
  ],
  "Votre espace": ["apporteur-lien-espace", "apporteur-accueil"],
  "Votre compte bancaire": [
    "apporteur-compte-a-confirmer",
    "apporteur-compte-demande-bloquee",
    "apporteur-compte-change",
    "apporteur-compte-refuse",
    "apporteur-compte-expire",
  ],
  // Le gabarit corrige aussi bien l'e-mail que le téléphone : la rubrique reste générale.
  "Vos coordonnées": ["apporteur-coordonnees-corrigees"],
  "Votre adresse e-mail": [
    "apporteur-email-a-confirmer",
    "apporteur-email-alerte-ancienne",
    "apporteur-email-deja-utilisee",
    "apporteur-email-change",
    "apporteur-email-demande-bloquee",
  ],
  "Votre page web": [
    "apporteur-page-invitation",
    "apporteur-page-precisions",
    "apporteur-page-refusee",
    "apporteur-page-en-ligne",
    "apporteur-photo-a-refaire",
    "apporteur-demande-via-page",
    "equipe-questionnaire-invitation",
    "equipe-page-en-ligne",
  ],
  "Vos commissions": [
    "apporteur-releve",
    "apporteur-releve-mensuel",
    "apporteur-virement-fait",
    "apporteur-prime-validee",
    "apporteur-commission-suspension",
    "apporteur-commission-avoir-client",
    "apporteur-non-commissionne",
    "apporteur-vigilance",
    "apporteur-commande-signee",
  ],
  "Vos entreprises": [
    "apporteur-presentation-recue",
    "apporteur-presentation-recue-rendez-vous",
    "apporteur-presentation-refusee",
    "apporteur-presentation-non-retenue",
    "apporteur-examen-appel-non-retenu",
    "apporteur-proposition-ecartee",
    "apporteur-declaration-accuse",
    "apporteur-reservation-j10",
    "apporteur-reservation-terminee",
    "apporteur-file-attente-premier-rang",
    "apporteur-attribution-confirmee",
    "apporteur-commande-non-attribuee",
  ],
};

const RUBRIQUE_PAR_NOM: ReadonlyMap<string, string> = new Map(
  Object.entries(RUBRIQUES).flatMap(([libelle, noms]) =>
    noms.map((n): [string, string] => [n, libelle]),
  ),
);

/** Les noms d'envoi qui portent une pastille (lu par le test : tous doivent être de la famille). */
export const NOMS_AVEC_PASTILLE_APPORTEURS: readonly string[] = [...RUBRIQUE_PAR_NOM.keys()];

const minuscules = (s: string): string => s.trim().toLocaleLowerCase("fr");

/**
 * Libellé de la pastille d'un nom d'envoi, ou `undefined` (le châssis garde alors son surtitre, ou rien).
 * `titre` = le titre du gabarit : si il commence déjà par le libellé, on ne le répète pas.
 */
export function libellePastilleApporteurs(
  nom: string,
  titre: string | undefined,
): string | undefined {
  const libelle = RUBRIQUE_PAR_NOM.get(nom);
  if (libelle === undefined) return undefined;
  if (titre !== undefined && minuscules(titre).startsWith(minuscules(libelle))) return undefined;
  return libelle;
}

/** Une adresse https absolue, comme le gabarit `apporteur-apres-echange` (`urlValide`). */
function urlHttpsValide(v: unknown): boolean {
  if (typeof v !== "string" || v.trim() === "") return false;
  try {
    return new URL(v.trim()).protocol === "https:";
  } catch {
    return false;
  }
}

/** Les trois étapes d'un nom d'envoi, ou `null` quand le corps ne les dit pas dans cette variante. */
export function etapesApporteurs(nom: string, payload: Payload): EtapesApporteurs | null {
  if (nom === "apporteur-dossier-recu") {
    return {
      titre: TITRE_ETAPES_APPORTEURS,
      etapes: [
        { titre: "Nous vérifions votre dossier" },
        { titre: "Si un élément manque", detail: "Nous vous le disons par e-mail." },
        { titre: "Vous recevez votre contrat contresigné", detail: "Il vous arrive par e-mail." },
      ],
    };
  }
  if (nom === "apporteur-apres-echange") {
    // Les rappels (`rappel` 1 ou 2) n'ont pas la phrase du clic ; sans bouton valable, il n'y a pas de clic.
    if (payload["rappel"] !== undefined && payload["rappel"] !== null) return null;
    if (!urlHttpsValide(payload["demandeUrl"])) return null;
    return {
      titre: TITRE_ETAPES_APPORTEURS,
      etapes: [
        { titre: "Vous cliquez sur le bouton", detail: "Un clic suffit." },
        {
          titre: "Vous recevez votre contrat",
          detail: "À lire et à signer en ligne.",
        },
        {
          titre: "Vous signez seulement si le contrat vous convient",
          detail: "Le clic ne vous engage à rien.",
        },
      ],
    };
  }
  return null;
}
