/**
 * « Mon compte ». La liste des personnes, l'invitation et le retrait ne sont montrés qu'au Responsable (matrice des
 * rôles, ADR 0086). Toute correction ou demande sur ses données passe par « Nous écrire ».
 */
import type { ReactNode } from "react";

import { ChassisClient } from "./ChassisClient";
import { Bandeau, Etiquette, LienAction } from "./Elements";
import { Feuille } from "./Feuille";
import { Picto, type NomPicto } from "./Pictos";
import { LIBELLE_ROLE, MAX_AFFICHES, ROLES, type CadreEspace, type RoleEspace } from "./types";

/**
 * Ce que chaque rôle voit en V1 (`pieces-visibles.ts`) et peut faire. « De l’espace » : certaines pièces de session
 * sont remises autrement (`PHRASE_REMIS_AUTREMENT`), un rôle ne les promet donc pas toutes.
 */
const DROITS: Readonly<Record<RoleEspace, string>> = {
  responsable: "voit les prestations et tous les documents de l’espace, invite et retire.",
  facturation:
    "voit les prestations et, parmi les documents de l’espace, les devis, les factures et les conventions.",
  formation_rh:
    "voit les prestations et, parmi les documents de l’espace, les conventions, les certificats de réalisation et les comptes rendus.",
  lecteur: "voit les prestations, sans aucun document.",
};

export interface PersonneEspace {
  readonly cle: string;
  /** Nom, ou adresse e-mail pour une invitation en attente. */
  readonly nom: string;
  readonly initiales: string;
  readonly role: RoleEspace;
  readonly vous?: boolean;
  readonly enAttente?: boolean;
  /** Invitation en attente dont plus aucun lien ne marche : à renvoyer. */
  readonly aRenvoyer?: boolean;
  readonly derniereConnexion?: string;
  /** Adresse qui ouvre la feuille de cette personne. Absente : la ligne se lit, sans se gérer (V1). */
  readonly gererHref?: string;
}

/** La feuille ouverte. Les actions sont des emplacements : la page y pose ses formulaires. */
export type FeuilleCompte =
  | { readonly genre: "inviter"; readonly formulaire: ReactNode }
  | {
      readonly genre: "personne";
      readonly personne: PersonneEspace;
      readonly retirerHref: string;
    }
  | {
      readonly genre: "attente";
      readonly personne: PersonneEspace;
      readonly actionRenvoyer: ReactNode;
      readonly actionAnnuler: ReactNode;
    }
  | {
      readonly genre: "retirer";
      readonly personne: PersonneEspace;
      readonly actionRetirer: ReactNode;
    }
  /** `autreAttendu` : un autre Responsable est invité, mais il n'est encore jamais entré. */
  | { readonly genre: "dernier_responsable"; readonly autreAttendu?: boolean };

/** Une erreur de saisie, reliée à son champ. */
export interface ErreurInvitation {
  readonly champ: "prenom" | "nom" | "email" | "role";
  readonly texte: string;
}

export interface CompteProps {
  cadre: CadreEspace;
  /** `null` : la fiche n'en porte pas. */
  adresseEntreprise: string | null;
  profil: { readonly nom: string; readonly email: string };
  /** Absente : la page montre « Mon rôle ». Ignorée pour les autres rôles que Responsable. */
  personnes?: readonly PersonneEspace[];
  /** La liste s'arrête à `MAX_AFFICHES`. */
  personnesTronquees?: boolean;
  /** La revue annuelle est due : l'emplacement de son bouton. Ignorée pour les autres rôles. */
  actionRevue?: ReactNode;
  inviterHref?: string;
  /** « Demander un lien » : une autre entreprise s'ouvre par son propre lien. Montré à TOUS, sans rien révéler. */
  demanderLienHref: string;
  /** Sans `nom` après un retrait : la personne n'est plus dans la liste. */
  confirmation?: {
    readonly genre: "invitation" | "retrait";
    readonly nom?: string;
    /** L'adresse invitée ne finit pas comme celles de l'entreprise. */
    readonly autreDomaine?: boolean;
  };
  /** Ce qu'un geste a donné, hors confirmation. `ecrire` : propose « Nous écrire ». Au Responsable seulement. */
  avis?: { readonly ton: "ok" | "err" | "neu"; readonly titre: string; readonly ecrire?: boolean };
  droitsOuverts?: boolean;
  feuille?: FeuilleCompte;
  /** Emplacements : « Me déconnecter » et « Me déconnecter partout » (lot L4). */
  actionDeconnexion: ReactNode;
  actionDeconnexionPartout: ReactNode;
}

