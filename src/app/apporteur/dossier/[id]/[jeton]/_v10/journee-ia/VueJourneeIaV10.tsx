// L'onglet « La Journée IA » du nouvel espace : `/supports?vue=journee-ia`. Composant SERVEUR ; seul
// `BoutonCopier` est client (sans JavaScript, le message se sélectionne à la main). Rend `null` (la page « Mes supports » continue comme avant) tant que l'un manque :
// l'interrupteur, le nouvel espace pour cet apporteur, un lien valide, un contrat signé sans restriction.

import { CHEMIN_JOURNEE_IA } from "@/content/journee-ia-commun";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { ongletJourneeIaActif } from "@/features/apporteurs-reseau/interrupteur-onglet-journee-ia";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireVuePageEquipe } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { SITE_URL } from "@/lib/site-url";

import { lireDossierOuAccueil } from "../../lire-dossier-ou-accueil";
import { BoutonCopier } from "../../ma-page/BoutonCopier";
import { casReserveSupports } from "../../_vues/cas-reserve-supports";
import { Bloc } from "../blocs/Bloc";
import { Vitrine } from "../blocs/dessins";
import { Mosaique, Case } from "../blocs/Mosaique";
import { CadreV10 } from "../CadreV10";
import { Icone, type NomIcone } from "../icones";
import { VUE_JOURNEE_IA } from "./lien";
import { Moments } from "./Moments";
import { Trace } from "./Trace";
import { Bulle, Pli, SansCoupure } from "./Replis";
import { TEXTES_JOURNEE_IA as T } from "./textes";

const H2 = "mt-2 text-[22px] leading-tight font-extrabold";

const GAINS = [
  ["marges", "marges"],
  ["chiffre", "chiffre"],
  ["productivite", "horloge"],
  ["rentabilite", "compte"],
  ["charges", "clients"],
] as const;

const FONDS_QUESTIONS = ["pechevif", "jaune", "vertdoux"] as const;
const ICONES_QUESTIONS = [
  <Trace key="revient" nom="revient" className="shrink-0" />,
  <Icone key="journee" nom="journee" taille={26} className="shrink-0" />,
  <Icone key="bouee" nom="bouee" taille={26} className="shrink-0" />,
];

