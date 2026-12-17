// Carte d'une demande du régime « garde » (lot L6). Serveur, ZÉRO JavaScript client : l'heure limite est écrite en très
// gros, la jauge est une barre CSS qui se vide à chaque rechargement, « dans 2 h 15 » reste en petit. Deux boutons au
// plus (le plein = « Je l'ai eu », le contour = le message laissé), 56 px de haut, clavier : ce sont de vrais <button>.
import { formulaireGarde } from "./garde-actions";
import { dateCourte, type GardeEspace, vueCarteGarde } from "./garde-vue";
import { hhmm } from "./format";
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
  ton: "vert" | "or" | "peche" | "sable";
  icone: string;
  titre: string;
  ligne: string;
  pied?: string;
}) {
  const fond = {
    vert: "bg-sage-soft",
    or: "bg-sand",
    peche: "bg-terracotta-soft",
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
}: {
  garde: GardeEspace;
  creeAt: Date;
  maintenant: Date;
  id: string;
  /** `null` en console (lecture seule) : aucun bouton. */
  jeton: string | null;
  demandeId: string;
  telephone: string | null;
}) {
  const v = vueCarteGarde(garde, creeAt, maintenant, jeton !== null);
  const sinon = garde.gardeJusquAt
    ? T.sinonLimite(
        hhmm(garde.gardeJusquAt),
        dateCourte(new Date(creeAt.getTime() + 60 * 86_400_000)),
      )
    : null;
  return (
    <div>
      {telephone ? (
        <a
          href={`tel:${telephone}`}
          className={`text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 ${FOCUS}`}
        >
          <span aria-hidden="true">☎</span> {T.appeler} {telephone}
        </a>
      ) : null}

      {v.etat === "GARDEE" && v.limite ? (
        <div aria-live="polite" className="bg-sand mt-2 rounded-2xl p-4">
          <p className="text-fg-soft text-[18px] font-semibold">{T.gardeeJusqua}</p>
          <p className="text-fg mt-1 text-[44px] leading-none font-extrabold tracking-tight">
            {v.limite}
          </p>
          <div
            role="img"
            aria-label={`${T.gardeeJusqua} ${v.limite}`}
            className="border-border mt-3 h-[14px] overflow-hidden rounded-full border bg-white"
          >
            <div
              className="bg-terracotta h-full rounded-full"
              style={{ width: `${v.pourcentRestant}%` }}
            />
          </div>
          <p className="text-fg mt-2 text-[18px] font-semibold">{T.dans(v.restant ?? "")}</p>
        </div>
      ) : null}

      {v.pointFrise !== null ? <Frise point={v.pointFrise} /> : null}

      {v.boutons ? (
        <form action={formulaireGarde} className="mt-3 grid gap-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton ?? ""} />
          <input type="hidden" name="demandeId" value={demandeId} />
          <p className="text-fg-soft text-[18px] font-bold">{T.deuxChoix}</p>
          <button
            type="submit"
            name="choix"
            value="joint"
            className={`bg-terracotta border-terracotta min-h-[56px] rounded-xl border-2 px-4 text-[18px] font-bold text-white ${FOCUS}`}
          >
            {T.jeLAiEu}
          </button>
          <button
            type="submit"
            name="choix"
            value="message_laisse"
            className={`text-terracotta-deep border-terracotta min-h-[56px] rounded-xl border-2 bg-white px-4 text-[18px] font-bold ${FOCUS}`}
          >
            {T.messageLaisse}
          </button>
        </form>
      ) : null}

      {v.etat === "GARDEE" && sinon ? (
        <details className="border-border mt-3 rounded-xl border bg-white">
          <summary
            className={`flex min-h-[48px] cursor-pointer items-center px-4 text-[18px] font-bold ${FOCUS}`}
          >
            {T.etSiJeNeClique}
          </summary>
          <p className="px-4 pb-4 text-[18px]">{sinon}</p>
        </details>
      ) : null}

      {v.etat === "RESERVEE" && v.reserveeJusqua ? (
        <Etat
          ton="vert"
          icone="✓"
          titre={T.reservee(dateCourte(v.reserveeJusqua))}
          ligne={T.reserveeLigne}
        />
      ) : null}
      {v.etat === "RESERVEE_MESSAGE" && v.reserveeJusqua ? (
        <Etat
          ton="or"
          icone="✉"
          titre={T.messageEtat}
          ligne={T.messageLigne}
          pied={T.reservee(dateCourte(v.reserveeJusqua))}
        />
      ) : null}
      {v.etat === "NOUS_ESSAYONS_AUSSI" ? (
        <Etat ton="or" icone="☎" titre={T.nousEssayons} ligne={T.nousEssayonsLigne} />
      ) : null}
      {v.etat === "A_VERIFIER" ? (
        <Etat ton="sable" icone="•" titre={T.verifier} ligne={T.verifierLigne} />
      ) : null}
      {v.etat === "ANNULEE" ? (
        <Etat ton="sable" icone="–" titre={T.annulee} ligne={T.annuleeLigne} />
      ) : null}
      {v.etat === "REPRISE" ? (
        garde.repriseMotif === "indisponible" ? (
          <Etat ton="sable" icone="☾" titre={T.absence} ligne={T.absenceLigne} />
        ) : (
          <Etat
            ton="peche"
            icone="↻"
            titre={T.repriseTitre}
            ligne={T.repriseLigne}
            pied={`${garde.declarableLe ? `${T.repriseDeclarable(dateCourte(garde.declarableLe))} ` : ""}${T.repriseErreur}`}
          />
        )
      ) : null}
    </div>
  );
}