function Section({
  titre,
  picto,
  teinte = "t-sable",
  children,
}: {
  titre: string;
  picto: NomPicto;
  teinte?: string;
  children: ReactNode;
}) {
  return (
    <section className="sec">
      <span className={`gros ${teinte}`} aria-hidden="true">
        <Picto nom={picto} />
      </span>
      <h2>{titre}</h2>
      {children}
    </section>
  );
}

function LignePersonne({ personne: p }: { personne: PersonneEspace }) {
  const nom = p.vous ? `${p.nom} (vous)` : p.nom;
  const contenu = (
    <>
      <span className={`ini ${p.vous ? "" : "gr"}`} aria-hidden="true">
        {p.enAttente ? <Picto nom="mail" /> : p.initiales}
      </span>
      <span className="grow">
        <b>{nom}</b>
        {p.enAttente ? (
          <Etiquette ton="att" picto={p.aRenvoyer ? "alert" : "clock"}>
            {p.aRenvoyer ? "Invitation à renvoyer" : "Invitation envoyée"}
          </Etiquette>
        ) : (
          <Etiquette ton="neu" picto={p.role === "responsable" ? "shield" : "user"}>
            {LIBELLE_ROLE[p.role]}
          </Etiquette>
        )}
        {!p.enAttente && p.derniereConnexion ? (
          <span className="sub">{`Dernière connexion\u00a0: ${p.derniereConnexion}`}</span>
        ) : null}
        {p.gererHref ? <span className="sr">, gérer</span> : null}
      </span>
      {p.gererHref ? (
        <span className="chev">
          <Picto nom="chev" />
        </span>
      ) : null}
    </>
  );
  return (
    <li>
      {p.gererHref ? (
        <a className="pers" href={p.gererHref}>
          {contenu}
        </a>
      ) : (
        <div className="pers">{contenu}</div>
      )}
    </li>
  );
}

function QuiPeutQuoi({ ouvert }: { ouvert: boolean }) {
  return (
    <details className="det card" open={ouvert}>
      <summary>
        <Picto nom="chev" />
        <span>Qui peut faire quoi&nbsp;?</span>
      </summary>
      <ul>
        {ROLES.map((r) => (
          <li key={r}>
            <b>{LIBELLE_ROLE[r]}</b>
            {`\u00a0: ${DROITS[r]}`}
          </li>
        ))}
      </ul>
    </details>
  );
}

const idErreur = (champ: ErreurInvitation["champ"]) => `ec-${champ}-erreur`;

function MessageErreur({ erreur }: { erreur: ErreurInvitation }) {
  return (
    <p className="msg err" id={idErreur(erreur.champ)} role="alert">
      <Picto nom="alert" />
      <span>{erreur.texte}</span>
    </p>
  );
}

function ChampTexte({
  nom,
  libelle,
  type = "text",
  longueur,
  aide,
  erreur,
}: {
  nom: "prenom" | "nom" | "email";
  libelle: string;
  type?: "text" | "email";
  longueur: number;
  aide?: string;
  erreur: ErreurInvitation | undefined;
}) {
  const enErreur = erreur?.champ === nom ? erreur : undefined;
  const id = `ec-${nom}`;
  const description = enErreur ? idErreur(nom) : aide ? `${id}-aide` : undefined;
  return (
    <div className="ch">
      <label htmlFor={id}>{libelle}</label>
      {aide ? (
        <p className="aide" id={`${id}-aide`}>
          {aide}
        </p>
      ) : null}
      <input
        id={id}
        name={nom}
        type={type}
        autoComplete="off"
        maxLength={longueur}
        required
        {...(description ? { "aria-describedby": description } : {})}
        {...(enErreur ? { "aria-invalid": true, autoFocus: true } : {})}
      />
      {enErreur ? <MessageErreur erreur={enErreur} /> : null}
    </div>
  );
}