type Support = { libelle: string; icone: NomIcone; href: string };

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
  // Cet écran ne montre aucun montant : ni vignette des fiches, ni affiche (elle reste dans « Mes supports »).
  const supports: Support[] = [];
  if (fiches || carteVisiteActive())
    supports.push({ libelle: T.supports.tous, icone: "carte", href: `${base}/supports` });
  if (kitReseauxActif())
    supports.push({
      libelle: T.supports.kit,
      icone: "partager",
      href: `${base}/supports/kit-reseaux`,
    });

  return (
    <CadreV10
      actif="supports"
      surJourneeIa
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      sousTitre={T.intro}
    >
      <div className="mt-6 flex flex-col gap-4">
        <Moments />
        <Mosaique>
          <Case>
            <Bloc fond="peche">
              <h2>{T.but.titre}</h2>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-4 text-center min-[1100px]:grid-cols-5">
                {GAINS.map(([cle, icone]) => (
                  <li
                    key={cle}
                    className="flex flex-col items-center gap-2 leading-tight font-extrabold [overflow-wrap:anywhere] last:col-span-2 min-[1100px]:last:col-span-1"
                  >
                    <span className="bg-terracotta text-paper grid size-[52px] shrink-0 place-items-center rounded-full">
                      {icone === "marges" || icone === "chiffre" ? (
                        <Trace nom={icone} />
                      ) : (
                        <Icone nom={icone} taille={26} />
                      )}
                    </span>
                    {T.but[cle]}
                  </li>
                ))}
              </ul>
            </Bloc>
          </Case>
        </Mosaique>

        <h2 className={H2}>{T.presenter.questionsTitre}</h2>
        <Mosaique>
          {T.presenter.questions.map((q, i) => (
            <Case key={q.court} largeur={4}>
              <Bulle
                fond={FONDS_QUESTIONS[i] ?? "jaune"}
                icone={ICONES_QUESTIONS[i]}
                court={q.court}
              >
                {q.question}
              </Bulle>
            </Case>
          ))}
        </Mosaique>

        <h2 className={H2}>{T.presenter.reponsesTitre}</h2>
        <Mosaique>
          {T.presenter.reponses.map((r) => (
            <Case key={r.court} largeur={6}>
              <Bulle
                fond="sable"
                icone={<Trace nom="bulle" className="shrink-0" />}
                court={r.court}
              >
                {r.question} <SansCoupure texte={r.reponse} />
              </Bulle>
            </Case>
          ))}
        </Mosaique>

        <Mosaique>
          <Case largeur={6}>
            <Bloc fond="encre">
              <span className="text-ink grid size-[48px] place-items-center rounded-full bg-[var(--color-pep-safran)]">
                <Trace nom="page" />
              </span>
              <h2>
                <SansCoupure texte={T.presenter.renvoiTitre} />
              </h2>
              <p>
                <SansCoupure texte={T.presenter.renvoi} />
              </p>
              <a
                className="mt-auto inline-flex min-h-[48px] items-center self-start font-bold text-[var(--color-pep-safran)] underline underline-offset-4"
                href={page}
                target="_blank"
                rel="noopener noreferrer"
              >
                {T.supports.page}
              </a>
            </Bloc>
          </Case>
          <Case largeur={6}>
            <Bloc fond="terracotta">
              <h2>{T.message.titre}</h2>
              <div className="[&>button]:bg-paper [&>button]:border-paper [&>button]:focus-visible:outline-mocha-fg [&>button]:mt-0">
                <BoutonCopier texte={message} libelle={T.message.copier} copie={T.message.copie} />
              </div>
              <Pli titre={T.message.lire}>
                <p>{T.message.aide}</p>
                <p
                  data-message-journee-ia=""
                  className="bg-paper text-fg mt-3 rounded-2xl p-4 leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line"
                >
                  {message}
                </p>
              </Pli>
              <Pli titre={T.qui.titre}>
                <p>{T.qui.phrase}</p>
                <p className="mt-2">{T.qui.grande}</p>
              </Pli>
            </Bloc>
          </Case>
          {supports.length === 0 ? null : (
            <Case largeur={8}>
              <Bloc fond="safran">
                <h2>{T.supports.titre}</h2>
                <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3">
                  {supports.map((x) => (
                    <li key={x.href} className="flex">
                      <a
                        className="bg-paper text-fg focus-visible:outline-mocha flex min-h-[132px] w-full flex-col justify-between gap-3 rounded-2xl p-4 leading-tight font-extrabold [overflow-wrap:anywhere] underline-offset-4 hover:underline"
                        href={x.href}
                      >
                        <span className="bg-mocha grid size-[52px] place-items-center rounded-2xl text-[var(--color-pep-safran)]">
                          <Icone nom={x.icone} taille={28} />
                        </span>
                        {x.libelle}
                      </a>
                    </li>
                  ))}
                </ul>
              </Bloc>
            </Case>
          )}
          <Case largeur={supports.length === 0 ? 12 : 4}>
            <Bloc fond="encre" href={`${base}/entreprises#declarer`} decor={<Vitrine />}>
              <span className="max-w-[60%] text-[length:var(--sb-carte)] leading-tight font-extrabold">
                {T.declarer}
              </span>
              <span className="text-ink grid size-[48px] place-items-center rounded-full bg-[var(--color-pep-safran)]">
                <Icone nom="declarer" taille={24} />
              </span>
              <span aria-hidden="true" className="min-h-6" />
            </Bloc>
          </Case>
        </Mosaique>
      </div>
    </CadreV10>
  );
}
