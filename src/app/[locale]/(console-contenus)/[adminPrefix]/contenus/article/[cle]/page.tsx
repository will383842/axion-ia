// Fiche d'un contenu (lot L5 de F156). La clé est `a-<articleId>`, `j-<jobId>` ou `s-<idSujet>`
// (voir `contrat.ts`) ; toute autre forme, ou un contenu introuvable : 404.
//   a- : article publié, rendu par la page publique 2027 + « Voir sur le site »
//   j- : écrit, à relire : aperçu depuis le job + « Approuver » / « Demander des modifications »
//   s- : sujet prévu, pas encore écrit : sujet, mot-clé, date prévue, « Changer la date » (admin)
// Une seule page <h1> : celle du gabarit (cas a- et j-) ; la fiche la pose elle-même sinon.
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import {
  CLASSE_FAMILLE,
  LIBELLE_FAMILLE,
  cleFiche,
  lienConsole,
  lienFiche,
  lireCleFicheUrl,
} from "@/features/console-contenus/contrat";
import {
  ApercuSite,
  MENTION_VOISINS,
  VoirSurLeSite,
} from "@/features/console-contenus/fiche/ApercuSite";
import {
  approuverDepuisFiche,
  demanderModificationsDepuisFiche,
} from "@/features/console-contenus/fiche/actions";
import { lireFiche, type Fiche } from "@/features/console-contenus/fiche/lire-fiche";
import { DeplacerDate } from "@/features/console-contenus/fiche/DeplacerDate";
import { PointsEnDoute } from "@/features/console-contenus/relire/PointsEnDoute";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import "@/features/console-contenus/fiche/fiche.css";

const MESSAGES_FAIT: Readonly<Record<string, string>> = {
  approuve: "Contenu approuvé : la mise en ligne est lancée.",
  modifications: "Demande envoyée : le contenu sera réécrit puis revient à relire.",
  deplace: "Date changée : le sujet sera écrit à partir de ce jour-là.",
};

function libelleRelecture(statut: string | null): string {
  if (statut === null) return "Pas encore soumis à relecture";
  if (statut === "needs_edits") return "Réécriture demandée : il revient à relire ensuite";
  if (statut === "approved") return "Approuvé : mise en ligne en cours ou faite";
  return "Ce contenu n'est plus à relire.";
}

function libelleHorsListe(statut: string | null, quarantaine: boolean): string {
  return quarantaine
    ? "Ce contenu est en quarantaine (rejet du contrôle qualité) : il n'est pas publié."
    : libelleRelecture(statut);
}

function un(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function Bandeau({ fait, erreur }: { fait: string; erreur: string }) {
  return (
    <>
      {erreur ? (
        <p className="cc-fiche-erreur" role="alert">
          {erreur.slice(0, 500)}
        </p>
      ) : null}
      {MESSAGES_FAIT[fait] ? (
        <p className="cc-fiche-fait" role="status">
          {MESSAGES_FAIT[fait]}
        </p>
      ) : null}
    </>
  );
}

function Titre({ texte, h1 }: { texte: string; h1: boolean }) {
  return h1 ? <h1>{texte}</h1> : <p className="cc-fiche-titre">{texte}</p>;
}

function Actions({
  adminPrefix,
  cle,
  empreinte,
}: {
  adminPrefix: string;
  cle: string;
  empreinte: string | null;
}) {
  return (
    <div className="cc-fiche-actions">
      <form action={approuverDepuisFiche}>
        <input type="hidden" name="adminPrefix" value={adminPrefix} />
        <input type="hidden" name="cle" value={cle} />
        {empreinte ? <input type="hidden" name="empreinteTexte" value={empreinte} /> : null}
        <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Envoi…">
          Approuver
        </SubmitButton>
        <span className="cc-meta">Publie tout de suite sur le site.</span>
      </form>
      <form action={demanderModificationsDepuisFiche}>
        <input type="hidden" name="adminPrefix" value={adminPrefix} />
        <input type="hidden" name="cle" value={cle} />
        <label htmlFor="consigne">Demander des modifications (10 caractères au moins)</label>
        <textarea id="consigne" name="consigne" required minLength={10} maxLength={5000} />
        <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Envoi…">
          Demander des modifications
        </SubmitButton>
      </form>
    </div>
  );
}

function FicheSujet({
  fiche,
  deplacement,
}: {
  fiche: Extract<Fiche, { genre: "s" }>;
  deplacement?: ReactNode;
}) {
  const { sujet, famille } = fiche;
  return (
    <>
      <div className="cc-tete">
        <h1>{sujet.question}</h1>
        <span className={`cc-tag ${CLASSE_FAMILLE[famille]}`}>{LIBELLE_FAMILLE[famille]}</span>
      </div>
      <p className="cc-meta">Sujet prévu, pas encore écrit.</p>
      <dl className="cc-carte">
        <dt>Mot-clé</dt>
        <dd>{sujet.motCle}</dd>
        <dt>Date prévue</dt>
        <dd>
          {dateEnFrancais(sujet.jourCible)}
          {fiche.jourOrigine ? (
            <> (date d&apos;origine : {dateEnFrancais(fiche.jourOrigine)})</>
          ) : null}
        </dd>
        <dt>Famille</dt>
        <dd>{LIBELLE_FAMILLE[famille]}</dd>
        {sujet.angle ? (
          <>
            <dt>Angle</dt>
            <dd>{sujet.angle}</dd>
          </>
        ) : null}
      </dl>
      {deplacement}
    </>
  );
}

const MOIS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/** « 2027-01-05 » → « 5 janvier 2027 » ; une valeur inattendue est rendue telle quelle. */
function dateEnFrancais(jour: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour);
  const mois = m ? MOIS_FR[Number(m[2]) - 1] : undefined;
  return m && mois ? `${Number(m[3])} ${mois} ${m[1]}` : jour;
}

