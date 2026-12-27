// L'onglet « La Journée IA » du nouvel espace : `/supports?vue=journee-ia`. Composant SERVEUR ; seul
// `BoutonCopier` est client (sans JavaScript, le message se sélectionne à la main). Rend `null` (la page « Mes supports » continue comme avant) tant que l'un manque :
// l'interrupteur, le nouvel espace pour cet apporteur, un lien valide, un contrat signé sans restriction.

import { CHEMIN_JOURNEE_IA } from "@/content/journee-ia-commun";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { ongletJourneeIaActif } from "@/features/apporteurs-reseau/interrupteur-onglet-journee-ia";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireVuePageEquipe } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { afficheJourneeIaActive } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees";
import { CLE_AFFICHE_JOURNEE_IA } from "@/features/apporteurs-reseau/supports/catalogue";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { SITE_URL } from "@/lib/site-url";

import { lireDossierOuAccueil } from "../../lire-dossier-ou-accueil";
import { BoutonCopier } from "../../ma-page/BoutonCopier";
import { casReserveSupports } from "../../_vues/cas-reserve-supports";
import { Carte } from "../blocs/Carte";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { CadreV10 } from "../CadreV10";
import { VUE_JOURNEE_IA } from "./lien";
import { TEXTES_JOURNEE_IA as T } from "./textes";

const H2 = "font-serif text-[26px] leading-tight font-medium";
const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";

export async function VueJourneeIaV10(
  id: string,
  jeton: string,
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>,
): Promise<React.JSX.Element | null> {
  if (!ongletJourneeIaActif() || !espaceV10Pour(id)) return null;
  if ((await searchParams).vue !== VUE_JOURNEE_IA) return null;
  const exemple = id.toLowerCase() === ID_DOSSIER_EXEMPLE;
  const dossier = exemple ? null : await lireDossierOuAccueil(id, jeton);
  if (!dossier || casReserveSupports({ active: true, exemple, dossier })) return null;

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const site = `${SITE_URL.replace(/\/+$/, "")}/fr`;
  const page = `${site}${CHEMIN_JOURNEE_IA}`;
  const fiches = supportsFichesActifs();
  // Un support remis à un client mène à la page de l'apporteur, quand elle est en ligne.
  // Une erreur de lecture ne casse pas l'écran : page publique.
  const slug = await lireVuePageEquipe(dossier).then(
    (vue) => vue.slug,
    () => null,
  );
  const message = T.message.texte(
    dossier.prenom,
    slug === null ? T.message.pagePublique(page) : T.message.maPage(`${site}/equipe/${slug}`),
  );
  const affiche = fiches && (await afficheJourneeIaActive());

  return (
    <CadreV10
      actif="supports"
      surJourneeIa
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={T.titre}
      sousTitre={T.intro}
    >
      <div className="mt-6 flex flex-col gap-5">
        <Carte>
          <h2 className={H2}>{T.bref.titre}</h2>
          <p className="mt-3">{T.bref.ou}</p>
          <p className="mt-2">{T.bref.deroule}</p>
          <p className="mt-2 font-semibold">{T.bref.but}</p>
        </Carte>
        <Carte>
          <h2 className={H2}>{T.presenter.titre}</h2>
          <h3 className="mt-3 font-bold">{T.presenter.questionsTitre}</h3>
          <ol className="mt-2 list-decimal pl-6">
            {T.presenter.questions.map((q) => (
              <li key={q} className="mt-1">
                {q}
              </li>
            ))}
          </ol>
          <h3 className="mt-4 font-bold">{T.presenter.reponsesTitre}</h3>
          <dl className="mt-2">
            {T.presenter.reponses.map((r) => (
              <div key={r.question} className="mt-2">
                <dt className="font-semibold">{r.question}</dt>
                <dd>{r.reponse}</dd>
              </div>
            ))}
          </dl>
          <p className="border-terracotta mt-4 border-l-4 pl-3">{T.presenter.renvoi}</p>
        </Carte>
        <Carte>
          <h2 className={H2}>{T.qui.titre}</h2>
          <p className="mt-3">{T.qui.phrase}</p>
          <p className="mt-2">{T.qui.grande}</p>
        </Carte>
        <Carte>
          <h2 className={H2}>{T.message.titre}</h2>
          <p className="mt-3">{T.message.aide}</p>
          <p
            data-message-journee-ia=""
            className="border-border bg-bg mt-3 rounded-xl border p-4 text-[18px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line"
          >
            {message}
          </p>
          <BoutonCopier texte={message} libelle={T.message.copier} copie={T.message.copie} />
        </Carte>
        <Carte>
          <h2 className={H2}>{T.supports.titre}</h2>
          <ul className="mt-2 flex flex-col items-start">
            <li>
              <a className={LIEN} href={page} target="_blank" rel="noopener noreferrer">
                {T.supports.page}
              </a>
            </li>
            {affiche ? (
              <li>
                <a
                  className={LIEN}
                  href={`${base}/supports/fiche/${CLE_AFFICHE_JOURNEE_IA}/pdf`}
                  target="_blank"
                  rel="noopener"
                >
                  {T.supports.affiche}
                </a>
              </li>
            ) : null}
            {fiches || carteVisiteActive() ? (
              <li>
                <a className={LIEN} href={`${base}/supports`}>
                  {T.supports.tous}
                </a>
              </li>
            ) : null}
            {kitReseauxActif() ? (
              <li>
                <a className={LIEN} href={`${base}/supports/kit-reseaux`}>
                  {T.supports.kit}
                </a>
              </li>
            ) : null}
          </ul>
        </Carte>
        <BoutonPrincipal href={`${base}/entreprises#declarer`} className="self-start">
          {T.declarer}
        </BoutonPrincipal>
      </div>
    </CadreV10>
  );
}
