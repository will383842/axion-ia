// Fiche d'un contenu (lot L5 de F156). La clé est `a-<articleId>`, `j-<jobId>` ou `s-<idSujet>`
// (voir `contrat.ts`) ; toute autre forme, ou un contenu introuvable : 404.
//   a- : article publié, rendu par la page publique 2027 + « Voir sur le site »
//   j- : écrit, à relire : aperçu depuis le job + « Approuver » / « Demander des modifications »
//   s- : sujet prévu, pas encore écrit : sujet, mot-clé, date prévue, « Changer la date » (admin)
// Une seule page <h1> : celle du gabarit (cas a- et j-) ; la fiche la pose elle-même sinon.
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { estSansDate } from "@/features/console-contenus/calendrier-donnees";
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
import { lienCampagne, lienReglage } from "@/features/console-contenus/liens";
import {
  ApercuSite,
  MENTION_VOISINS,
  VoirSurLeSite,
} from "@/features/console-contenus/fiche/ApercuSite";
import {
  BarreDecision,
  VersionsEtHistorique,
} from "@/features/console-contenus/fiche/BarreDecision";
import { lireFiche, type Fiche, type Relance } from "@/features/console-contenus/fiche/lire-fiche";
import { GestesArticle } from "@/features/console-contenus/fiche/GestesArticle";
import { lireGestes } from "@/features/console-contenus/fiche/lire-gestes";
import { DeplacerDate } from "@/features/console-contenus/fiche/DeplacerDate";
import { PointsEnDoute } from "@/features/console-contenus/relire/PointsEnDoute";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import "@/features/console-contenus/fiche/fiche.css";

const MESSAGES_FAIT: Readonly<Record<string, string>> = {
  approuve: "Contenu approuvé : la mise en ligne est lancée.",
  modifications: "Demande envoyée : le contenu sera réécrit puis revient à relire.",
  deplace: "Date changée : le sujet sera écrit à partir de ce jour-là.",
  passage: "Passage corrigé. Relisez, puis approuvez.",
  ecarte: "Fiche écartée : elle ne sera pas publiée.",
  version: "Version d'avant remise. Relisez, puis approuvez.",
  texte: "Article enregistré.",
  remplace: "Passage remplacé.",
  horsGoogle: "Article retiré de Google : il reste lisible sur le site.",
  retire: "Article retiré du site.",
  remis: "Article remis en ligne.",
};

/** La fin de phrase d'un échec : seulement ce qui est vraiment possible. */
function SuiteEchec({
  adminPrefix,
  relance,
  peutEcarter,
}: {
  adminPrefix: string;
  relance: Relance | undefined;
  peutEcarter: boolean;
}) {
  const ecarter = peutEcarter ? " Vous pouvez aussi l'écarter." : "";
  switch (relance?.sorte) {
    case "en-panne":
      return <> Relancez-le depuis « À relire », rubrique « En panne », ou écartez-le.</>;
    case "rythme":
      return (
        <>
          {" "}
          C&apos;est un sujet du plan : il se reprend depuis{" "}
          <a href={lienReglage(adminPrefix, "rythme")}>Réglages, Rythme</a>.{ecarter}
        </>
      );
    case "campagne":
      return (
        <>
          {" "}
          L&apos;échec est ancien : relancez-le{" "}
          <a href={lienCampagne(adminPrefix, relance.campagneId)}>depuis la fiche de sa campagne</a>
          .{ecarter}
        </>
      );
    case "campagne-en-pause":
      return (
        <>
          {" "}
          Sa campagne est en pause :{" "}
          <a href={lienCampagne(adminPrefix, relance.campagneId)}>reprenez-la</a> avant de le
          relancer.{ecarter}
        </>
      );
    default:
      return peutEcarter ? <> Vous pouvez l&apos;écarter.</> : null;
  }
}

/** Pourquoi le contenu n'est pas à relire, et ce qu'on peut encore faire. */
function libelleHorsListe(adminPrefix: string, fiche: Extract<Fiche, { genre: "j" }>): ReactNode {
  const { statutRelecture: statut, statutJob, relance } = fiche;
  const suite = (
    <SuiteEchec adminPrefix={adminPrefix} relance={relance} peutEcarter={statut === "pending"} />
  );
  if (fiche.quarantaine === true || statutJob?.startsWith("quarantined_")) {
    return (
      <>
        Ce contenu est en quarantaine (mis de côté par le contrôle qualité) : il n&apos;est pas
        publié.{suite}
      </>
    );
  }
  if (statut === null) return "Pas encore soumis à relecture";
  if (statut === "needs_edits") return "Réécriture demandée : il revient à relire ensuite";
  if (statut === "approved") return "Approuvé : mise en ligne en cours ou faite";
  if (statut === "rejected") return "Contenu écarté : il ne sera pas publié.";
  if (statut !== "pending") return "Ce contenu n'est plus à relire.";
  if (statutJob === "cancelled") {
    return "Cet article a été annulé (campagne arrêtée ou annulation) : son texte reste lisible, mais il ne peut pas être publié depuis la console. Vous pouvez l'écarter.";
  }
  if (statutJob === "failed") {
    return <>Cet article est en panne : il ne peut pas être publié tel quel.{suite}</>;
  }
  if (statutJob && statutJob !== "needs_review") {
    return "Ce texte est en cours de traitement : attendez qu'il soit terminé, puis revenez.";
  }
  return "Ce contenu n'est plus à relire.";
}

