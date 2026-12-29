/**
 * Tous les états des quatre pages, avec des données fictives (celles des maquettes). Sert aux tests et aux captures.
 */
import type { ReactElement } from "react";

import { Accueil, type AccueilProps } from "@/components/espace-client/v2027/Accueil";
import {
  ChampsInvitation,
  Compte,
  type CompteProps,
  type FeuilleCompte,
  type PersonneEspace,
} from "@/components/espace-client/v2027/Compte";
import {
  DocumentSigne,
  Documents,
  type DocumentsProps,
} from "@/components/espace-client/v2027/Documents";
import { BoutonAction } from "@/components/espace-client/v2027/Elements";
import { EcranChargement, EcranErreur } from "@/components/espace-client/v2027/Etats";
import { Prestation, type PrestationProps } from "@/components/espace-client/v2027/Prestation";
import type { RestitutionSession } from "@/components/espace-client/v2027/Restitution";
import type {
  CadreEspace,
  DocumentClient,
  PrestationResumee,
  RoleEspace,
} from "@/components/espace-client/v2027/types";

export const cadre = (role: RoleEspace = "responsable", aSigner = 0): CadreEspace => ({
  personne: "Prénom N.",
  entreprise: "Entreprise Exemple",
  role,
  liens: {
    accueil: "/exemple/accueil",
    documents: "/exemple/documents",
    compte: "/exemple/compte",
    ecrire: "/fr/contact",
  },
  aSigner,
  quitter: (
    <button type="submit" className="quit" aria-label="Quitter l’espace">
      <svg className="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
      </svg>
      <span>Quitter</span>
    </button>
  ),
});

/* Accueil */

const formation: PrestationResumee = {
  cle: "formation",
  href: "/exemple/prestation",
  type: "formation",
  libelle: "Formations IA",
  numero: "PRJ-EXEMPLE-0001",
  statut: "en_cours",
  etape: { rang: 2, total: 4, nom: "Préparation" },
};
const journee: PrestationResumee = {
  ...formation,
  cle: "journee",
  type: "journee_ia",
  libelle: "La Journée IA",
  numero: "PRJ-EXEMPLE-0002",
  statut: "a_faire",
};
const site: PrestationResumee = {
  ...formation,
  cle: "site",
  type: "site_internet",
  libelle: "Sites web IA",
  numero: "PRJ-EXEMPLE-0003",
  etape: { rang: 3, total: 4, nom: "Construction" },
};
const miseEnPlace: PrestationResumee = {
  ...formation,
  cle: "mise-en-place",
  type: "integration_automatisation",
  libelle: "Mise en place de l’IA",
  numero: "PRJ-EXEMPLE-0004",
  statut: "a_faire",
  etape: { rang: 2, total: 4, nom: "Cadrage" },
};
const audit: PrestationResumee = {
  ...formation,
  cle: "audit",
  type: "audit",
  libelle: "Audit IA",
  numero: "PRJ-EXEMPLE-0005",
  statut: "terminee",
  etape: { rang: 4, total: 4, nom: "Rapport" },
};
const coaching: PrestationResumee = {
  ...audit,
  cle: "coaching",
  type: "coaching",
  libelle: "Coaching IA",
  numero: "PRJ-EXEMPLE-0006",
  etape: { rang: 2, total: 6, nom: "SEANCE-INTERDITE" },
};

const aSignerEtape = (total: number): AccueilProps["prochaineEtape"] => ({
  etat: "a_faire",
  titre: "Signer la convention de formation",
  texte: "Formations IA, N°\u00a0PRJ-EXEMPLE-0001",
  action: { libelle: "Voir le document", href: "/exemple/documents", picto: "doc" },
  autres: { total, href: "/exemple/a-faire" },
});

