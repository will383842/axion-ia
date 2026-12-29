"use client";
// use-client: dessin canvas, presse-papiers et téléchargements dans le navigateur.

// « Mes outils », nouvel espace (style B) : la signature et le logo en tête, les visuels en grille, les
// textes repliés. Mêmes pièces et mêmes gestes que l'espace actuel (`outils/pieces-outils`, `outils/dessin`).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  type Accord,
  bioInstagram,
  MENTION_VISUEL,
  MODE_EMPLOI,
  mention,
  signatureHtml,
  signatureTexte,
  textesPublication,
  TITRE_BANNIERE,
  titreLinkedin,
  VISUELS,
} from "@/features/apporteurs-reseau/outils-communication";

import {
  chargerRessources,
  dessinerFacebook,
  dessinerLinkedin,
  dessinerLogo,
  dessinerVisuel,
  enPng,
  type Ressources,
} from "./dessin";
import { copier, ECHEC_TELECHARGEMENT, telecharger, telechargerArchive } from "./pieces-outils";

/** Les mots et les dessins viennent du serveur (`_v10/VueOutilsV10`) : rien d'eux n'est importé ici. */
export interface HabillageOutils {
  readonly textes: Readonly<Record<CleTexte, string>>;
  readonly icones: Readonly<Record<"telecharger" | "copier" | "coche" | "fiche", ReactNode>>;
  readonly chevron: ReactNode;
}
type CleTexte =
  | "accroche"
  | "toutTelecharger"
  | "toutContenu"
  | "preparation"
  | "mention"
  | "mentionM"
  | "mentionF"
  | "signature"
  | "copierSignature"
  | "ouColler"
  | "logo"
  | "telechargerPng"
  | "logoVectoriel"
  | "charte"
  | "charteAide"
  | "aVotreNom"
  | "banniere"
  | "couverture"
  | "ouMettre"
  | "visuels"
  | "story"
  | "publications"
  | "titreEtBio"
  | "bio"
  | "titreLinkedin"
  | "telecharger"
  | "copier"
  | "copie"
  | "copieRefusee"
  | "imagesEchec"
  | "pageTitre"
  | "individuel"
  | "pagePhrase"
  | "pageEtiquette"
  | "pageLien";

const Habillage = createContext<HabillageOutils | null>(null);
function useHabillage(): HabillageOutils {
  const h = useContext(Habillage);
  if (!h) throw new Error("habillage des outils absent");
  return h;
}

/** La carte du style B (voir `espace-apporteur.css`). */
function Bloc({ fond, children }: { fond: string; children: ReactNode }) {
  return (
    <section className="sb-bloc" data-fond={fond}>
      {children}
    </section>
  );
}

const BOUTON =
  "focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid disabled:opacity-60";
const PLEIN = `${BOUTON} px-5 bg-terracotta-deep text-paper`;
const CLAIR = `${BOUTON} px-5 bg-paper text-terracotta-deep border-border border`;
const DOUX = `${BOUTON} px-2 bg-terracotta-soft text-terracotta-deep`;
const TITRE = "text-[20px] font-extrabold";
const RESUME =
  "focus-visible:outline-terracotta flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden";

function Repli({ titre, children }: { titre: string; children: ReactNode }) {
  const { chevron } = useHabillage();
  return (
    <details className="group">
      <summary className={RESUME}>
        {titre}
        {chevron}
      </summary>
      <div className="grid gap-4 pt-2">{children}</div>
    </details>
  );
}

function Alerte({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-danger text-[18px] font-semibold">
      {children}
    </p>
  );
}

/** Un bouton « Copier » qui confirme, et dit quand le navigateur refuse. */
function Copier({
  texte,
  html,
  libelle,
  nom,
}: {
  texte: string;
  html?: string;
  libelle?: string;
  /** Ce qui est copié, pour un lecteur d'écran. */ nom?: string;
}) {
  const { textes: T, icones } = useHabillage();
  const [etat, setEtat] = useState<"repos" | "copie" | "refus">("repos");
  const geste = async () => {
    setEtat("repos");
    try {
      await copier(texte, html);
      setEtat("copie");
      setTimeout(() => setEtat("repos"), 2500);
    } catch {
      setEtat("refus");
    }
  };
  return (
    <>
      <button
        type="button"
        className={`${PLEIN} self-start justify-self-start`}
        onClick={geste}
        {...(nom ? { "aria-label": etat === "copie" ? T.copie : `${T.copier} : ${nom}` } : {})}
        aria-live="polite"
      >
        {etat === "copie" ? icones.coche : icones.copier}
        {etat === "copie" ? T.copie : (libelle ?? T.copier)}
      </button>
      {etat === "refus" ? <Alerte>{T.copieRefusee}</Alerte> : null}
    </>
  );
}

