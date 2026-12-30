// Une ligne de site : état, contrôle en ligne, dernière réponse, liens, détails repliés.

import { AdminBadge, AdminButton } from "@/components/admin/ui";
import { Carte, Couples } from "@/components/admin/ui/console";
import type { ContenuBacklinks, SiteBacklinks } from "@/server/backlinks/schema";
import { contenusDe, estEnLigne, possibleDe, type Genre } from "./contenus";
import { caseDe } from "./filtrer";
import {
  adresseFiche,
  ecrireDate,
  ecrireJour,
  estAdresseWeb,
  etatControle,
  gesteDe,
  motEcheance,
} from "./gestes";
import {
  accorder,
  accorderAlerte,
  ditContenus,
  ditNombres,
  LIBELLE_CASE,
  LIBELLE_GENRE,
  PASTILLE_ALERTE,
  PASTILLE_CASE,
  PASTILLE_POSSIBLE,
  phraseReponse,
} from "./mots";

/**
 * Lien sortant, rendu seulement pour une adresse http ou https. `suite` complète le nom lu par les
 * lecteurs d'écran (le site concerné).
 */
export function LienExterne({
  href,
  suite,
  bouton,
  children,
}: {
  href: string | null;
  suite?: string;
  bouton?: boolean;
  children: React.ReactNode;
}) {
  if (!estAdresseWeb(href)) return null;
  const corps = (
    <>
      {children}
      <span className="sr-only">{`${suite ? ` ${suite}` : ""} (nouvel onglet)`}</span>
    </>
  );
  return bouton ? (
    <AdminButton variant="secondary" block href={href} target="_blank" rel="noopener noreferrer">
      {corps}
    </AdminButton>
  ) : (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="admin-link inline-flex min-h-[44px] items-center text-[15px]"
    >
      {corps}
    </a>
  );
}

// La peau « dossier » met les pastilles à 13 px : jamais sous 14 px sur cet écran.
const PASTILLE_LISIBLE = "text-[14px]!";

const PETIT_TITRE = "text-[14px] font-semibold text-[color:var(--cd-doux)]";

function Contenu({ contenu, nom }: { contenu: ContenuBacklinks; nom: string }) {
  const date = contenu.date
    ? ecrireDate(contenu.date)
    : contenu.datePrevue
      ? `prévu le ${ecrireDate(contenu.datePrevue)}`
      : null;
  return (
    <li className="flex flex-wrap items-center gap-x-4 [overflow-wrap:anywhere]">
      <span className="font-semibold">{contenu.titre}</span>
      <span className="doux">{[contenu.type, contenu.etat, date].filter(Boolean).join(" · ")}</span>
      <LienExterne href={contenu.url} suite={`${contenu.titre}, ${nom}`}>
        Voir
      </LienExterne>
    </li>
  );
}

const LIENS_VISIBLES = 3;

