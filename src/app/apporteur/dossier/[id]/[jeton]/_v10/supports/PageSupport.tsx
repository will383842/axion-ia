// LA PAGE D'UN SUPPORT (écran en tiroirs) : le titre, les gestes (Voir, Envoyer, Imprimer, Faire imprimer), devant
// et dos en grand, « Vous pouvez dire », puis le support suivant. La carte de visite garde son écran complet, les
// gestes après. « Voir » montre les pages en image, ici, sans ouvrir le PDF. SERVEUR,
// aucun JavaScript client. Images déjà en ligne seulement : aucun dessin neuf.

import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { modeleCarte } from "@/features/apporteurs-reseau/carte-visite";
import { apparenceCarte } from "@/features/apporteurs-reseau/carte-visite-palettes";
import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";
import type {
  DonneesFlyers,
  FlyerPourVue,
} from "@/features/apporteurs-reseau/supports/flyers-2027/vue";
import type { FlyerA5PourVue } from "@/features/apporteurs-reseau/supports/flyers-a5/apercu";
import {
  COULEUR_QR,
  COULEUR_TEXTE,
  FOND_PERDU_MM,
} from "@/features/apporteurs-reseau/supports/flyers-a5/modele";
import { cheminMiniature } from "@/features/apporteurs-reseau/supports/miniatures";
import type { ChoixPublic, Rangement } from "@/features/apporteurs-reseau/supports/rangement";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { qrEnDonnees, Recto, Verso } from "../../_vues/VueSupports";
import { Bloc } from "../blocs/Bloc";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";
import { BoutonEnvoyer } from "./BoutonEnvoyer";
import { CarteDeVisite, type DonneesCarte } from "./CarteDeVisite";

/** Un support que CETTE personne peut ouvrir aujourd'hui. */
export type SupportDispo =
  | { readonly cle: string; readonly titre: string; readonly genre: "catalogue" }
  | {
      readonly cle: string;
      readonly titre: string;
      readonly genre: "carte";
      readonly carte: DonneesCarte;
    }
  | {
      readonly cle: string;
      readonly titre: string;
      readonly genre: "affiche";
      readonly fiche: SupportCatalogue;
    }
  | {
      readonly cle: string;
      readonly titre: string;
      readonly genre: "flyer";
      readonly flyer: FlyerPourVue;
      readonly personne: DonneesFlyers["personne"];
    }
  | {
      readonly cle: string;
      readonly titre: string;
      readonly genre: "a5";
      readonly flyer: FlyerA5PourVue;
    };

export type SupportRange = SupportDispo & Rangement;

/** L'état de l'écran, tout entier dans l'adresse. */
export interface Adresse {
  readonly tiroir?: string | undefined;
  readonly support?: string | undefined;
  readonly choix: ChoixPublic;
  readonly voir?: boolean;
  /** Le choix d'accord de la carte (`?accord=`), gardé d'un écran à l'autre. */
  readonly accord?: "f" | "m" | null | undefined;
}

export function adresse(ctx: ContexteEspace, a: Adresse, ancre = ""): string {
  const p = new URLSearchParams();
  if (a.tiroir) p.set("tiroir", a.tiroir);
  if (a.support) p.set("support", a.support);
  if (a.choix === "association") p.set("public", "association");
  if (a.voir) p.set("voir", "1");
  if (a.accord) p.set("accord", a.accord);
  const q = p.toString();
  return `${lienOnglet(ctx, "/supports")}${q ? `?${q}` : ""}${ancre}`;
}

export const LIEN_RETOUR =
  "text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4";
const BOUTON =
  "inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full px-6 text-[18px] font-bold";
const PLEIN = `${BOUTON} bg-terracotta text-white`;
const CONTOUR = `${BOUTON} border-terracotta text-terracotta-deep bg-paper border-2`;

/** Le bouton du formulaire de la carte, en contour : « Envoyer » est le seul bouton plein de la page. */
const CARTE_EN_CONTOUR =
  "[&_form_button]:bg-paper [&_form_button]:text-terracotta-deep [&_form_button]:border-terracotta [&_form_button]:border-2 [&_form_button]:rounded-full [&_form_button]:bg-none! [&_form_button]:shadow-none!";

const PT_EN_MM = 25.4 / 72;

