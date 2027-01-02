import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import type { ContactPresente, EtatPresente } from "@/features/apporteurs-reseau/presentation-lien";
import {
  TEXTES_CARTE_PRESENTATION,
  type CartePresentation,
} from "@/features/apporteurs-reseau/supports/carte-presentation";

import { BoutonCopier } from "../../ma-page/BoutonCopier";

import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { EtatErreur } from "../blocs/EtatErreur";
import { EtatVide } from "../blocs/EtatVide";
import { CeQueVousTouchez } from "./CeQueVousTouchez";
import type { GainsPresentation } from "./lecture-gains-presentation";
import { messagesPresentation } from "./messages-presentation";

const TITRE = "Présenter un contact";
const PHRASE = "Une personne veut rejoindre le réseau ? Donnez-lui votre lien personnel.";
const ETATS: Readonly<Record<EtatPresente, string>> = {
  en_signature: "En signature",
  signe: "Signé",
};
const LIEN_FICHIER =
  "border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 px-5 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid";

function Messages({ lien }: { lien: string }) {
  return (
    <Carte>
      <h3 className="text-fg text-[20px] font-extrabold">Trois messages prêts</h3>
      <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">
        Copiez, ajustez si vous le souhaitez, puis envoyez vous-même à une personne que vous
        connaissez.
      </p>
      <ul className="divide-border mt-2 divide-y">
        {messagesPresentation(lien).map((m) => (
          <li key={m.cle} className="py-4">
            <h4 className="text-fg text-[18px] font-bold">{m.titre}</h4>
            <p className="bg-sand text-fg mt-2 rounded-xl p-4 text-[18px] leading-relaxed break-words whitespace-pre-line select-all">
              {m.texte}
            </p>
            <BoutonCopier texte={m.texte} libelle={m.copier} copie="Texte copié" />
          </li>
        ))}
      </ul>
    </Carte>
  );
}

/** Recto et verso à l'écran, puis les deux fichiers à enregistrer. */
function CarteEtQr({ carte }: { carte: CartePresentation }) {
  const face =
    "border-border bg-bg flex aspect-[85/55] w-full max-w-[340px] rounded-lg border p-4 text-fg";
  return (
    <Carte>
      <h3 className="text-fg text-[20px] font-extrabold">Votre carte et votre QR code</h3>
      <div className="mt-3 flex flex-wrap gap-4">
        <div className={`${face} flex-col justify-between`}>
          <p className="text-[18px] font-extrabold">Axion-IA.com</p>
          <div>
            <p className="font-serif text-[22px] leading-tight">
              {TEXTES_CARTE_PRESENTATION.titre}
            </p>
            <p className="text-terracotta-deep mt-1 text-[18px]">
              {TEXTES_CARTE_PRESENTATION.recto}
            </p>
          </div>
        </div>
        <div className={`${face} items-center gap-3`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- image `data:` fabriquée par le serveur */}
          <img
            src={carte.qr}
            alt="QR code de votre lien personnel"
            width={132}
            height={132}
            className="h-auto w-[45%] shrink-0"
          />
          <p className="min-w-0 text-[18px] leading-snug">
            {TEXTES_CARTE_PRESENTATION.verso} {TEXTES_CARTE_PRESENTATION.libre}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={carte.pdf} download={carte.nomPdf} className={LIEN_FICHIER}>
          Enregistrer la carte (PDF)
        </a>
        <a href={carte.qr} download={carte.nomQr} className={LIEN_FICHIER}>
          Enregistrer le QR code
        </a>
      </div>
    </Carte>
  );
}

/**
 * Lien personnel, messages prêts, carte avec QR et liste des contacts présentés (prénom, initiale, état).
 * Serveur ; seuls les boutons « Copier » ont du JavaScript, et les textes se sélectionnent sans lui.
 * Les données viennent de `presentation-lien.ts`, lues pour le SEUL apporteur de la page, la carte de
 * `fabriquerCartePresentation`. Lien `null` (désactivé) : ni message, ni carte. Réglage éteint : rien.
 * `erreur` : la lecture a échoué. Pas encore branché dans l'espace.
 */
export function PresenterUnContact(
  props:
    | { erreur: true; hrefReessayer: string }
    | {
        erreur?: false;
        lien: string | null;
        carte: CartePresentation | null;
        presentes: readonly ContactPresente[];
        /** `lireGainsPresentation` ; absent : la carte « Ce que vous touchez » n'est pas montrée. */
        gains?: {
          readonly lus: GainsPresentation | "erreur";
          readonly hrefReessayer: string;
          readonly hrefReglement: string | null;
        };
      },
): React.JSX.Element | null {
  if (!challengesCooptationActifs()) return null;
  if (props.erreur)
    return (
      <section id="presenter-un-contact" className="flex flex-col gap-4">
        <EnTeteSection titre={TITRE} phrase={PHRASE} />
        <EtatErreur href={props.hrefReessayer} />
      </section>
    );
  return (
    <section id="presenter-un-contact">
      {/* Replié : la page « Challenge » reste courte. Natif, sans JavaScript. */}
      <details className="group">
        <summary className="focus-visible:outline-terracotta flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          <EnTeteSection titre={TITRE} phrase={PHRASE} />
          <span
            aria-hidden="true"
            className="text-terracotta-deep shrink-0 text-[24px] font-extrabold group-open:rotate-180"
          >
            ⌄
          </span>
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          {props.gains ? (
            <CeQueVousTouchez
              gains={props.gains.lus}
              hrefReessayer={props.gains.hrefReessayer}
              hrefReglement={props.gains.hrefReglement}
            />
          ) : null}
          <Carte>
            <h3 className="text-fg text-[20px] font-extrabold">Votre lien personnel</h3>
            {props.lien ? (
              <>
                <p
                  data-lien-presentation=""
                  className="bg-sand text-fg mt-3 rounded-xl p-4 text-[18px] leading-relaxed break-all select-all"
                >
                  {props.lien}
                </p>
                <BoutonCopier texte={props.lien} libelle="Copier le lien" copie="Lien copié" />
                <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">
                  Copiez-le et envoyez-le vous-même à la personne. Il compte seulement si elle n’a
                  encore ni candidature ni contrat chez Axion-IA.com. Si plusieurs apporteurs la
                  présentent, c’est le premier lien enregistré qui compte.
                </p>
              </>
            ) : (
              <p className="text-fg mt-3 text-[18px] leading-relaxed">
                Votre lien n’est pas disponible. Écrivez-nous à contact@axion-ia.com.
              </p>
            )}
          </Carte>
          {props.lien ? <Messages lien={props.lien} /> : null}
          {props.lien && props.carte ? <CarteEtQr carte={props.carte} /> : null}
          {props.presentes.length === 0 ? (
            <EtatVide
              icone="partager"
              phrase="Aucun contact présenté pour le moment. Une personne apparaît ici quand son dossier est ouvert."
            />
          ) : (
            <Carte>
              <h3 className="text-fg text-[20px] font-extrabold">Vos contacts présentés</h3>
              <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">
                Une personne apparaît ici quand son dossier est ouvert.
              </p>
              <ul className="divide-border mt-2 divide-y">
                {props.presentes.map((c, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
                  >
                    <span className="text-fg min-w-0 text-[19px] font-bold break-words">
                      {c.prenom} {c.initiale}
                    </span>
                    <span className="text-fg-soft text-[18px]">{ETATS[c.etat]}</span>
                  </li>
                ))}
              </ul>
            </Carte>
          )}
        </div>
      </details>
    </section>
  );
}
