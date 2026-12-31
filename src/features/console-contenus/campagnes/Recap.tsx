// Récapitulatif de la nouvelle campagne (F159) : composant serveur. Il n'est QU'UN AFFICHAGE : les
// trois boutons renvoient les 5 champs en `hidden`, et l'action serveur recalcule tout.

import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import {
  affinerNouvelleCampagne,
  brouillonNouvelleCampagne,
  lancerNouvelleCampagne,
} from "./actions";
import { ConfirmationDepense } from "./ConfirmationDepense";
import type { EntreesNouvelle, Plan } from "./nouvelle-pure";
import { randomUUID } from "node:crypto";
import { lienConsole } from "../liens";

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const jourFr = (jour: string): string => FR_JOUR.format(new Date(`${jour}T12:00:00.000Z`));
const usd = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

function Caches({
  e,
  rythmeAffiche,
  relecture,
  guidesSeuls,
  maxUsd,
  jeton,
}: {
  e: EntreesNouvelle;
  rythmeAffiche: number;
  relecture: boolean;
  guidesSeuls: boolean;
  maxUsd: number;
  jeton: string;
}) {
  return (
    <>
      <input type="hidden" name="theme" value={e.theme} />
      {e.familles.map((f) => (
        <input key={f} type="hidden" name="famille" value={f} />
      ))}
      <input type="hidden" name="region" value={e.region ?? ""} />
      <input type="hidden" name="nombre" value={e.nombre} />
      <input type="hidden" name="rythme" value={e.rythme} />
      <input type="hidden" name="debut" value={e.debut} />
      <input type="hidden" name="rythmeAffiche" value={rythmeAffiche} />
      <input type="hidden" name="relectureAffiche" value={relecture ? "1" : "0"} />
      <input type="hidden" name="guidesSeulsAffiche" value={guidesSeuls ? "1" : "0"} />
      <input type="hidden" name="maxAffiche" value={maxUsd} />
      <input type="hidden" name="jeton" value={jeton} />
    </>
  );
}

export function Recap({
  adminPrefix,
  entrees,
  plan,
  peutLancer,
}: {
  adminPrefix: string;
  entrees: EntreesNouvelle;
  plan: Plan;
  /** Créer et lancer sont réservés aux administrateurs et aux éditeurs. */
  peutLancer: boolean;
}) {
  if (!plan.ok) {
    return (
      <section className="cc-nv-recap" aria-labelledby="nv-recap-titre">
        <h2 id="nv-recap-titre">Récapitulatif</h2>
        <p role="alert" className="cc-camp-erreur">
          <strong>Pas de campagne possible.</strong> {plan.message}
        </p>
      </section>
    );
  }
  const r = plan.recap;
  const jeton = randomUUID();
  const q = new URLSearchParams({ nouvelle: "1", theme: entrees.theme });
  for (const f of entrees.familles) q.append("famille", f);
  if (entrees.region) q.set("region", entrees.region);
  q.set("nombre", String(entrees.nombre));
  q.set("rythme", String(entrees.rythme));
  q.set("debut", entrees.debut);
  const modifier = `${lienConsole(adminPrefix, "campagnes")}?${q.toString()}#nouvelle`;
  return (
    <section className="cc-nv-recap" aria-labelledby="nv-recap-titre">
      <h2 id="nv-recap-titre">Récapitulatif</h2>
      <p>
        <strong>{r.resume}</strong>
      </p>
      <ul className="cc-nv-liste">
        {plan.campagnes.map((c) => (
          <li key={c.famille}>
            <strong>{c.famille === "guides" ? "Guides" : "Villes"}</strong> : {c.nombre} article
            {c.nombre > 1 ? "s" : ""} —{" "}
            {c.parType.map((l) => `${l.nombre} ${l.libelle}`).join(", ")}
            {c.famille === "villes"
              ? ` — ${c.villes.length} ville${c.villes.length > 1 ? "s, une seule fois chacune" : ""}`
              : ""}
            {c.famille === "villes" ? (
              <>
                <br />
                <span className="cc-camp-note">{c.villes.join(", ")}</span>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      <dl className="cc-nv-couts">
        <dt>Coût estimé</dt>
        <dd>{usd(r.coutEstimeUsd)} (n × 1,5 $)</dd>
        <dt>Maximum possible</dt>
        <dd>
          {usd(r.coutMaxUsd)} (n × {r.coutMaxParContenuUsd} $)
        </dd>
      </dl>
      <p>Le coût d&apos;écriture est payé même si vous refusez l&apos;article ensuite.</p>
      <p>
        Rythme réel : {r.rythmeReel} par jour (plafond commun {r.plafondGenerationJour} par jour,
        déjà {r.dejaUtiliseJour} utilisé{r.dejaUtiliseJour > 1 ? "s" : ""} par les autres
        campagnes). Début : {jourFr(r.debutJour)}. Fin estimée{" "}
        {r.finAuPlusTot ? "au plus tôt " : ""}: {jourFr(r.finEstimeeJour)}.
      </p>
      {r.relectureObligatoire ? (
        <p>Rien n&apos;est publié sans votre approbation.</p>
      ) : (
        <p role="alert" className="cc-nv-alerte">
          <strong>Attention.</strong> Publication automatique possible : la relecture n&apos;est pas
          obligatoire, des articles peuvent être publiés sans votre approbation.
        </p>
      )}
      {r.alertes.map((a) => (
        <p key={a} role="note" className="cc-nv-alerte">
          <strong>À savoir.</strong> {a}
        </p>
      ))}
      {peutLancer ? (
        <div className="cc-camp-actions">
          <form action={lancerNouvelleCampagne}>
            <Caches
              e={entrees}
              rythmeAffiche={r.rythmeReel}
              relecture={r.relectureObligatoire}
              guidesSeuls={r.guidesSeuls}
              maxUsd={r.coutMaxUsd}
              jeton={jeton}
            />
            <ConfirmationDepense avertissement={r.avertissement} />
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Lancement…">
              Lancer la campagne
            </SubmitButton>
          </form>
          <form action={brouillonNouvelleCampagne}>
            <Caches
              e={entrees}
              rythmeAffiche={r.rythmeReel}
              relecture={r.relectureObligatoire}
              guidesSeuls={r.guidesSeuls}
              maxUsd={r.coutMaxUsd}
              jeton={jeton}
            />
            <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Création…">
              Garder en brouillon
            </SubmitButton>
          </form>
          <a className="cc-btn cc-btn-s" href={modifier}>
            Modifier
          </a>
        </div>
      ) : (
        <p className="cc-camp-note">Votre rôle permet de lire, pas de créer une campagne.</p>
      )}
      {peutLancer ? (
        <form action={affinerNouvelleCampagne} className="cc-nv-affiner">
          <Caches
            e={entrees}
            rythmeAffiche={r.rythmeReel}
            relecture={r.relectureObligatoire}
            guidesSeuls={r.guidesSeuls}
            maxUsd={r.coutMaxUsd}
            jeton={jeton}
          />
          <SubmitButton className="cc-nv-lien" pendingLabel="Création…">
            Affiner dans l&apos;assistant complet →
          </SubmitButton>
        </form>
      ) : null}
    </section>
  );
}