/**
 * Le verso avec le nom, le téléphone et le QR de la personne (mêmes cotes que la vignette de `CarteFlyer`,
 * qui ne l'exporte pas).
 */
function VersoNomme({
  flyer,
  personne,
}: {
  flyer: FlyerPourVue;
  personne: NonNullable<DonneesFlyers["personne"]>;
}): React.JSX.Element {
  const { fondPerdu, largeur, hauteur } = flyer.gabarit.page;
  const champs = flyer.gabarit.champs;
  const ligne = (
    champ: { x: number; base: number; graisse: number; lettrageEm: number },
    corps: number,
    texte: string,
  ): React.JSX.Element => (
    <text
      x={champ.x}
      y={champ.base}
      style={{
        fill: "white",
        font: `${champ.graisse} ${corps * PT_EN_MM}px/1 var(--font-manrope, sans-serif)`,
        letterSpacing: champ.lettrageEm * corps * PT_EN_MM,
        whiteSpace: "pre",
      }}
    >
      {texte}
    </text>
  );
  return (
    <svg
      data-apercu-flyer={flyer.cle}
      viewBox={`${fondPerdu} ${fondPerdu} ${largeur - 2 * fondPerdu} ${hauteur - 2 * fondPerdu}`}
      width={largeur - 2 * fondPerdu}
      height={hauteur - 2 * fondPerdu}
      role="img"
      aria-label={`${T.tiroirs.dos} : ${flyer.titre}, ${personne.nom}, ${personne.telephone}`}
      className="border-border block h-auto w-full rounded-xl border"
    >
      <image href={flyer.verso} width={largeur} height={hauteur} />
      {ligne(champs.nom, personne.corps.nom, personne.nom)}
      {ligne(champs.telephone, personne.corps.telephone, personne.telephone)}
      {personne.qr.map((r) => (
        <rect
          key={`${r.x}-${r.y}`}
          x={champs.qr.x + r.x}
          y={champs.qr.haut + r.y}
          width={r.l}
          height={r.h}
          style={{ fill: "var(--color-fg)" }}
        />
      ))}
    </svg>
  );
}

/** L'image d'aperçu d'un flyer à remplir : la route privée, sous le lien personnel. */
export const apercuA5 = (
  ctx: ContexteEspace,
  cle: string,
  face: "recto" | "verso",
): string | null => lienDocument(ctx, `/supports/flyer-a5/${cle}/apercu/${face}`);

/** Une face d'un flyer à remplir : l'aperçu, puis le nom, le téléphone et le QR aux cotes du PDF. */
function FaceA5({
  ctx,
  flyer,
  rang,
  libelle,
}: {
  ctx: ContexteEspace;
  flyer: FlyerA5PourVue;
  rang: 0 | 1;
  libelle: string;
}): React.JSX.Element {
  // L'image est au format FINI, le dessin aux cotes avec fond perdu : le repère commence à la coupe.
  const fini = {
    x: FOND_PERDU_MM,
    y: FOND_PERDU_MM,
    width: flyer.page.largeur - 2 * FOND_PERDU_MM,
    height: flyer.page.hauteur - 2 * FOND_PERDU_MM,
  };
  const dessus = flyer.faces[rang];
  const image = apercuA5(ctx, flyer.cle, rang === 0 ? "recto" : "verso");
  return (
    <svg
      data-apercu-a5={flyer.cle}
      viewBox={`${fini.x} ${fini.y} ${fini.width} ${fini.height}`}
      width={fini.width}
      height={fini.height}
      role="img"
      aria-label={[libelle, ...(dessus?.lignes.map((l) => l.texte) ?? [])].join(", ")}
      className="border-border block h-auto w-full rounded-xl border"
    >
      {image ? <image href={image} {...fini} preserveAspectRatio="none" /> : null}
      {dessus?.lignes.map((l) => (
        <text
          key={l.base}
          x={l.x}
          y={l.base}
          textLength={l.longueur}
          lengthAdjust="spacingAndGlyphs"
          style={{
            fill: COULEUR_TEXTE,
            font: `${l.graisse} ${l.corps}px/1 var(--font-manrope, sans-serif)`,
            whiteSpace: "pre",
          }}
        >
          {l.texte}
        </text>
      ))}
      {dessus?.qr.map((r) => (
        <rect
          key={`${r.x}-${r.y}`}
          x={r.x}
          y={r.y}
          width={r.l}
          height={r.h}
          style={{ fill: COULEUR_QR }}
        />
      ))}
    </svg>
  );
}