function LiensContenus({ contenus, nom }: { contenus: ContenuBacklinks[]; nom: string }) {
  return (
    <ul>
      {contenus.map((contenu, i) => (
        <li key={i}>
          <LienExterne href={contenu.url} suite={`sur ${nom}`}>
            {contenu.titre}
          </LienExterne>
          {estAdresseWeb(contenu.url) ? (
            estEnLigne(contenu) ? null : (
              <span className="doux"> · programmé</span>
            )
          ) : (
            <p className="py-1 text-[15px]">
              {contenu.titre}
              <span className="doux">
                {estEnLigne(contenu) ? " · pas de lien direct" : " · programmé"}
              </span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Peut-on en mettre, combien y sont, et le lien direct de chacun. */
function BlocGenre({ site, genre }: { site: SiteBacklinks; genre: Genre }) {
  const { libelle, ...pastille } = PASTILLE_POSSIBLE[possibleDe(site, genre)];
  const contenus = contenusDe(site, genre);
  const enLigne = contenus.filter(estEnLigne).length;
  const suite = contenus.slice(LIENS_VISIBLES);
  return (
    <section
      aria-label={`${LIBELLE_GENRE[genre]} sur ${site.nom}`}
      className="flex min-w-0 flex-col gap-1"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[15px] font-semibold">{LIBELLE_GENRE[genre]}</h4>
        <AdminBadge {...pastille} plein compact={false} className={PASTILLE_LISIBLE}>
          {libelle}
        </AdminBadge>
      </div>
      <p className="doux">{ditContenus(enLigne, contenus.length - enLigne)}</p>
      {contenus.length > 0 ? (
        <LiensContenus contenus={contenus.slice(0, LIENS_VISIBLES)} nom={site.nom} />
      ) : null}
      {suite.length > 0 ? (
        <details>
          <summary className="py-[11px] text-[15px] leading-[22px] font-semibold">
            {accorder(suite.length, "Voir l'autre", `Voir les ${suite.length} autres`)}
          </summary>
          <LiensContenus contenus={suite} nom={site.nom} />
        </details>
      ) : null}
    </section>
  );
}

function Details({ site, aujourdHui }: { site: SiteBacklinks; aujourdHui: string }) {
  const geste = gesteDe(site);
  const couples = [
    ["Type de lien", site.typeLien],
    ["Limites", site.limites],
    ["Dernier contenu", site.dernier && ecrireDate(site.dernier)],
    ["Prochain contenu", site.prochain && ecrireDate(site.prochain)],
  ].filter((ligne): ligne is [string, string] => Boolean(ligne[1]));

  return (
    <details className="mt-3 border-t border-[color:var(--cd-trait)]">
      <summary className="py-[11px] text-[15px] leading-[22px] font-semibold">
        Détails et contenus
      </summary>
      <div className="flex flex-col gap-3 text-[15px] [overflow-wrap:anywhere]">
        {geste ? (
          <p>
            <span className="font-semibold">Prochain geste : </span>
            {`${geste.phrase} · ${motEcheance(geste.echeance, aujourdHui)}`}
          </p>
        ) : null}
        {site.alertes.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {site.alertes.map((alerte, i) => {
              const { libelle, ...pastille } = PASTILLE_ALERTE[alerte.niveau];
              return (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  <AdminBadge {...pastille} plein compact={false} className={PASTILLE_LISIBLE}>
                    {libelle}
                  </AdminBadge>
                  <span>{accorderAlerte(alerte.texte)}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {couples.length > 0 ? <Couples couples={couples} /> : null}
        <p>
          <LienExterne href={site.url} suite={`de ${site.nom}`}>
            Ouvrir le site
          </LienExterne>
        </p>
        {site.contenus.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {site.contenus.map((contenu, i) => (
              <Contenu key={i} contenu={contenu} nom={site.nom} />
            ))}
          </ul>
        ) : (
          <p className="doux">Aucun contenu.</p>
        )}
      </div>
    </details>
  );
}

export function FicheSite({ site, aujourdHui }: { site: SiteBacklinks; aujourdHui: string }) {
  const caseSite = caseDe(site);
  const controle = etatControle(site.pilotage?.controle ?? null, aujourdHui);
  const reponse = site.pilotage?.reponse ?? null;
  const fiche = adresseFiche(site);
  const liens = estAdresseWeb(fiche) || estAdresseWeb(site.compte);

  return (
    <Carte comme="li" className="[overflow-wrap:anywhere]">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-start">
        <div className="flex flex-col items-start gap-1">
          <h3 className="text-[17px] leading-tight font-bold">{site.nom}</h3>
          {site.famille ? <p className="doux">{site.famille}</p> : null}
          <AdminBadge
            {...PASTILLE_CASE[caseSite]}
            plein
            compact={false}
            className={PASTILLE_LISIBLE}
          >
            {LIBELLE_CASE[caseSite]}
          </AdminBadge>
          <p className="doux">{ditNombres(site.nb)}</p>
        </div>
        {/* Deux blocs côte à côte dès 480 px ; au PC, chacun sa colonne. */}
        <div className="grid gap-4 min-[480px]:grid-cols-2 lg:contents">
          <div className="flex flex-col items-start gap-1">
            <p className={PETIT_TITRE}>En ligne ?</p>
            <AdminBadge
              tone={controle.tone}
              forme={controle.forme}
              plein
              compact={false}
              className={PASTILLE_LISIBLE}
            >
              {controle.mot}
            </AdminBadge>
            {controle.le ? <p className="doux">{`Vu le ${ecrireJour(controle.le)}`}</p> : null}
            {controle.aRevoir ? <p className="doux font-semibold">À revérifier</p> : null}
          </div>
          <div className="flex flex-col gap-1">
            <p className={PETIT_TITRE}>Dernière réponse</p>
            {reponse ? (
              <>
                <p className="text-[15px]">{phraseReponse(reponse.code)}</p>
                <p className="doux">{ecrireJour(reponse.le)}</p>
              </>
            ) : (
              <p className="doux">Aucune réponse reçue</p>
            )}
          </div>
        </div>
        {liens ? (
          <div className="grid grid-cols-2 gap-2 lg:w-[150px] lg:grid-cols-1">
            <LienExterne href={fiche} suite={`de ${site.nom}`} bouton>
              Voir la fiche
            </LienExterne>
            <LienExterne href={site.compte} suite={`de ${site.nom}`} bouton>
              Mon compte
            </LienExterne>
          </div>
        ) : null}
      </div>
      <div className="mt-3 grid gap-4 border-t border-[color:var(--cd-trait)] pt-3 sm:grid-cols-2">
        <BlocGenre site={site} genre="articles" />
        <BlocGenre site={site} genre="produits" />
      </div>
      <Details site={site} aujourdHui={aujourdHui} />
    </Carte>
  );
}
