// Fiche d'un contenu (lot L5 de F156). La clé est `a-<articleId>`, `j-<jobId>` ou `s-<idSujet>`
// (voir `contrat.ts`) ; toute autre forme, ou un contenu introuvable : 404.
//   a- : article publié, rendu avec le gabarit du site + « Voir sur le site »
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
  publierQuandMemeDepuisFiche,
} from "@/features/console-contenus/fiche/actions";
import { lireFiche, type Fiche } from "@/features/console-contenus/fiche/lire-fiche";
import { DeplacerDate } from "@/features/console-contenus/fiche/DeplacerDate";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { peutEcrire } from "@/server/auth/habilitations";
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

const MOTIFS_FORME: Readonly<Record<string, string>> = {
  B07: "l'article n'apporte pas assez d'éléments originaux",
  B11: "la page est incomplète dans sa présentation (longueur, titres, description pour Google…)",
  B11c: "la réponse doit venir juste sous le titre",
};

function Actions({
  adminPrefix,
  cle,
  empreinte,
  retenueForme,
}: {
  adminPrefix: string;
  cle: string;
  empreinte: string | null;
  retenueForme?: ReadonlyArray<string>;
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
      {retenueForme ? (
        <details className="cc-menu-plus">
          <summary className="cc-btn cc-btn-n">Publier quand même</summary>
          <form action={publierQuandMemeDepuisFiche}>
            <input type="hidden" name="adminPrefix" value={adminPrefix} />
            <input type="hidden" name="cle" value={cle} />
            {empreinte ? <input type="hidden" name="empreinteTexte" value={empreinte} /> : null}
            <p className="cc-meta">
              La porte qualité retient ce texte pour sa présentation, pas pour un fait ni un prix (
              {retenueForme
                .map((i) => MOTIFS_FORME[i])
                .filter(Boolean)
                .join(" ; ")}
              ). Vous pouvez le publier tel quel : dites pourquoi. Si un fait, une source ou une
              règle de la marque pose aussi problème, la publication sera refusée et le message dira
              ce qui bloque.
            </p>
            <label htmlFor="motif-quand-meme">
              Pourquoi publier tel quel (30 caractères au moins)
            </label>
            <textarea id="motif-quand-meme" name="motif" required minLength={30} maxLength={1000} />
            <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Publication…">
              Publier quand même
            </SubmitButton>
          </form>
        </details>
      ) : null}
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

  const ecrit = peutEcrire(session?.user?.role ?? null);
  // Gabarits éteints : pas de <h1> de gabarit, la fiche pose le sien.
  const h1 = !gabaritsV2Actifs();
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
        {peutDecider && fiche.genre === "j" ? (
          <Actions
            adminPrefix={adminPrefix}
            cle={cleLue}
            empreinte={fiche.empreinte}
            {...(fiche.retenueForme ? { retenueForme: fiche.retenueForme } : {})}
          />
        ) : null}
        {fiche.genre === "j" && !fiche.aRelire ? (
          <p className="cc-meta">{libelleRelecture(fiche.statutRelecture)}</p>
        ) : null}
        <ApercuSite
          view={fiche.view}
          html={fiche.html}
          tocItems={fiche.tocItems}
          chapo={fiche.chapo}
          tldr={fiche.tldr}
          gabarit={fiche.gabarit}
          lienSite={fiche.genre === "a" ? fiche.lienSite : undefined}
        />
        {fiche.genre === "j" ? <p className="cc-fiche-voisins">{MENTION_VOISINS}</p> : null}
      </div>
    </Cadre>
  );
}