function Texte({ libelle, texte, aide }: { libelle: string; texte: string; aide?: string }) {
  return (
    <div className="grid gap-3" data-texte-outil="">
      <h3 className="text-[18px] font-bold">{libelle}</h3>
      <p className="bg-sand rounded-2xl p-4 text-[18px] leading-relaxed whitespace-pre-line">
        {texte}
      </p>
      {aide ? <p className="text-fg-soft text-[18px]">{aide}</p> : null}
      <Copier texte={texte} nom={libelle} />
    </div>
  );
}

/** Une image dessinée dans un canvas : aperçu et bouton de téléchargement. */
function PieceImage({
  dessiner,
  nomFichier,
  libelle,
  bouton,
  classe,
  ressources,
}: {
  dessiner: (c: HTMLCanvasElement, r: Ressources) => void;
  nomFichier: string;
  libelle: string;
  bouton: string;
  classe: string;
  ressources: Ressources | null;
}) {
  const { textes: T, icones } = useHabillage();
  const ref = useRef<HTMLCanvasElement>(null);
  const [echec, setEchec] = useState(false);
  const enregistrer = async () => {
    if (!ref.current) return;
    setEchec(false);
    try {
      telecharger(await enPng(ref.current), nomFichier);
    } catch {
      setEchec(true);
    }
  };
  useEffect(() => {
    if (ressources && ref.current) dessiner(ref.current, ressources);
  }, [dessiner, ressources]);
  return (
    <>
      <canvas ref={ref} className="bg-ink h-auto w-full rounded-2xl" aria-label={libelle} />
      <button
        type="button"
        disabled={!ressources}
        className={classe}
        onClick={enregistrer}
        aria-label={`${T.telecharger} : ${libelle}`}
      >
        {icones.telecharger}
        {bouton}
      </button>
      {echec ? <Alerte>{ECHEC_TELECHARGEMENT}</Alerte> : null}
    </>
  );
}

export function OutilsCommunicationV10(
  props: Parameters<typeof Outils>[0] & { habillage: HabillageOutils },
) {
  const { habillage, ...reste } = props;
  return (
    <Habillage.Provider value={habillage}>
      <Outils {...reste} />
    </Habillage.Provider>
  );
}

