/**
 * « Mon compte ». La liste des personnes, l'invitation et le retrait ne sont montrés qu'au Responsable (matrice des
 * rôles, ADR 0086). Lecture seule : toute correction ou demande sur ses données passe par « Nous écrire ».
 */
import type { ReactNode } from "react";

import { ChassisClient } from "./ChassisClient";
import { Bandeau, Etiquette, LienAction } from "./Elements";
import { Feuille } from "./Feuille";
import { Picto } from "./Pictos";
import { LIBELLE_ROLE, ROLES, type CadreEspace, type RoleEspace } from "./types";

/** Ce que chaque rôle voit en V1 (`pieces-visibles.ts`). Inviter et retirer viennent avec le lot L10. */
const DROITS: Readonly<Record<RoleEspace, string>> = {
  responsable: "voit les prestations et tous les documents.",
  facturation: "voit les prestations, les devis, les factures et les conventions.",
  formation_rh: "voit les prestations, les conventions et les certificats de réalisation.",
  lecteur: "voit les prestations.",
};

export interface PersonneEspace {
  readonly cle: string;
  /** Nom, ou adresse e-mail pour une invitation en attente. */
  readonly nom: string;
  readonly initiales: string;
  readonly role: RoleEspace;
  readonly vous?: boolean;
  readonly enAttente?: boolean;
  readonly derniereConnexion?: string;
  /** Adresse qui ouvre la feuille de cette personne. Absente : la ligne se lit, sans se gérer (V1). */
  readonly gererHref?: string;
}

/** La feuille ouverte. Les actions sont des emplacements : le lot L10 y pose ses formulaires. */
export type FeuilleCompte =
  | { readonly genre: "inviter"; readonly contenu: ReactNode }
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
  | { readonly genre: "dernier_responsable" };

export interface CompteProps {
  cadre: CadreEspace;
  /** `null` : la fiche n'en porte pas. */
  adresseEntreprise: string | null;
  profil: { readonly nom: string; readonly email: string };
  /** Absente en V1 (lot L10) : la page montre « Mon rôle ». Ignorée pour les autres rôles que Responsable. */
  personnes?: readonly PersonneEspace[];
  inviterHref?: string;
  /** « Demander un lien » : une autre entreprise s'ouvre par son propre lien. Montré à TOUS, sans rien révéler. */
  demanderLienHref: string;
  confirmation?: { readonly genre: "invitation" | "retrait"; readonly nom: string };
  droitsOuverts?: boolean;
  feuille?: FeuilleCompte;
  /** Emplacements : « Me déconnecter » et « Me déconnecter partout » (lot L4). */
  actionDeconnexion: ReactNode;
  actionDeconnexionPartout: ReactNode;
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="sec">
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
          <Etiquette ton="att" picto="clock">
            Invitation envoyée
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

/** Champs de l'invitation, sans formulaire ni envoi : à poser dans le `<form>` du lot L10. Aucun texte libre. */
export function ChampsInvitation({ erreurEmail }: { erreurEmail?: string }) {
  return (
    <>
      <div className="ch">
        <label htmlFor="ec-prenom">Son prénom</label>
        <input
          id="ec-prenom"
          name="prenom"
          type="text"
          autoComplete="off"
          maxLength={80}
          required
        />
      </div>
      <div className="ch">
        <label htmlFor="ec-nom">Son nom</label>
        <input id="ec-nom" name="nom" type="text" autoComplete="off" maxLength={80} required />
      </div>
      <div className="ch">
        <label htmlFor="ec-email">Son adresse e-mail</label>
        <input
          id="ec-email"
          name="email"
          type="email"
          autoComplete="off"
          maxLength={254}
          required
          {...(erreurEmail ? { "aria-invalid": true, "aria-describedby": "ec-email-erreur" } : {})}
        />
        {erreurEmail ? (
          <p className="msg err" id="ec-email-erreur">
            <Picto nom="alert" />
            <span>{erreurEmail}</span>
          </p>
        ) : null}
      </div>
      <fieldset className="ch rate">
        <legend className="lg">Son rôle</legend>
        <div className="choix">
          {[...ROLES].reverse().map((r) => (
            <label key={r}>
              <input type="radio" name="role" value={r} defaultChecked={r === "lecteur"} />
              <span>{`${LIBELLE_ROLE[r]}\u00a0: ${DROITS[r]}`}</span>
            </label>
          ))}
        </div>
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
          {feuille.contenu}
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
          titre={`Retirer ${feuille.personne.nom} de l’espace\u00a0?`}
          fermerHref={compteHref}
        >
          <p>Son lien cesse de fonctionner tout de suite.</p>
          <p>Ses signatures passées restent valables.</p>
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
              <span>Invitez d’abord un autre responsable.</span>
            </p>
            {garder}
          </div>
        </Feuille>
      );
  }
}

export function Compte({
  cadre,
  adresseEntreprise,
  profil,
  personnes,
  inviterHref,
  demanderLienHref,
  confirmation,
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
          Mon <em>compte</em>
        </h1>
      </header>
      {responsable && confirmation ? (
        <Bandeau
          ton="ok"
          titre={
            confirmation.genre === "invitation"
              ? `Invitation envoyée à ${confirmation.nom}.`
              : `${confirmation.nom} n’a plus accès.`
          }
        />
      ) : null}
      <div className="gcol">
        <div>
          <Section titre={cadre.entreprise}>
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
            <Section titre="Les personnes de l’espace">
              <div className="card card-pers">
                <ul>
                  {personnes.map((p) => (
                    <LignePersonne key={p.cle} personne={p} />
                  ))}
                </ul>
              </div>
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
            <Section titre="Mon rôle">
              <div className="card">
                <Etiquette ton="neu" picto={responsable ? "shield" : "user"}>
                  {LIBELLE_ROLE[cadre.role]}
                </Etiquette>
              </div>
              <QuiPeutQuoi ouvert={droitsOuverts} />
            </Section>
          )}
          <Section titre="Une autre entreprise">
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
          <Section titre="Mon profil">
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
          <Section titre="Mes données">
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
          <Section titre="Mes connexions">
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