function Face({
  legende,
  children,
}: {
  legende: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <figure className="min-w-0">
      {children}
      <figcaption className="mt-2 text-[18px] font-bold">{legende}</figcaption>
    </figure>
  );
}

/** Devant et dos, en grand. `enColonne` : « Voir », une page sous l'autre. */
async function Pages({
  ctx,
  s,
  enColonne,
}: {
  ctx: ContexteEspace;
  s: SupportRange;
  enColonne: boolean;
}): Promise<React.JSX.Element> {
  // Le dépliant est en largeur : ses deux faces restent l'une sous l'autre.
  const grille =
    enColonne || (s.genre === "a5" && s.flyer.format === "depliant")
      ? "mx-auto grid max-w-[640px] grid-cols-1 gap-5"
      : "grid grid-cols-1 gap-5 sm:grid-cols-2";
  const IMAGE = "border-border block h-auto w-full rounded-xl border";
  let faces: React.JSX.Element | null = null;
  if (s.genre === "a5") {
    const { format } = s.flyer;
    faces = (
      <>
        {([0, 1] as const).map((rang) => {
          const legende = T.a5.faces[format][rang];
          return (
            <Face key={rang} legende={legende}>
              <FaceA5 ctx={ctx} flyer={s.flyer} rang={rang} libelle={`${legende} : ${s.titre}`} />
            </Face>
          );
        })}
      </>
    );
  } else if (s.genre === "flyer") {
    faces = (
      <>
        <Face legende={T.tiroirs.devant}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={s.flyer.recto}
            alt={`${T.tiroirs.devant} : ${s.titre}`}
            width={640}
            height={898}
            className={IMAGE}
          />
        </Face>
        <Face legende={T.tiroirs.dos}>
          {s.personne ? (
            <VersoNomme flyer={s.flyer} personne={s.personne} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={s.flyer.verso}
              alt={`${T.tiroirs.dos} : ${s.titre}`}
              width={640}
              height={898}
              className={IMAGE}
            />
          )}
        </Face>
      </>
    );
  } else if (s.genre === "affiche") {
    // Une seule face est en ligne en image (la première page) : rien n'est dessiné pour le dos.
    faces = (
      <Face legende={T.tiroirs.devant}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cheminMiniature(s.fiche.cle)}
          alt={`${T.tiroirs.devant} : ${s.titre}`}
          width={300}
          height={424}
          className={IMAGE}
        />
      </Face>
    );
  } else if (s.genre === "carte") {
    const apparence = apparenceCarte(s.carte.contexteCarte, s.carte.accord);
    const modele = modeleCarte(s.carte.identite, {
      palette: apparence.cle,
      accord: apparence.accord,
      pageEnLigne: s.carte.contexteCarte.pageEnLigne,
      urlQr: urlCarte(s.carte.code),
    });
    const qr = await qrEnDonnees(modele.urlQr);
    faces = (
      <>
        <Face legende={T.tiroirs.devant}>
          <Recto m={modele} />
        </Face>
        <Face legende={T.tiroirs.dos}>
          <Verso m={modele} qr={qr} />
        </Face>
      </>
    );
  }
  return (
    <div id="pages" data-pages="" className={`${grille} sb-ancre mt-4`}>
      {faces}
    </div>
  );
}

