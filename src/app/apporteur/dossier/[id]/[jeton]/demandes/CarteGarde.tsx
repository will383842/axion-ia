// Carte d'une offre de priorité (décision du 17/12/2026). Serveur, ZÉRO JavaScript client : l'heure limite est écrite
// en gros, un seul bouton plein « Je prends cette demande » (56 px de haut, vrai <button>, clavier). Offre terminée :
// état neutre, sans badge ni date.
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { formulaireGarde } from "./garde-actions";
import { dateCourte, type GardeEspace, vueCarteGarde } from "./garde-vue";
import { TEXTES_GARDE as T } from "./textes-garde";

const FOCUS =
  "focus-visible:outline-mocha focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

function Frise({ point }: { point: number }) {
  return (
    <ol aria-label={T.friseNom} className="my-4 flex">
      {T.frise.map((nom, i) => (
        <li
          key={nom}
          aria-current={i === point ? "step" : undefined}
          className={`flex-1 text-center text-[18px] leading-tight ${
            i === point ? "text-fg font-extrabold" : "text-fg-soft font-semibold"
          }`}
        >
          <span
            aria-hidden="true"
            className={`mx-auto mb-1 block h-4 w-4 rounded-full border-[3px] ${
              i < point
                ? "bg-sage border-sage"
                : i === point
                  ? "bg-terracotta border-terracotta ring-terracotta-soft ring-4"
                  : "border-border bg-white"
            }`}
          />
          {nom}
        </li>
      ))}
    </ol>
  );
}

function Etat({
  ton,
  icone,
  titre,
  ligne,
  pied,
}: {
  ton: "vert" | "sable";
  icone: string;
  titre: string;
  ligne: string;
  pied?: string;
}) {
  const fond = {
    vert: "bg-sage-soft",
    sable: "bg-sand",
  }[ton];
  return (
    <div className={`${fond} mt-4 grid gap-2 rounded-2xl p-4`}>
      <span
        aria-hidden="true"
        className="text-terracotta-deep grid h-12 w-12 place-items-center rounded-full bg-white text-[26px] font-extrabold"
      >
        {icone}
      </span>
      <p className="text-fg text-[22px] leading-tight font-extrabold">{titre}</p>
      <p className="text-[18px]">{ligne}</p>
      {pied ? <p className="text-fg-soft text-[18px]">{pied}</p> : null}
    </div>
  );
}

export function CarteGarde({
  garde,
  creeAt,
  maintenant,
  id,
  jeton,
  demandeId,
  telephone,
  contactNom = null,
  email = null,
  rappelSouhaite = false,
  refusCode = null,
}: {
  garde: GardeEspace;
  creeAt: Date;
  maintenant: Date;
  id: string;
  /** `null` en console (lecture seule) : aucun bouton. */
  jeton: string | null;
  demandeId: string;
  /** Coordonnées du client : rendues SEULEMENT si la demande est acceptée (jamais pendant l'offre ni après). */
  telephone: string | null;
  contactNom?: string | null;
  email?: string | null;
  rappelSouhaite?: boolean;
  /** Code du dernier refus du serveur pour CETTE demande (adresse de retour) : une phrase, jamais un texte libre. */
  refusCode?: string | null;
}) {
  const v = vueCarteGarde(garde, creeAt, maintenant, jeton !== null);
  // Aucune coordonnée avant l'acceptation (G4) : garde-fou en plus de la lecture, qui ne les fournit pas non plus.
  const coordonneesVisibles = v.etat === "RESERVEE";
  return (
    <div>
      <p className="text-fg-soft text-[18px]">{rappelSouhaite ? T.rappelOui : T.rappelNon}</p>
      {coordonneesVisibles ? (
        <div className="mt-2 grid gap-1 text-[18px]">
          {contactNom ? <p>{contactNom}</p> : null}
          {telephone ? (
            <a
              href={`tel:${telephone}`}
              className={`text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 ${FOCUS}`}
            >
              <span aria-hidden="true">☎</span> {T.appeler} {telephone}
            </a>
          ) : null}
          {email ? <p>{email}</p> : null}
        </div>
      ) : null}

      {v.etat === "GARDEE" && v.limite ? (
        <div aria-live="polite" className="bg-sand mt-2 rounded-2xl p-4">
          <p className="text-fg text-[24px] leading-tight font-extrabold">
            {T.offreJusqua(v.limite)}
          </p>
        </div>
      ) : null}

      {v.pointFrise !== null ? <Frise point={v.pointFrise} /> : null}

      {refusCode ? (
        <p role="alert" className="bg-sand text-fg mt-3 rounded-2xl p-4 text-[18px] font-bold">
          {Object.hasOwn(T.refusParCode, refusCode)
            ? T.refusParCode[refusCode]
            : T.refusParCode.refus}
        </p>
      ) : null}

      {v.boutons && jeton === JETON_EMPRUNT ? (
        <p className="bg-sand text-fg mt-3 rounded-2xl p-4 text-[18px]">{T.refusParCode.emprunt}</p>
      ) : null}

      {v.boutons && jeton !== JETON_EMPRUNT ? (
        <form action={formulaireGarde} className="mt-3 grid gap-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton ?? ""} />
          <input type="hidden" name="demandeId" value={demandeId} />
          <button
            type="submit"
            name="choix"
            value="acceptee"
            className={`bg-terracotta border-terracotta min-h-[56px] rounded-xl border-2 px-4 text-[18px] font-bold text-white ${FOCUS}`}
          >
            {T.jePrends}
          </button>
        </form>
      ) : null}

      {v.etat === "GARDEE" && v.limite ? (
        <p className="text-fg-soft mt-3 text-[18px]">{T.siJeNePrendsPas}</p>
      ) : null}

      {v.etat === "RESERVEE" && v.reserveeJusqua ? (
        <Etat
          ton="vert"
          icone="✓"
          titre={T.reservee(dateCourte(v.reserveeJusqua))}
          ligne={T.reserveeLigne}
          pied={T.priseLigne}
        />
      ) : null}
      {v.siretATrouver ? (
        <Etat
          ton="vert"
          icone="✓"
          titre={T.siretATrouverTitre}
          ligne={T.siretATrouverLigne}
          pied={T.priseLigne}
        />
      ) : null}
      {v.dejaReservee ? (
        <Etat
          ton="vert"
          icone="✓"
          titre={T.dejaReserveeTitre}
          ligne={T.dejaReserveeLigne}
          pied={T.priseLigne}
        />
      ) : null}
      {v.doublon ? (
        <Etat
          ton="sable"
          icone="•"
          titre={T.doublonTitre}
          ligne={T.doublonLigne(garde.origineRecueAt ? dateCourte(garde.origineRecueAt) : null)}
        />
      ) : null}
      {v.etat === "REPRISE" && !v.doublon ? (
        <Etat ton="sable" icone="•" titre={T.termineeTitre} ligne={T.termineeLigne} />
      ) : null}
    </div>
  );
}