/** Champs de l'invitation, sans formulaire ni envoi : à poser dans un `<form>`. Aucun texte libre. */
export function ChampsInvitation({ erreur }: { erreur?: ErreurInvitation }) {
  const erreurRole = erreur?.champ === "role" ? erreur : undefined;
  return (
    <>
      <ChampTexte nom="prenom" libelle="Son prénom" longueur={80} erreur={erreur} />
      <ChampTexte nom="nom" libelle="Son nom" longueur={80} erreur={erreur} />
      <ChampTexte
        nom="email"
        libelle="Son adresse e-mail"
        type="email"
        longueur={254}
        aide="Une adresse partagée ouvre l’espace à tous ceux qui la lisent."
        erreur={erreur}
      />
      <fieldset
        className="ch rate"
        {...(erreurRole ? { "aria-describedby": idErreur("role") } : {})}
      >
        <legend className="lg">Son rôle</legend>
        <div className="choix">
          {[...ROLES].reverse().map((r) => (
            <label key={r}>
              <input type="radio" name="role" value={r} defaultChecked={r === "lecteur"} />
              <span>{`${LIBELLE_ROLE[r]}\u00a0: ${DROITS[r]}`}</span>
            </label>
          ))}
        </div>
        {erreurRole ? <MessageErreur erreur={erreurRole} /> : null}
      </fieldset>
    </>
  );
}

function ContenuFeuille({ feuille, compteHref }: { feuille: FeuilleCompte; compteHref: string }) {
  const garder = <LienAction lien={{ libelle: "Garder", href: compteHref }} large focus />;
  switch (feuille.genre) {
    case "inviter":
      return (
        <Feuille titre="Inviter un collègue" fermerHref={compteHref}>
          {feuille.formulaire}
          <p className="micro">Votre collègue reçoit un lien personnel par e-mail.</p>
        </Feuille>
      );
    case "personne":
      return (
        <Feuille titre={feuille.personne.nom} fermerHref={compteHref}>
          <p className="role-l">
            <Etiquette
              ton="neu"
              picto={feuille.personne.role === "responsable" ? "shield" : "user"}
            >
              {LIBELLE_ROLE[feuille.personne.role]}
            </Etiquette>
          </p>
          <p>{`Ce rôle ${DROITS[feuille.personne.role]}`}</p>
          <div className="fin">
            <LienAction
              lien={{ libelle: "Retirer de l’espace", href: feuille.retirerHref }}
              allure="contour"
              large
            />
          </div>
        </Feuille>
      );
    case "attente":
      return (
        <Feuille titre={feuille.personne.nom} fermerHref={compteHref}>
          <div className="fin">
            {feuille.actionRenvoyer}
            {feuille.actionAnnuler}
          </div>
        </Feuille>
      );
    case "retirer":
      return (
        <Feuille
          titre={
            feuille.personne.vous
              ? "Quitter cet espace\u00a0?"
              : `Retirer ${feuille.personne.nom} de l’espace\u00a0?`
          }
          fermerHref={compteHref}
        >
          <p>{`${feuille.personne.vous ? "Votre" : "Son"} lien cesse de fonctionner tout de suite.`}</p>
          <p>{`${feuille.personne.vous ? "Vos" : "Ses"} signatures passées restent valables.`}</p>
          <div className="fin">
            {garder}
            {feuille.actionRetirer}
          </div>
        </Feuille>
      );
    case "dernier_responsable":
      return (
        <Feuille titre={"Quitter cet espace\u00a0?"} fermerHref={compteHref}>
          <p>Votre lien cesserait de fonctionner tout de suite.</p>
          <p>Vos signatures passées resteraient valables.</p>
          <div className="fin">
            <p className="msg att">
              <Picto nom="alert" />
              <span>
                {feuille.autreAttendu
                  ? "Un autre responsable doit d’abord ouvrir son espace."
                  : "Invitez d’abord un autre responsable."}
              </span>
            </p>
            {garder}
          </div>
        </Feuille>
      );
  }
}

function titreConfirmation({ genre, nom }: NonNullable<CompteProps["confirmation"]>): string {
  if (genre === "invitation") return nom ? `Invitation envoyée à ${nom}.` : "Invitation envoyée.";
  return nom ? `${nom} n’a plus accès.` : "L’accès est retiré.";
}