const dates: AccueilProps["prochainesDates"] = [
  {
    cle: "1",
    vignette: { jour: "18", mois: "janvier" },
    date: "Du 18 au 19 janvier 2027",
    texte: "Formations IA, N°\u00a0SES-EXEMPLE-0001",
  },
  {
    cle: "2",
    vignette: { jour: "25", mois: "janvier" },
    date: "25 janvier 2027",
    texte: "Rencontre avec l’équipe Axion-IA.com",
  },
  {
    cle: "3",
    vignette: { jour: "29", mois: "septembre" },
    date: "Du 29 septembre au 2 octobre 2027",
    texte: "Mise en place de l’IA, N°\u00a0SES-EXEMPLE-0002",
  },
];

const accueil = (p: Partial<AccueilProps>): ReactElement => (
  <Accueil
    cadre={cadre()}
    prenom="Prénom N."
    prochaineEtape={null}
    ouvertes={[]}
    terminees={[]}
    toutesHref="/exemple/prestations"
    offresHref="/fr#offre"
    {...p}
  />
);

/* Prestation */

const convention: DocumentClient = {
  cle: "convention",
  famille: "conventions",
  titre: "Convention de formation",
  titreAvecArticle: "la convention de formation",
  prestation: "Formations IA",
  date: "2 janv. 2027",
  format: "PDF",
  etat: "signee",
  hrefLecture: "/exemple/lire",
  hrefTelechargement: "/exemple/telecharger",
};
const { etat: _etat, ...sansEtat } = convention;
const programme: DocumentClient = {
  ...sansEtat,
  cle: "programme",
  picto: "book",
  titre: "Programme de la formation",
  titreAvecArticle: "le programme de la formation",
};
const devis: DocumentClient = {
  ...convention,
  cle: "devis",
  famille: "devis",
  titre: "Devis DEV-EXEMPLE-0001",
  titreAvecArticle: "le devis DEV-EXEMPLE-0001",
  etat: "signe",
};
const facture: DocumentClient = {
  ...convention,
  cle: "facture",
  famille: "factures",
  titre: "Facture FAC-EXEMPLE-0002",
  titreAvecArticle: "la facture FAC-EXEMPLE-0002",
  date: "4 janv. 2027",
  etat: "a_regler",
};
const rapport: DocumentClient = {
  ...convention,
  cle: "rapport",
  famille: "livrables",
  titre: "Rapport d’audit",
  titreAvecArticle: "le rapport d’audit",
  prestation: "Audit IA",
  date: "15 déc. 2026",
  etat: "nouveau",
};
const { date: _date, ...sansDate } = sansEtat;
const compteRendu: DocumentClient = {
  ...sansDate,
  cle: "compte-rendu",
  famille: "livrables",
  titre: "Compte rendu du 21 janvier 2027",
  titreAvecArticle: "le compte rendu du 21 janvier 2027",
  format: "Word",
};
const attestations: DocumentClient = {
  ...convention,
  cle: "attestations",
  famille: "attestations",
  titre: "Certificat de réalisation",
  titreAvecArticle: "le certificat de réalisation",
  etat: "nouveau",
};

const DATES = "Du 18 au 19 janvier 2027";
const prestationFormation: PrestationProps = {
  cadre: cadre(),
  type: "formation",
  libelle: "Formations IA",
  numero: "PRJ-EXEMPLE-0001",
  statut: "en_cours",
  etapes: [
    { nom: "Accord", etat: "faite", texte: "Convention signée le 4 janvier 2027" },
    { nom: "Préparation", etat: "en_cours", aFaire: true },
    { nom: "Formation", etat: "a_venir", texte: DATES },
    { nom: "Certificats de réalisation", etat: "a_venir" },
  ],
  tache: {
    titre: "Envoyer la liste des participants",
    texte: "Nous leur envoyons ensuite leur convocation.",
    action: { libelle: "Nous écrire", href: "/fr/contact", picto: "mail" },
  },
  ensuite: [
    "Chaque participant reçoit son accès à l’espace stagiaire.",
    "Après la formation, les certificats de réalisation arrivent dans vos documents.",
  ],
  contact: { nom: "Prénom N.", initiales: "PN" },
  documents: [convention, programme],
};
const { tache: _tache, ...sansTache } = prestationFormation;