function un(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function Bandeau({ fait, erreur, info }: { fait: string; erreur: string; info?: string }) {
  return (
    <>
      {erreur ? (
        <p className="cc-fiche-erreur" role="alert">
          {erreur.slice(0, 500)}
        </p>
      ) : null}
      {MESSAGES_FAIT[fait] ? (
        <p className="cc-fiche-fait" role="status">
          {info ? info.slice(0, 300) : MESSAGES_FAIT[fait]}
        </p>
      ) : null}
    </>
  );
}

function Titre({ texte, h1 }: { texte: string; h1: boolean }) {
  return h1 ? <h1>{texte}</h1> : <p className="cc-fiche-titre">{texte}</p>;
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
        {/* Titre « sans date » : son jour technique n'est pas une date prévue. */}
        {estSansDate(sujet) ? null : (
          <>
            <dt>Date prévue</dt>
            <dd>
              {dateEnFrancais(sujet.jourCible)}
              {fiche.jourOrigine ? (
                <> (date d&apos;origine : {dateEnFrancais(fiche.jourOrigine)})</>
              ) : null}
            </dd>
          </>
        )}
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
  const info = un(sp.info);
  const deArticle = fiche.genre === "a" || fiche.genre === "r";
  const retour = lienConsole(adminPrefix, deArticle ? "publies" : "relire");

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
                jourActuel={estSansDate(fiche.sujet) ? "" : fiche.sujet.jourCible}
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
  // Gestes d'un article : lus pour les rôles qui écrivent ; panne = « indisponible ».
  let gestes: ReactNode = null;
  if (ecrit && deArticle) {
    const donnees = await lireGestes(lue.id).catch(() => null);
    gestes = donnees ? (
      <GestesArticle
        adminPrefix={adminPrefix}
        cle={cleLue}
        donnees={donnees}
        peutRemplacer={session?.user?.role !== "editor"}
      />
    ) : (
      <p className="cc-fiche-erreur" role="alert">
        Gestes indisponibles pour le moment. Rechargez la page.
      </p>
    );
  }
  if (fiche.genre === "r") {
    return (
      <Cadre adminPrefix={adminPrefix} actif="publies">
        <div className="cc-fiche">
          <div className="cc-tete">
            <h1>{fiche.titre}</h1>
            <span className={`cc-tag ${CLASSE_FAMILLE[fiche.famille]}`}>
              {LIBELLE_FAMILLE[fiche.famille]}
            </span>
            <a className="cc-btn cc-btn-n cc-fiche-cible" href={retour}>
              ← Retour
            </a>
          </div>
          <p className="cc-meta">Retiré du site : il n&apos;y a pas d&apos;aperçu.</p>
          <Bandeau fait={fait} erreur={erreur} info={info} />
          {gestes}
        </div>
      </Cadre>
    );
  }
  const { donneesGabarit2027 } = await import("@/app/[locale]/blog/_v2027/rendu-commun");
  // L'aperçu rend le <h1> de la page publique 2027. Seule une actualité illisible (aperçu absent)
  // n'en a pas : la fiche pose le sien.
  const h1 = fiche.view.isNews && !fiche.actualite;
  const peutDecider = fiche.genre === "j" && ecrit && fiche.aRelire;
  // Corriger, écarter, remettre une version : dès que la relecture attend (quarantaine comprise).
  const peutRetoucher =
    fiche.genre === "j" &&
    ecrit &&
    fiche.statutRelecture === "pending" &&
    fiche.relectureId !== null &&
    fiche.relectureId !== undefined;
  // Encore approuvable : à relire, ou mis de côté (« Publier quand même », super administrateur).
  const corrigeable =
    peutRetoucher &&
    fiche.genre === "j" &&
    (fiche.aRelire || (fiche.quarantaine === true && session?.user?.role === "super_admin"));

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
        <Bandeau fait={fait} erreur={erreur} info={info} />
        {fiche.genre === "a" ? (
          <div className="cc-fiche-actions">
            <VoirSurLeSite lienSite={fiche.lienSite} />
          </div>
        ) : null}
        {fiche.genre === "a" ? gestes : null}
        {fiche.genre === "j" && fiche.aRelire ? (
          <PointsEnDoute
            points={fiche.points ?? []}
            notes={fiche.notes}
            historique={fiche.correctionsALaMain}
          />
        ) : null}
        {fiche.genre === "j" && fiche.nonTraites && fiche.nonTraites.length > 0 ? (
          <div className="cc-carte">
            <h2>Points non traités</h2>
            <p className="cc-meta">À corriger à la main ou à redemander.</p>
            <ul>
              {fiche.nonTraites.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {fiche.genre === "j" && (peutDecider || peutRetoucher) ? (
          <BarreDecision
            adminPrefix={adminPrefix}
            cle={cleLue}
            empreinte={fiche.empreinte}
            adresse={fiche.adresse}
            aRelire={peutDecider}
            enAttente={peutRetoucher}
            corrigeable={corrigeable}
          />
        ) : null}
        {fiche.genre === "j" ? (
          <VersionsEtHistorique
            adminPrefix={adminPrefix}
            cle={cleLue}
            versions={fiche.versions ?? []}
            historique={fiche.historique}
            peutRemettre={corrigeable}
          />
        ) : null}
        {fiche.genre === "j" && !fiche.aRelire ? (
          <p className="cc-meta">{libelleHorsListe(adminPrefix, fiche)}</p>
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