export function Compte({
  cadre,
  adresseEntreprise,
  profil,
  personnes,
  personnesTronquees = false,
  actionRevue,
  inviterHref,
  demanderLienHref,
  confirmation,
  avis,
  droitsOuverts = false,
  feuille,
  actionDeconnexion,
  actionDeconnexionPartout,
}: CompteProps) {
  const responsable = cadre.role === "responsable";
  const compteHref = cadre.liens.compte;
  const ecrire = cadre.liens.ecrire;
  return (
    <ChassisClient
      cadre={cadre}
      courant="compte"
      {...(responsable && feuille
        ? { feuille: <ContenuFeuille feuille={feuille} compteHref={compteHref} /> }
        : {})}
    >
      <header className="pt">
        <h1>
          Mon <em className="acc">compte</em>
        </h1>
      </header>
      {responsable && confirmation ? (
        <Bandeau ton="ok" titre={titreConfirmation(confirmation)} />
      ) : null}
      {responsable && confirmation?.autreDomaine ? (
        <Bandeau
          ton="neu"
          titre="Cette adresse n’a pas la même fin que celles de votre entreprise."
        >
          <p>Vérifiez que c’est la bonne personne. Sinon, annulez son invitation.</p>
        </Bandeau>
      ) : null}
      {responsable && avis ? (
        <Bandeau ton={avis.ton} titre={avis.titre}>
          {avis.ecrire ? (
            <a className="lnk" href={ecrire}>
              Nous écrire
            </a>
          ) : null}
        </Bandeau>
      ) : null}
      <div className="gcol">
        <div>
          <Section titre={cadre.entreprise} picto="folder" teinte="t-or">
            <div className="card">
              {adresseEntreprise ? <p className="ligne-adr">{adresseEntreprise}</p> : null}
              <p className="suite-l">
                <a className="lnk" href={ecrire}>
                  Signaler une modification
                </a>
              </p>
            </div>
          </Section>
          {responsable && personnes ? (
            <Section titre="Les personnes de l’espace" picto="user" teinte="t-prune">
              {actionRevue ? (
                <Bandeau
                  ton="neu"
                  titre={"Ces personnes doivent-elles toujours avoir accès\u00a0?"}
                >
                  {actionRevue}
                </Bandeau>
              ) : null}
              <div className="card card-pers">
                <ul>
                  {personnes.map((p) => (
                    <LignePersonne key={p.cle} personne={p} />
                  ))}
                </ul>
              </div>
              {personnesTronquees ? (
                <p className="nb">{`Les ${MAX_AFFICHES} premières personnes sont affichées.`}</p>
              ) : null}
              {inviterHref ? (
                <div className="fin">
                  <LienAction
                    lien={{ libelle: "Inviter un collègue", href: inviterHref, picto: "send" }}
                    large
                  />
                </div>
              ) : null}
              <QuiPeutQuoi ouvert={droitsOuverts} />
            </Section>
          ) : (
            <Section titre="Mon rôle" picto="shield" teinte="t-prune">
              <div className="card">
                <Etiquette ton="neu" picto={responsable ? "shield" : "user"}>
                  {LIBELLE_ROLE[cadre.role]}
                </Etiquette>
              </div>
              <QuiPeutQuoi ouvert={droitsOuverts} />
            </Section>
          )}
          <Section titre="Une autre entreprise" picto="link">
            <div className="card">
              <p className="m">
                Vous suivez une autre entreprise&nbsp;?{" "}
                <a className="lnk" href={demanderLienHref}>
                  Demandez un lien.
                </a>
              </p>
            </div>
          </Section>
        </div>
        <div className="col-d fixe">
          <Section titre="Mon profil" picto="user" teinte="t-peche">
            <div className="card">
              <dl className="dl">
                <div>
                  <dt className="sr">Nom</dt>
                  <dd>{profil.nom}</dd>
                </div>
                <div>
                  <dt className="sr">Adresse e-mail</dt>
                  <dd>{profil.email}</dd>
                </div>
              </dl>
              <p className="suite-l">
                <a className="lnk" href={ecrire}>
                  Demander une correction
                </a>
              </p>
            </div>
          </Section>
          <Section titre="Mes données" picto="shield" teinte="t-vert">
            <div className="card">
              <p className="m">
                Pour obtenir une copie de vos données ou demander leur suppression, écrivez à
                l’équipe Axion-IA.com.
              </p>
              <div className="fin">
                <LienAction
                  lien={{ libelle: "Nous écrire", href: ecrire }}
                  allure="contour"
                  large
                />
              </div>
            </div>
          </Section>
          <Section titre="Mes connexions" picto="out">
            <div className="card">
              {actionDeconnexion}
              <div className="suite-l">{actionDeconnexionPartout}</div>
            </div>
          </Section>
        </div>
      </div>
    </ChassisClient>
  );
}