function Outils({
  nomComplet,
  lienCharte,
  textePage,
  lienPage,
}: {
  nomComplet: string;
  /** La charte de marque, servie derrière le lien personnel (jamais publique). */
  lienCharte: string;
  /** Page en ligne : le texte prêt à publier ; `null` sinon. */
  textePage: string | null;
  lienPage: string;
}) {
  const { textes: T, icones } = useHabillage();
  const [ressources, setRessources] = useState<Ressources | null>(null);
  const [erreur, setErreur] = useState(false);
  const [accord, setAccord] = useState<Accord>("m");
  const [archive, setArchive] = useState<"repos" | "en_cours" | "echec">("repos");

  useEffect(() => {
    chargerRessources().then(setRessources, () => setErreur(true));
  }, []);

  const linkedin = useCallback(
    (c: HTMLCanvasElement, r: Ressources) =>
      dessinerLinkedin(c, r, nomComplet, TITRE_BANNIERE, mention(accord)),
    [nomComplet, accord],
  );
  const facebook = useCallback(
    (c: HTMLCanvasElement, r: Ressources) =>
      dessinerFacebook(c, r, nomComplet, TITRE_BANNIERE, mention(accord)),
    [nomComplet, accord],
  );
  const logo = useCallback((c: HTMLCanvasElement, r: Ressources) => dessinerLogo(c, r, 1024), []);

  const toutTelecharger = async () => {
    if (!ressources) return;
    setArchive("en_cours");
    try {
      await telechargerArchive(ressources, nomComplet, accord);
      setArchive("repos");
    } catch {
      setArchive("echec");
    }
  };

  const visuels = [
    ...VISUELS.map((v) => ({ cle: v.cle, libelle: v.libelle, format: "carre" as const, v })),
    { cle: "story", libelle: T.story, format: "story" as const, v: VISUELS[0]! },
  ];

  return (
    <div className="mt-4 grid gap-4" data-outils-v10="">
      <Bloc fond="encre">
        <p className="text-[18px] leading-relaxed">{T.accroche}</p>
        {erreur ? null : (
          <>
            <button
              type="button"
              disabled={!ressources || archive === "en_cours"}
              className={`${BOUTON} self-start bg-[var(--color-pep-safran)] px-5 text-[var(--color-mocha)]`}
              onClick={toutTelecharger}
            >
              {icones.telecharger}
              {archive === "en_cours" ? T.preparation : T.toutTelecharger}
            </button>
            <p className="text-[18px]">{T.toutContenu}</p>
            {archive === "echec" ? (
              <p role="alert" className="text-[18px] font-bold">
                {ECHEC_TELECHARGEMENT}
              </p>
            ) : null}
          </>
        )}
      </Bloc>

      {erreur ? (
        <Bloc fond="sable">
          <p className="text-[18px] leading-relaxed">{T.imagesEchec}</p>
        </Bloc>
      ) : null}

      <fieldset className="bg-paper border-border flex flex-wrap items-center gap-3 rounded-2xl border p-4">
        <legend className="sr-only">{T.mention}</legend>
        <p aria-hidden="true" className="w-full text-[18px] font-bold">
          {T.mention}
        </p>
        {(["m", "f"] as const).map((a) => (
          <label
            key={a}
            className="bg-sand flex min-h-[48px] items-center gap-2 rounded-full px-4 text-[18px]"
          >
            <input
              type="radio"
              name="accord"
              checked={accord === a}
              onChange={() => setAccord(a)}
            />
            {a === "m" ? T.mentionM : T.mentionF}
          </label>
        ))}
      </fieldset>

      <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
        <Bloc fond="blanc">
          <h2 className={TITRE}>{T.signature}</h2>
          <div
            className="border-terracotta border-l-4 pl-4"
            data-apercu-signature=""
            dangerouslySetInnerHTML={{ __html: signatureHtml(nomComplet, accord) }}
          />
          <Copier
            texte={signatureTexte(nomComplet, accord)}
            html={signatureHtml(nomComplet, accord)}
            libelle={T.copierSignature}
          />
          <Repli titre={T.ouColler}>
            <p className="text-[18px] leading-relaxed">{MODE_EMPLOI.signature}</p>
          </Repli>
        </Bloc>
        <Bloc fond="sable">
          <h2 className={TITRE}>{T.logo}</h2>
          <div className="bg-paper grid justify-items-center gap-3 rounded-2xl p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/axion-ia-logo-vectoriel-couleur.svg"
              alt="Axion-IA.com"
              width={200}
              height={80}
              loading="lazy"
              className="h-auto w-48 max-w-full"
            />
          </div>
          {/* Le PNG transparent se dessine à la demande ; l'aperçu montré est le logo vectoriel. */}
          <div className="flex flex-wrap items-center gap-3">
            <LogoPng dessiner={logo} ressources={ressources} />
            <a
              href="/images/axion-ia-logo-vectoriel-couleur.svg"
              download="axion-ia-logo.svg"
              className={CLAIR}
            >
              {icones.telecharger}
              {T.logoVectoriel}
            </a>
          </div>
          <p className="text-[18px] leading-relaxed">{MODE_EMPLOI.logos}</p>
          <a
            href={lienCharte}
            target="_blank"
            rel="noopener"
            className={`${CLAIR} self-start justify-self-start`}
          >
            {icones.fiche}
            {T.charte}
          </a>
          <p className="text-[18px]">{T.charteAide}</p>
        </Bloc>
      </div>

      {erreur ? null : (
        <>
          <h2 className={TITRE}>{T.aVotreNom}</h2>
          <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
            {[
              {
                libelle: T.banniere,
                dessiner: linkedin,
                fichier: "banniere-linkedin.png",
                aide: MODE_EMPLOI.linkedin,
              },
              {
                libelle: T.couverture,
                dessiner: facebook,
                fichier: "couverture-facebook.png",
                aide: MODE_EMPLOI.facebook,
              },
            ].map((p) => (
              <Bloc key={p.fichier} fond="peche">
                <h3 className="text-[18px] font-bold">{p.libelle}</h3>
                <PieceImage
                  dessiner={p.dessiner}
                  nomFichier={p.fichier}
                  libelle={p.libelle}
                  bouton={T.telecharger}
                  classe={`${PLEIN} justify-self-start self-start`}
                  ressources={ressources}
                />
                <Repli titre={T.ouMettre}>
                  <p className="text-[18px] leading-relaxed">{p.aide}</p>
                </Repli>
              </Bloc>
            ))}
          </div>

          <h2 className={TITRE}>{T.visuels}</h2>
          <p className="text-fg-soft text-[18px]">{MODE_EMPLOI.visuels}</p>
          <ul
            className="grid grid-cols-2 items-start gap-3 min-[900px]:grid-cols-4"
            data-visuels-outils=""
          >
            {visuels.map((x) => (
              <li
                key={x.cle}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2"
              >
                <Visuel x={x} ressources={ressources} />
              </li>
            ))}
          </ul>
          <p className="text-fg-soft text-[18px]">{MODE_EMPLOI.story}</p>
        </>
      )}

      <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
        <Bloc fond="blanc">
          <Repli titre={T.publications}>
            {textesPublication(accord).map((t) => (
              <Texte key={t.cle} libelle={t.libelle} texte={t.texte} aide={MODE_EMPLOI.textes} />
            ))}
          </Repli>
        </Bloc>
        <Bloc fond="blanc">
          <Repli titre={T.titreEtBio}>
            <Texte
              libelle={T.titreLinkedin}
              texte={titreLinkedin(accord)}
              aide={MODE_EMPLOI.titreLinkedin}
            />
            <Texte libelle={T.bio} texte={bioInstagram(accord)} aide={MODE_EMPLOI.bio} />
          </Repli>
        </Bloc>
      </div>

      {textePage ? (
        <Bloc fond="blanc">
          <h2 className={TITRE}>{T.pageTitre}</h2>
          <p className="text-[18px] leading-relaxed">{T.pagePhrase}</p>
          <textarea
            readOnly
            rows={4}
            value={textePage}
            aria-label={T.pageEtiquette}
            className="border-border bg-sand w-full min-w-0 rounded-2xl border p-4 text-[18px]"
          />
          <Copier texte={textePage} nom={T.pageEtiquette} />
          <a href={lienPage} className={`${CLAIR} self-start justify-self-start`}>
            {T.pageLien}
          </a>
        </Bloc>
      ) : null}
    </div>
  );
}