export const sessionRealisee = (p: Partial<RestitutionSession> = {}): RestitutionSession => ({
  cle: "s1",
  dates: DATES,
  presence: "Formation réalisée",
  tauxPresence: { effectif: 7, valeur: 87 },
  satisfactionSur5: { effectif: 7, valeur: 4.3 },
  ...p,
});

export const formationTerminee = (p: Partial<PrestationProps> = {}): ReactElement => (
  <Prestation
    {...sansTache}
    statut="terminee"
    etapes={[
      { nom: "Accord", etat: "faite", texte: "Convention signée le 4 janvier 2027" },
      { nom: "Préparation", etat: "faite", texte: "Liste confirmée le 8 janvier 2027" },
      { nom: "Formation", etat: "faite", texte: DATES },
      { nom: "Certificats de réalisation", etat: "faite", texte: "Remis le 20 janvier 2027" },
    ]}
    documentsFinaux={[attestations, facture]}
    restitutions={[sessionRealisee()]}
    {...p}
  />
);

/* Documents */

const familles = (["devis", "conventions", "factures", "attestations", "livrables"] as const).map(
  (famille) => ({ famille, href: `/exemple/documents?famille=${famille}` }),
);
const documents = (p: Partial<DocumentsProps>): ReactElement => (
  <Documents
    cadre={cadre()}
    documents={[facture, devis, convention, programme, rapport]}
    familles={familles}
    filtre={null}
    ressources={{ libelle: "Ressources réservées aux clients", href: "/fr/espace-ressources" }}
    {...p}
  />
);
const aSigner: DocumentsProps["aSigner"] = [
  {
    cle: "convention",
    titre: "Convention de formation",
    prestation: "Formations IA",
    lienEnvoye: true,
    actionRenvoi: (
      <BoutonAction picto="send" large>
        Renvoyer le lien
      </BoutonAction>
    ),
  },
];
const conventionASigner: DocumentClient = { ...convention, etat: "a_signer" };

/* Compte */

const vous: PersonneEspace = {
  cle: "1",
  nom: "Prénom N.",
  initiales: "PN",
  role: "responsable",
  vous: true,
  derniereConnexion: "aujourd’hui",
  gererHref: "/exemple/compte?feuille=1",
};
const collegue: PersonneEspace = {
  cle: "2",
  nom: "Prénom2 N.",
  initiales: "P2",
  role: "formation_rh",
  derniereConnexion: "4 janvier 2027",
  gererHref: "/exemple/compte?feuille=2",
};
const invite: PersonneEspace = {
  cle: "3",
  nom: "prenom3@example.org",
  initiales: "P3",
  role: "lecteur",
  enAttente: true,
  gererHref: "/exemple/compte?feuille=3",
};
const compte = (p: Partial<CompteProps>): ReactElement => (
  <Compte
    cadre={cadre()}
    adresseEntreprise="1 rue de l’Exemple, 00000 Ville"
    profil={{ nom: "Prénom Nom", email: "prenom.nom@example.org" }}
    personnes={[vous, collegue, invite]}
    inviterHref="/exemple/compte?feuille=inviter"
    demanderLienHref="/exemple/demander"
    actionDeconnexion={
      <BoutonAction allure="contour" large>
        Me déconnecter
      </BoutonAction>
    }
    actionDeconnexionPartout={<BoutonAction allure="texte">Me déconnecter partout</BoutonAction>}
    {...p}
  />
);
const { gererHref: _gerer, ...vousSansGestion } = vous;
/** Ce que la page de V1 rend : ni liste des personnes, ni invitation. */
const compteV1 = (role: RoleEspace): ReactElement => (
  <Compte
    cadre={cadre(role)}
    adresseEntreprise={null}
    profil={{ nom: "Prénom Nom", email: "prenom.nom@example.org" }}
    demanderLienHref="/exemple/demander"
    actionDeconnexion={<BoutonAction allure="contour">Me déconnecter</BoutonAction>}
    actionDeconnexionPartout={<BoutonAction allure="texte">Partout</BoutonAction>}
  />
);
const feuilleInviter = (erreurEmail?: string): FeuilleCompte => ({
  genre: "inviter",
  formulaire: (
    <>
      <ChampsInvitation
        {...(erreurEmail ? { erreur: { champ: "email" as const, texte: erreurEmail } } : {})}
      />
      <div className="fin">
        <BoutonAction large>Envoyer l’invitation</BoutonAction>
      </div>
    </>
  ),
});