/** Les PDF : à imprimer chez soi, et pour un imprimeur. `null` : pas de PDF à son nom. */
function pdfDe(ctx: ContexteEspace, s: SupportRange): { bureau: string; imprimeur: string } | null {
  if (s.genre === "affiche") {
    const l = lienDocument(ctx, `/supports/fiche/${s.fiche.cle}/pdf`);
    return l ? { bureau: l, imprimeur: `${l}?sortie=imprimeur` } : null;
  }
  if (s.genre === "a5") {
    const l = s.flyer.pdf ? lienDocument(ctx, `/supports/flyer-a5/${s.cle}/pdf`) : null;
    return l ? { bureau: l, imprimeur: `${l}?sortie=imprimeur` } : null;
  }
  if (s.genre === "flyer" && s.personne) {
    const l = lienDocument(ctx, `/supports/flyer/${s.cle}/pdf`);
    return l ? { bureau: l, imprimeur: `${l}?sortie=imprimeur` } : null;
  }
  if (s.genre === "carte") {
    const apparence = apparenceCarte(s.carte.contexteCarte, s.carte.accord);
    const l = lienDocument(
      ctx,
      `/supports/carte/pdf?format=complet${apparence.connu ? `&accord=${apparence.accord}` : ""}&dl=1`,
    );
    // Un seul PDF pour la carte : « Faire imprimer » montre d'abord les étapes.
    return l ? { bureau: l, imprimeur: "#commander-carte" } : null;
  }
  return null;
}

/** Le nom du fichier envoyé : le support et « axion-ia-com », rien de la personne ni de son dossier. */
function nomNeutre(s: SupportRange): string {
  const support =
    s.genre === "carte"
      ? "carte-de-visite"
      : s.genre === "affiche"
        ? "affiche-journee-ia"
        : s.titre
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
  return `${support}-axion-ia-com.pdf`;
}

function Geste({
  geste,
  href,
  libelle,
  icone,
  classe,
  pdf = false,
}: {
  geste: string;
  href: string | null;
  libelle: string;
  icone: NomIcone;
  classe: string;
  pdf?: boolean;
}): React.JSX.Element {
  return (
    <li>
      {href ? (
        <a
          href={href}
          data-geste={geste}
          className={classe}
          {...(pdf ? { target: "_blank", rel: "noopener" } : {})}
        >
          <Icone nom={icone} taille={22} />
          {libelle}
        </a>
      ) : (
        <span data-geste={geste} className="text-[18px] font-bold">
          <LienInerte texte={libelle} />
        </span>
      )}
    </li>
  );
}

