// « Mes outils », nouvel espace, un seul moteur : toutes les images viennent du moteur du kit réseaux (rendu au
// serveur, couleurs de la charte). Les bannières sont celles du kit, jamais redessinées ici. Serveur ; le seul
// JavaScript est celui des boutons « Copier ».

import {
  LOGO_SIGNATURE,
  mention,
  MODE_EMPLOI,
  signatureHtml,
  signatureTexte,
  type Accord,
} from "@/features/apporteurs-reseau/outils-communication";
import {
  bioGuide,
  CLE_LOGO,
  CLE_STORY,
  publicationsGuide,
  THEMES_OUTILS,
  titreLinkedinGuide,
} from "@/features/apporteurs-reseau/supports/outils-guide";
import {
  CHOIX_COULEURS,
  type CleCouleurs,
} from "@/features/apporteurs-reseau/supports/reseaux/couleurs";
import { lienTelechargement } from "@/lib/content-disposition";

import { BoutonCopierKit } from "../_vues/BoutonCopierKit";
import { CopierSignature } from "../outils/CopierSignature";
import { T_UNIFIES as T } from "../outils/textes-unifies";
import { Bloc } from "./blocs/Bloc";
import { Chevron } from "./blocs/Chevron";
import { Icone } from "./icones";
import { TEXTES_OUTILS } from "./textes-v10/outils";

const PLEIN =
  "bg-terracotta-deep text-paper focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full px-5 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid";
const CLAIR =
  "bg-paper text-terracotta-deep border-border focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full border px-5 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid";
const PASTILLE =
  "border-border focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-full border px-4 text-[18px] focus-visible:outline-2 focus-visible:outline-solid";
const TITRE = "text-[20px] font-extrabold";
const CHAMP =
  "bg-sand mt-2 block w-full min-w-0 rounded-2xl border-0 p-4 text-[18px] leading-relaxed";