export default async function PageFiche({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string; cle: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminPrefix, cle } = await params;
  const lue = lireCleFicheUrl(cle);
  if (!lue) notFound();
  const cleLue = cleFiche(lue.genre, lue.id);
  const fiche = await lireFiche(lue);
  if (!fiche) notFound();
  const sp = (await searchParams) ?? {};
  const fait = un(sp.fait);
  const erreur = un(sp.erreur);
  const retour = lienConsole(adminPrefix, fiche.genre === "a" ? "publies" : "relire");

  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (fiche.genre === "s") {
    const role = session?.user?.role ?? null;
    return (
      <Cadre adminPrefix={adminPrefix} actif="calendrier">
        <Bandeau fait={fait} erreur={erreur} />
        <FicheSujet
          fiche={fiche}
          deplacement={
            // `=== false` : un sujet dont l'état n'est pas connu n'offre jamais le formulaire.
            fiche.dejaEnfile === false ? (
              <DeplacerDate
                idSujet={fiche.sujet.id}
                jourActuel={fiche.sujet.jourCible}
                retour={lienFiche(adminPrefix, cleLue)}
                aujourdhui={jourParis(new Date())}
                estAdmin={role === "super_admin" || role === "admin"}
                dejaEnfile={false}
                deplaceMaintenant={fait === "deplace"}
                chargeDuJour={fiche.chargeDuJour}
                parJour={fiche.parJour}
              />
            ) : null
          }
        />
      </Cadre>
    );
  }

  const ecrit = peutLancerCampagne(session?.user?.role);
  const { donneesGabarit2027 } = await import("@/app/[locale]/blog/_v2027/rendu-commun");
  // L'aperçu rend le <h1> de la page publique 2027. Seule une actualité illisible (aperçu absent)
  // n'en a pas : la fiche pose le sien.
  const h1 = fiche.view.isNews && !fiche.actualite;
  const peutDecider = fiche.genre === "j" && ecrit && fiche.aRelire;

  return (
    <Cadre adminPrefix={adminPrefix} actif={fiche.genre === "a" ? "publies" : "relire"}>
      <div className="cc-fiche">
        <div className="cc-tete">
          <Titre texte={fiche.titre} h1={h1} />
          <span className={`cc-tag ${CLASSE_FAMILLE[fiche.famille]}`}>
            {LIBELLE_FAMILLE[fiche.famille]}
          </span>
          <a className="cc-btn cc-btn-n cc-fiche-cible" href={retour}>
            ← Retour
          </a>
        </div>
        <Bandeau fait={fait} erreur={erreur} />
        {fiche.genre === "a" ? (
          <div className="cc-fiche-actions">
            <VoirSurLeSite lienSite={fiche.lienSite} />
          </div>
        ) : null}
        {fiche.genre === "j" && fiche.aRelire ? (
          <PointsEnDoute
            points={fiche.points ?? []}
            notes={fiche.notes}
            historique={fiche.historique}
          />
        ) : null}
        {peutDecider && fiche.genre === "j" ? (
          <Actions adminPrefix={adminPrefix} cle={cleLue} empreinte={fiche.empreinte} />
        ) : null}
        {peutDecider &&
        fiche.genre === "j" &&
        fiche.statutRelecture === "pending" &&
        fiche.relectureId ? (
          <p className="cc-meta">
            <a href={`/fr/${adminPrefix}/content-gen/review-queue/${fiche.relectureId}`}>
              Corriger un passage
            </a>{" "}
            (retoucher le texte à la main avant d&apos;approuver)
          </p>
        ) : null}
        {peutDecider && fiche.genre === "j" && fiche.relectureId ? (
          <p className="cc-meta">
            <a href={`/fr/${adminPrefix}/content-gen/review-queue/${fiche.relectureId}`}>
              Écran de relecture complet
            </a>{" "}
            (rejeter, promouvoir, versions précédentes, historique)
          </p>
        ) : null}
        {fiche.genre === "j" && !fiche.aRelire ? (
          <p className="cc-meta">
            {libelleHorsListe(fiche.statutRelecture, fiche.quarantaine === true)}
          </p>
        ) : null}
        {session?.user?.role === "super_admin" &&
        fiche.genre === "j" &&
        (fiche.aRelire || fiche.quarantaine) &&
        fiche.relectureId ? (
          <p className="cc-meta">
            <a href={lienConsole(adminPrefix, "relire", undefined, `fiche-${fiche.relectureId}`)}>
              Publier quand même
            </a>{" "}
            (depuis la liste « À relire », avec les problèmes à lire et un motif)
          </p>
        ) : null}
        <ApercuSite
          view={fiche.view}
          html={fiche.html}
          tocItems={fiche.tocItems}
          chapo={fiche.chapo}
          tldr={fiche.tldr}
          gabarit={fiche.gabarit}
          donnees={await donneesGabarit2027(fiche.gabarit, fiche.view)}
          lienSite={fiche.genre === "a" ? fiche.lienSite : undefined}
          actualite={fiche.actualite}
          guide={fiche.guide}
        />
        {fiche.genre === "j" ? <p className="cc-fiche-voisins">{MENTION_VOISINS}</p> : null}
      </div>
    </Cadre>
  );
}