export async function PageSupport({
  ctx,
  support: s,
  suivant,
  etat,
}: {
  ctx: ContexteEspace;
  support: SupportRange;
  suivant: SupportRange | null;
  etat: Adresse;
}): Promise<React.JSX.Element> {
  // L'accord ne suit que la carte : sur la liste, `?accord=` seul veut dire « revenir à la carte ».
  const ici = {
    choix: etat.choix,
    support: s.cle,
    accord: s.genre === "carte" ? etat.accord : null,
  };
  const pages = await Pages({ ctx, s, enColonne: etat.voir === true });
  if (etat.voir) {
    return (
      <div data-voir={s.cle} className="mt-4">
        <a href={adresse(ctx, ici)} className={LIEN_RETOUR}>
          {`← ${T.tiroirs.retourSupport}`}
        </a>
        <h2 className="text-fg text-[24px] leading-tight font-extrabold">{s.titre}</h2>
        {pages}
        {s.genre === "affiche" ? <p className="mt-3 text-[18px]">{T.tiroirs.dosDansPdf}</p> : null}
      </div>
    );
  }
  const pdf = pdfDe(ctx, s);
  const console_ = ctx.mode === "console";
  const sansTelephone = (s.genre === "flyer" && !s.personne) || (s.genre === "a5" && !s.flyer.pdf);
  // La carte garde son écran complet (mention, trois PDF, guide) : c'est lui qui porte ses deux faces.
  const carte = s.genre === "carte" ? await CarteDeVisite({ ctx, carte: s.carte, q: "" }) : null;
  const actions = (
    <>
      {sansTelephone ? (
        <p data-sans-telephone="" className="mt-4 text-[18px] leading-relaxed">
          {T.flyers.sansTelephone}
        </p>
      ) : null}
      <ul className="mt-4 flex flex-wrap items-center gap-3">
        <Geste
          geste="voir"
          href={adresse(ctx, { ...ici, voir: true })}
          libelle={T.tiroirs.voir}
          icone="recherche"
          classe={CONTOUR}
        />
        {pdf ? (
          // Toute la largeur : le message et la consigne tiennent sous le bouton.
          <li className="w-full noscript:hidden">
            <BoutonEnvoyer
              key={pdf.bureau}
              pdf={pdf.bureau}
              nomFichier={nomNeutre(s)}
              textes={T.envoyer}
              icone={<Icone nom="partager" taille={22} />}
              classePlein={PLEIN}
              classeContour={CONTOUR}
            />
          </li>
        ) : null}
        {sansTelephone ? null : (
          <>
            <Geste
              geste="imprimer"
              href={console_ ? null : (pdf?.bureau ?? null)}
              libelle={T.tiroirs.imprimer}
              icone="imprimer"
              // Avec « Envoyer », c'est lui le seul bouton plein.
              classe={pdf ? CONTOUR : PLEIN}
              pdf
            />
            <Geste
              geste="faire-imprimer"
              href={console_ ? null : (pdf?.imprimeur ?? null)}
              libelle={T.tiroirs.faireImprimer}
              icone="telecharger"
              classe={CONTOUR}
              pdf={s.genre !== "carte"}
            />
          </>
        )}
      </ul>
      {s.genre === "carte" ? (
        <div id="commander-carte" className="sb-ancre mt-6">
          <h3 className="text-fg text-[20px] font-extrabold">{T.carte.guide}</h3>
          <ol className="mt-2 list-decimal pl-6 text-[18px] leading-relaxed">
            {T.carte.guideEtapes.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ol>
        </div>
      ) : pdf && s.genre === "a5" ? (
        // Le format diffère du reste (et du kit) : la consigne est dite ici, sans renvoi.
        <details className="mt-2">
          <summary className="min-h-[48px] cursor-pointer py-3 text-[18px] font-bold">
            {T.tiroirs.commentCommander}
          </summary>
          <p className="text-[18px] leading-relaxed">{T.a5.commander[s.flyer.format]}</p>
          <p className="text-[18px] leading-relaxed">{T.impression.etapes[1]}</p>
        </details>
      ) : pdf ? (
        <p className="mt-2">
          <a href={adresse(ctx, { choix: etat.choix }, "#bien-imprimer")} className={LIEN_RETOUR}>
            {T.tiroirs.commentCommander}
          </a>
        </p>
      ) : null}
    </>
  );
  const aDire = (
    <>
      <Bloc fond="peche" className="mt-6">
        <h3 className="text-[20px] font-extrabold">{T.tiroirs.dire}</h3>
        <blockquote data-a-dire="" className="mt-1 text-[22px] leading-snug font-bold">
          {`«\u00a0${s.aDire}\u00a0»`}
        </blockquote>
      </Bloc>

      {suivant ? (
        <p className="mt-4">
          <a
            href={adresse(ctx, { choix: etat.choix, support: suivant.cle })}
            data-suivant={suivant.cle}
            className={LIEN_RETOUR}
          >
            {`${T.tiroirs.suivant} : ${suivant.titre} →`}
          </a>
        </p>
      ) : null}
    </>
  );
  return (
    <div data-support={s.cle} className="mt-4">
      <a
        href={adresse(ctx, {
          choix: etat.choix,
          tiroir: s.tiroir === "apres" ? undefined : s.tiroir,
        })}
        className={LIEN_RETOUR}
      >
        {`← ${T.tiroirs.retour}`}
      </a>
      {carte ? (
        <>
          {/* La carte a son propre bouton plein (l'accord de la mention) : en contour quand « Envoyer » est là. */}
          <div data-ecran-carte="" className={pdf ? CARTE_EN_CONTOUR : undefined}>
            {carte}
          </div>
          {aDire}
          {actions}
        </>
      ) : (
        <>
          <h2 className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]">
            {s.titre}
          </h2>
          {s.genre === "a5" ? (
            <p className="text-fg-soft mt-1 text-[18px] leading-snug">
              {`${T.a5.format[s.flyer.format]}.`}
            </p>
          ) : s.genre === "flyer" ? (
            <p className="text-fg-soft mt-1 text-[18px] leading-snug">
              {`${s.flyer.phrase} ${T.flyers.format}.`}
            </p>
          ) : s.genre === "affiche" ? (
            <p className="text-fg-soft mt-1 text-[18px] leading-snug">{s.fiche.quand}</p>
          ) : null}
          {actions}
          {pages}
          {s.genre === "affiche" ? (
            <p className="mt-2 text-[18px]">{T.tiroirs.dosDansPdf}</p>
          ) : null}
          {aDire}
        </>
      )}
    </div>
  );
}