export function VueOutilsUnifiesV10({
  base,
  nomComplet,
  textePage,
  accord,
  couleurs,
}: {
  readonly base: string;
  readonly nomComplet: string;
  readonly textePage: string | null;
  readonly accord: Accord;
  readonly couleurs: CleCouleurs | null;
}): React.JSX.Element {
  const q = (a: Accord, c: CleCouleurs | null) =>
    `?${new URLSearchParams({ ...(a === "f" ? { accord: "f" } : {}), ...(c ? { couleurs: c } : {}) })}`;
  const suffixe = couleurs ? `&couleurs=${couleurs}` : "";
  const image = (cle: string) => `${base}/outils/${cle}/png`;
  const copie = {
    textes: TEXTES_OUTILS,
    icones: {
      copier: <Icone nom="copier" taille={20} />,
      coche: <Icone nom="coche" taille={20} />,
    },
  };
  const visuels = [
    ...THEMES_OUTILS.map((t) => ({ cle: t.cle, libelle: t.libelle })),
    { cle: CLE_STORY, libelle: T.story },
  ];
  const textes = [
    ...publicationsGuide(accord),
    { cle: "titre-linkedin", libelle: T.titreLinkedin, texte: titreLinkedinGuide(accord) },
    { cle: "bio", libelle: T.bio, texte: bioGuide(accord) },
  ];
  return (
    <div className="mt-4 grid gap-4" data-outils-unifies="">
      <Bloc fond="encre" className="sb-tete">
        <h1 className="sb-titre-page font-extrabold">
          Mes réseaux et <em data-accent="">outils</em>
        </h1>
        <p className="text-[18px] leading-relaxed">{T.accroche}</p>
        <a
          href={lienTelechargement(`${base}/outils/zip${q(accord, couleurs)}`)}
          className="focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center gap-2 self-start rounded-full bg-[var(--color-pep-safran)] px-5 text-[18px] font-bold text-[var(--color-mocha)] focus-visible:outline-3 focus-visible:outline-solid"
        >
          <Icone nom="telecharger" taille={20} />
          {T.toutTelecharger}
        </a>
        <p className="text-[18px]">{T.toutContenu}</p>
      </Bloc>

      <Bloc fond="pechevif">
        <h2 className={TITRE}>{T.reseaux}</h2>
        <p className="text-[18px] leading-relaxed">{T.reseauxAide}</p>
        <a
          href={`${base}/supports/kit-reseaux${couleurs ? `?couleurs=${couleurs}` : ""}`}
          className={`${PLEIN} self-start`}
        >
          {T.reseauxLien}
        </a>
      </Bloc>

      <div className="bg-paper border-border rounded-2xl border p-4" data-choix-couleurs="">
        <p className="text-[18px] font-bold">{T.couleurs}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {CHOIX_COULEURS.map((c) => {
            const actif = couleurs === c.cle;
            return (
              <li key={c.cle}>
                <a
                  href={q(accord, c.cle)}
                  aria-current={actif ? "true" : undefined}
                  className={`${PASTILLE} ${actif ? "bg-mocha text-mocha-fg font-bold" : "bg-sand"}`}
                >
                  {actif ? <Icone nom="coche" taille={20} className="mr-2 shrink-0" /> : null}
                  {c.nom}
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <h2 className={TITRE}>{T.visuels}</h2>
      <p className="text-fg-soft text-[18px]">{T.visuelsAide}</p>
      <ul
        className="grid grid-cols-2 items-end gap-3 min-[900px]:grid-cols-4"
        data-visuels-outils=""
      >
        {visuels.map((v) => (
          <li key={v.cle} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${image(v.cle)}?apercu=1${suffixe}`}
              alt={v.libelle}
              width={480}
              height={v.cle === CLE_STORY ? 853 : 480}
              loading="lazy"
              className="bg-sand h-auto w-full rounded-2xl"
            />
            <a
              href={lienTelechargement(`${image(v.cle)}${couleurs ? `?couleurs=${couleurs}` : ""}`)}
              className={`${CLAIR} w-full text-center`}
              aria-label={`${T.telecharger} : ${v.libelle}`}
            >
              {v.libelle}
            </a>
          </li>
        ))}
      </ul>

      <Bloc fond="blanc">
        <h2 className={TITRE}>{T.signature}</h2>
        <p className="sr-only">{T.mention}</p>
        <ul className="flex flex-wrap gap-2">
          {(["m", "f"] as const).map((a) => (
            <li key={a}>
              <a
                href={q(a, couleurs)}
                aria-current={accord === a ? "true" : undefined}
                className={`${PASTILLE} ${accord === a ? "bg-mocha text-mocha-fg font-bold" : "bg-sand"}`}
              >
                {mention(a)}
              </a>
            </li>
          ))}
        </ul>
        <div
          className="border-terracotta border-l-4 pl-4"
          data-apercu-signature=""
          data-logo={LOGO_SIGNATURE}
          dangerouslySetInnerHTML={{ __html: signatureHtml(nomComplet, accord) }}
        />
        <CopierSignature
          texte={signatureTexte(nomComplet, accord)}
          html={signatureHtml(nomComplet, accord)}
          libelle={T.copierSignature}
          copie={T.copie}
          refus={T.refus}
        />
        <details className="group">
          <summary className="focus-visible:outline-terracotta flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
            {TEXTES_OUTILS.ouColler}
            <Chevron />
          </summary>
          <p className="pt-2 text-[18px] leading-relaxed">{MODE_EMPLOI.signature}</p>
        </details>
      </Bloc>

      <Bloc fond="blanc">
        <details className="group">
          <summary className="focus-visible:outline-terracotta flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 text-[20px] font-extrabold focus-visible:outline-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
            {T.textes}
            <Chevron />
          </summary>
          <div className="grid gap-4 pt-2">
            {textes.map((t) => (
              <div key={t.cle} className="grid gap-2" data-texte-outil="">
                <h3 className="text-[18px] font-bold">{t.libelle}</h3>
                <p className={`${CHAMP} whitespace-pre-line`}>{t.texte}</p>
                <div className="flex flex-wrap gap-2">
                  <BoutonCopierKit
                    {...copie}
                    texte={t.texte}
                    nom={`${TEXTES_OUTILS.copier} : ${t.libelle}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </details>
      </Bloc>

      <Bloc fond="blanc">
        <h2 className={TITRE}>{T.logo}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <a href={lienTelechargement(image(CLE_LOGO))} className={PLEIN}>
            <Icone nom="telecharger" taille={20} />
            {T.logoPng}
          </a>
          <a
            href="/images/axion-ia-logo-vectoriel-couleur.svg"
            download="axion-ia-logo.svg"
            className={CLAIR}
          >
            {T.logoSvg}
          </a>
          <a href={`${base}/charte`} target="_blank" rel="noopener" className={CLAIR}>
            {T.charte}
          </a>
        </div>
      </Bloc>

      {textePage ? (
        <Bloc fond="blanc">
          <h2 className={TITRE}>{T.page}</h2>
          <p className="text-[18px] leading-relaxed">{T.pagePhrase}</p>
          <textarea readOnly rows={4} value={textePage} aria-label={T.page} className={CHAMP} />
          <div className="flex flex-wrap gap-2">
            <BoutonCopierKit
              {...copie}
              texte={textePage}
              nom={`${TEXTES_OUTILS.copier} : ${T.page}`}
            />
          </div>
          <a href={`${base}/ma-page`} className={`${CLAIR} self-start`}>
            {T.pageLien}
          </a>
        </Bloc>
      ) : null}
    </div>
  );
}