/** Clé = `<page>-<état>`, comme les captures des maquettes. */
export const ETATS: Readonly<Record<string, ReactElement>> = {
  "accueil-signature": accueil({
    cadre: { ...cadre("responsable", 1), prestations: [formation, journee, site] },
    prochaineEtape: aSignerEtape(2),
    ouvertes: [formation, journee, site],
    terminees: [audit],
  }),
  "accueil-dates": accueil({
    cadre: cadre("responsable", 1),
    prochaineEtape: aSignerEtape(2),
    prochainesDates: dates,
    ouvertes: [formation, journee],
  }),
  "accueil-dates-sans-etape": accueil({ prochainesDates: dates, ouvertes: [formation] }),
  "accueil-dates-sans-prestation": accueil({ prochainesDates: dates.slice(1, 2) }),
  "accueil-a-jour": accueil({
    prochaineEtape: {
      etat: "a_jour",
      titre: "Formation du 18 au 19 janvier 2027",
      texte: "Tout est prêt de votre côté.",
    },
    ouvertes: [formation, site],
    terminees: [audit],
  }),
  "accueil-nombreuses": accueil({
    cadre: cadre("responsable", 1),
    prochaineEtape: aSignerEtape(3),
    ouvertes: [formation, journee, miseEnPlace, site, { ...site, cle: "site-2" }],
    terminees: [audit],
  }),
  "accueil-toutes": accueil({
    toutes: true,
    prochaineEtape: { etat: "a_venir", titre: "Du 18 au 19 janvier 2027", texte: "Formations IA" },
    ouvertes: [formation, journee, miseEnPlace, site, { ...site, cle: "site-2" }],
  }),
  "accueil-tronque": accueil({
    tronque: true,
    ouvertes: [{ ...formation, numero: "" }, journee, miseEnPlace, site, { ...site, cle: "s" }],
    terminees: [audit],
  }),
  "accueil-terminees": accueil({
    prochaineEtape: {
      etat: "a_jour",
      titre: "Tout est à jour.",
      texte: "Vos documents finaux sont dans Documents.",
    },
    terminees: [audit, coaching],
  }),
  "accueil-sans-prestation": accueil({}),
  "accueil-chargement": <EcranChargement cadre={cadre()} courant="accueil" />,
  "accueil-erreur": (
    <EcranErreur cadre={cadre()} courant="accueil" reessayerHref="/exemple/accueil" />
  ),
  "prestation-formation": <Prestation {...prestationFormation} />,
  "prestation-formation-chez-nous": (
    <Prestation
      {...sansTache}
      etapes={prestationFormation.etapes.map((e) =>
        e.etat === "en_cours"
          ? { nom: e.nom, etat: e.etat, texte: "Nous préparons cette étape." }
          : e,
      )}
    />
  ),
  "prestation-formation-terminee": formationTerminee(),
  "prestation-formation-sous-seuil": formationTerminee({
    restitutions: [
      sessionRealisee({
        tauxPresence: { effectif: 4, valeur: 62 },
        satisfactionSur5: { effectif: 4, valeur: 2.75 },
      }),
    ],
  }),
  "prestation-formation-deux-sessions": formationTerminee({
    restitutions: [
      sessionRealisee({ tauxPresence: { effectif: 9, valeur: 95 } }),
      sessionRealisee({
        cle: "s2",
        dates: "Du 8 au 9 février 2027",
        tauxPresence: null,
        satisfactionSur5: null,
      }),
    ],
  }),
  "prestation-compte-rendu": <Prestation {...prestationFormation} documents={[compteRendu]} />,
  "prestation-comptes-rendus-finaux": formationTerminee({
    documentsFinaux: [compteRendu],
    documents: [],
  }),
  "prestation-journee": (
    <Prestation
      {...prestationFormation}
      type="journee_ia"
      libelle="La Journée IA"
      numero="PRJ-EXEMPLE-0002"
      etapes={[
        { nom: "Accord", etat: "faite", texte: "Devis signé le 4 janvier 2027" },
        { nom: "Préparation", etat: "en_cours", aFaire: true },
        {
          nom: "La journée",
          etat: "a_venir",
          texte:
            "Le matin, l’audit de vos tâches. L’après-midi, la formation de vos équipes. Le soir, le point final.",
        },
        { nom: "Rapport", etat: "a_venir", texte: "Votre rapport chiffré." },
      ]}
      tache={{
        titre: "Indiquer les personnes présentes",
        action: { libelle: "Nous écrire", href: "/fr/contact", picto: "mail" },
      }}
      ensuite={["Après la journée, votre rapport arrive dans vos documents."]}
      documents={[
        {
          ...devis,
          titre: "Devis de la Journée IA",
          titreAvecArticle: "le devis de la Journée IA",
        },
      ]}
    />
  ),
  "prestation-sites": (
    <Prestation
      {...prestationFormation}
      type="site_internet"
      libelle="Sites web IA"
      numero="PRJ-EXEMPLE-0003"
      etapes={[
        { nom: "Accord", etat: "faite", texte: "Devis signé le 4 janvier 2027" },
        { nom: "Contenus", etat: "en_cours", aFaire: true },
        { nom: "Construction", etat: "a_venir" },
        { nom: "Mise en ligne", etat: "a_venir" },
      ]}
      tache={{
        titre: "Envoyer vos textes et vos images",
        texte: "Nous vous indiquons comment les transmettre.",
        action: { libelle: "Nous écrire", href: "/fr/contact", picto: "mail" },
      }}
      ensuite={[
        "Nous construisons le site à partir de vos contenus.",
        "Vous validez la maquette avant la mise en ligne.",
      ]}
      documents={[
        { ...devis, titre: "Devis du site web", titreAvecArticle: "le devis du site web" },
      ]}
    />
  ),
  "prestation-v1": (
    <Prestation
      cadre={cadre()}
      type="formation"
      libelle="Formations IA"
      numero=""
      statut="en_cours"
      etapes={[]}
      documents={[]}
      tronque
    />
  ),
  "prestation-coaching": (
    <Prestation
      {...sansTache}
      type="coaching"
      libelle="Coaching IA"
      numero="PRJ-EXEMPLE-0006"
      etapes={[{ nom: "SEANCE-INTERDITE", etat: "en_cours" }]}
      ensuite={["Vos factures arrivent dans vos documents."]}
      documents={[devis]}
    />
  ),
  "documents-a-signer": documents({
    cadre: cadre("responsable", 1),
    aSigner,
    documents: [facture, devis, conventionASigner, programme, rapport],
  }),
  "documents-rien-a-signer": documents({}),
  "documents-livrables": documents({
    documents: [compteRendu, { ...compteRendu, cle: "cr-2", format: "PDF" }],
    filtre: "livrables",
  }),
  "documents-formation-rh": documents({
    cadre: cadre("formation_rh", 1),
    aSigner,
    documents: [conventionASigner, programme, rapport],
    familles: familles.filter((f) => f.famille !== "devis" && f.famille !== "factures"),
  }),
  "documents-tronque": documents({ tronque: true }),
  "documents-tronque-filtre-vide": documents({
    tronque: true,
    documents: [],
    filtre: "factures",
  }),
  "documents-sans-lien": documents({
    cadre: cadre("responsable", 1),
    aSigner: [{ cle: "c", titre: "Convention de formation", lienEnvoye: false }],
    documents: [conventionASigner],
  }),
  "documents-lecteur": documents({ cadre: cadre("lecteur"), documents: [], familles: [] }),
  "documents-filtre-vide": documents({ documents: [], filtre: "factures" }),
  "documents-aucun-document": documents({ documents: [], aucunDocument: true }),
  "documents-contact-parti": documents({
    contactParti: "Prénom2 N.",
    documents: [
      { ...devis, signature: "Signé par Prénom2 N. le 4 janvier 2027" },
      facture,
      programme,
    ],
  }),
  "documents-echec": documents({
    echecTelechargement: { reessayerHref: "/exemple/telecharger" },
    documents: [facture, devis, programme],
  }),
  "documents-pieces-particulieres": documents({
    documents: [
      { ...devis, remplaceePar: "DEV-EXEMPLE-0003" },
      {
        cle: "opco",
        famille: "factures",
        titre: "Facture FAC-EXEMPLE-0004",
        titreAvecArticle: "la facture FAC-EXEMPLE-0004",
        prestation: "Formations IA",
        date: "4 janv. 2027",
        format: "PDF",
        etat: "facture_opco",
      },
    ],
  }),
  "documents-signe": (
    <DocumentSigne cadre={cadre()} texte="Votre convention signée est dans vos documents." />
  ),
  "compte-responsable": compte({}),
  "compte-v1": compteV1("responsable"),
  "compte-lecture-seule": compte({ personnes: [vousSansGestion] }),
  "compte-lecteur": compte({ cadre: cadre("lecteur") }),
  "compte-qui-peut": compte({ droitsOuverts: true }),
  "compte-inviter": compte({ feuille: feuilleInviter() }),
  "compte-inviter-erreur": compte({
    feuille: feuilleInviter("Choisissez une adresse personnelle pour un responsable."),
  }),
  "compte-invitation-envoyee": compte({
    confirmation: { genre: "invitation", nom: "prenom3@example.org" },
  }),
  "compte-personne": compte({
    feuille: { genre: "personne", personne: collegue, retirerHref: "/exemple/compte?retirer=2" },
  }),
  "compte-attente": compte({
    feuille: {
      genre: "attente",
      personne: invite,
      actionRenvoyer: (
        <BoutonAction allure="contour" large>
          Renvoyer l’invitation
        </BoutonAction>
      ),
      actionAnnuler: (
        <BoutonAction allure="contour" large>
          Annuler l’invitation
        </BoutonAction>
      ),
    },
  }),
  "compte-retirer": compte({
    feuille: {
      genre: "retirer",
      personne: collegue,
      actionRetirer: (
        <BoutonAction allure="contour" large>
          Retirer
        </BoutonAction>
      ),
    },
  }),
  "compte-contact-parti": compte({
    personnes: [vous, invite],
    confirmation: { genre: "retrait" },
  }),
  "compte-a-renvoyer": compte({
    personnes: [vous, { ...invite, aRenvoyer: true }],
    avis: { ton: "err", titre: "L’invitation n’a pas pu partir.", ecrire: true },
  }),
  "compte-revue": compte({ actionRevue: <BoutonAction>La liste est à jour</BoutonAction> }),
  "compte-partir": compte({
    feuille: {
      genre: "retirer",
      personne: vous,
      actionRetirer: (
        <BoutonAction allure="contour" large>
          Quitter cet espace
        </BoutonAction>
      ),
    },
  }),
  "compte-dernier": compte({ feuille: { genre: "dernier_responsable" } }),
};