function Visuel({
  x,
  ressources,
}: {
  x: { cle: string; libelle: string; format: "carre" | "story"; v: (typeof VISUELS)[number] };
  ressources: Ressources | null;
}) {
  const { textes: T } = useHabillage();
  const dessiner = useCallback(
    (c: HTMLCanvasElement, r: Ressources) => dessinerVisuel(c, r, x.v, x.format, MENTION_VISUEL),
    [x.v, x.format],
  );
  return (
    <PieceImage
      dessiner={dessiner}
      nomFichier={x.format === "story" ? "axion-ia-story.png" : `axion-ia-${x.cle}.png`}
      libelle={x.libelle}
      bouton={x.cle === "accompagnement" ? T.individuel : x.libelle}
      classe={`${DOUX} w-full text-center [&>svg]:shrink-0 max-[379px]:[&>svg]:hidden`}
      ressources={ressources}
    />
  );
}

/** Le logo en PNG transparent : dessiné à la demande, sans aperçu. */
function LogoPng({
  dessiner,
  ressources,
}: {
  dessiner: (c: HTMLCanvasElement, r: Ressources) => void;
  ressources: Ressources | null;
}) {
  const { textes: T, icones } = useHabillage();
  const [echec, setEchec] = useState(false);
  const enregistrer = async () => {
    if (!ressources) return;
    setEchec(false);
    try {
      const c = document.createElement("canvas");
      dessiner(c, ressources);
      telecharger(await enPng(c), "axion-ia-logo-1024.png");
    } catch {
      setEchec(true);
    }
  };
  return (
    <>
      <button type="button" disabled={!ressources} className={PLEIN} onClick={enregistrer}>
        {icones.telecharger}
        {T.telechargerPng}
      </button>
      {echec ? <Alerte>{ECHEC_TELECHARGEMENT}</Alerte> : null}
    </>
  );
}
