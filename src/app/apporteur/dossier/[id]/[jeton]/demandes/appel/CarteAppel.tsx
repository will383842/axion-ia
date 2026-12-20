// Carte « appel réel » de l'espace apporteur. Composant serveur ; le seul JavaScript client est l'îlot (`IlotAppel` : décompte,
// bouton d'envoi, focus du bandeau). Les formulaires arrivent par les emplacements (`gestePrendre`, `gesteContact`, `gesteEssai`, `gesteMessage`).
// Un seul bouton plein par carte : la carte place gestePrendre OU gesteContact ; le reste est en liens de 48 px.
import type { ReactNode } from "react";

import { Echeance, FocusBandeau } from "./IlotAppel";
import {
  bandeauResultat,
  jourEtHeure,
  numeroGroupe,
  vueCarteAppel,
  type VueAppel,
} from "./appel-vue";
import type { AppelEspace, ResultatCarte } from "./contrat-appel";
import { TEXTES_APPEL as T } from "./textes-appel";

const FOCUS =
  "focus-visible:outline-mocha focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const ICONES: Record<VueAppel["etat"], string> = {
  offre: "•",
  pris: "☎",
  essai: "☎",
  contact: "✓",
  trop_tard: "•",
  reprise_equipe: "•",
  deja_prise: "•",
  pause: "•",
  inconnu: "•",
  non_prenable: "•",
  plus_disponible: "•",
  attribuee: "✓",
};

function Coordonnees({ v }: { v: VueAppel }) {
  const c = v.coordonnees;
  if (!c) return null;
  const lignes = [c.entreprise, c.contact, c.ville, c.email, c.message].filter(Boolean);
  const tel = c.telephone;
  if (lignes.length === 0 && !tel) return null;
  return (
    <div className="bg-sand grid gap-1 rounded-2xl p-4 text-[18px] [overflow-wrap:anywhere]">
      {c.entreprise ? <p className="text-fg font-extrabold">{c.entreprise}</p> : null}
      {c.contact ? <p>{c.contact}</p> : null}
      {c.ville ? <p>{c.ville}</p> : null}
      {tel && !v.lien.appeler && !v.sansTelephone ? <p>{numeroGroupe(tel)}</p> : null}
      {c.email ? <p>{c.email}</p> : null}
      {c.message ? (
        <p className="text-fg-soft">
          <span className="font-bold">{T.sonMessage}</span>
          {c.message}
        </p>
      ) : null}
    </div>
  );
}

/** « Jusqu'à … » : texte fixe. Le « dans … » qui suit est tenu à jour par `Echeance` (îlot), jamais annoncé. */
function Delai({ v }: { v: VueAppel }) {
  if (!v.delai) return null;
  return (
    <p className="bg-sand rounded-2xl p-4 text-[22px] leading-tight font-extrabold">
      {T.delaiJusqua(v.delai.jusqua)}
    </p>
  );
}

/** « Écrivez-nous » : toujours un vrai lien de 48 px. Sans adresse, la phrase n'est pas affichée. */
function PhraseEcrire({
  debut,
  lien,
  className,
}: {
  debut: string;
  lien: string;
  className?: string;
}) {
  if (!lien) return null;
  return (
    <p className={className}>
      {debut}
      <br />
      <a
        href={lien}
        className={`text-terracotta-deep inline-flex min-h-[48px] items-center font-bold underline underline-offset-4 ${FOCUS}`}
      >
        {T.ecrivezNous}
      </a>
    </p>
  );
}

function Secondaire({ children }: { children: ReactNode }) {
  return (
    <div data-lien-secondaire="" className="flex min-h-[48px] items-center text-[18px]">
      {children}
    </div>
  );
}

export function CarteAppel({
  appel,
  creeAt,
  maintenant,
  demandeId,
  peutAgir,
  resultat = null,
  gestePrendre,
  gesteContact,
  gesteEssai,
  gesteMessage,
  lienEcrire,
  lienSuite,
}: {
  appel: AppelEspace;
  creeAt: Date;
  maintenant: Date;
  demandeId: string;
  /** `false` en console (lecture seule) : aucun bouton ni lien d'action. */
  peutAgir: boolean;
  resultat?: ResultatCarte;
  gestePrendre?: ReactNode;
  gesteContact?: ReactNode;
  gesteEssai?: ReactNode;
  gesteMessage?: ReactNode;
  /** Adresse du lien « Écrivez-nous » : obligatoire. Vide : la phrase « Écrivez-nous » n'est pas affichée. */
  lienEcrire: string;
  /** Adresse de la suite d'une demande attribuée (fiche de l'entreprise) ; absent en console. */
  lienSuite?: string;
}) {
  const v = vueCarteAppel(appel, maintenant, peutAgir);
  const bandeau = bandeauResultat(resultat, v);
  const { jour, heure } = jourEtHeure(creeAt);
  const titreId = `titre-demande-${demandeId}`;
  const principal =
    v.principal === "prendre" ? gestePrendre : v.principal === "contact" ? gesteContact : null;

  const corpsPris =
    v.etat === "pris" || v.etat === "essai" ? (
      <>
        <Coordonnees v={v} />
        {v.etat === "pris" && v.fin ? <p className="text-fg font-bold">{T.prisLigne}</p> : null}
        {v.sansTelephone ? <p>{T.sansTelephone}</p> : null}
        {v.essai === "premier_avant" && v.fin ? (
          <p className="text-fg font-bold">
            {T.essai1(v.fin)}
            <br />
            {v.finInitiale ? T.essai1Autre(v.finInitiale) : T.essai1Repli}
          </p>
        ) : null}
        {v.essai === "premier_apres" && v.fin ? (
          <p className="text-fg font-bold">{T.essai1(v.fin)}</p>
        ) : null}
        {v.essai === "second" && v.fin ? (
          <p className="text-fg font-bold">{T.essai2(v.fin)}</p>
        ) : null}
        {v.rendezVous ? <p>{T.rendezVous(v.rendezVous)}</p> : null}
      </>
    ) : null;
  const liens = (
    <>
      {v.lien.appeler ? (
        <Secondaire>
          <a
            href={v.lien.appeler}
            className={`text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4 ${FOCUS}`}
          >
            <span aria-hidden="true">☎</span> {T.appeler}{" "}
            {numeroGroupe(v.coordonnees?.telephone ?? "")}
          </a>
        </Secondaire>
      ) : null}
      {v.lien.ecrire ? (
        <Secondaire>
          <a
            href={v.lien.ecrire}
            className={`text-terracotta-deep inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4 ${FOCUS}`}
          >
            <span aria-hidden="true">✉</span> {T.ecrire}
          </a>
        </Secondaire>
      ) : null}
      {v.lien.essai && gesteEssai ? <Secondaire>{gesteEssai}</Secondaire> : null}
      {v.etat === "essai" ? (
        v.messageEnvoyeLe ? (
          <p>{T.messageEnvoye(v.messageEnvoyeLe)}</p>
        ) : v.lien.message && gesteMessage ? (
          <Secondaire>{gesteMessage}</Secondaire>
        ) : null
      ) : null}
    </>
  );

  return (
    <section
      id={`demande-${demandeId}`}
      aria-labelledby={titreId}
      className="border-border grid min-w-0 scroll-mt-4 gap-3 rounded-2xl border bg-white p-4 text-[18px] leading-snug [overflow-wrap:anywhere]"
    >
      {bandeau ? (
        <p
          role={bandeau.role}
          tabIndex={-1}
          id={`resultat-demande-${demandeId}`}
          className={`rounded-xl border-2 p-3 text-[18px] font-bold ${
            bandeau.role === "alert" ? "border-terracotta bg-sand" : "border-sage bg-sage-soft"
          }`}
        >
          <span aria-hidden="true">{bandeau.role === "alert" ? "! " : "✓ "}</span>
          {bandeau.texte}
        </p>
      ) : null}
      {bandeau ? <FocusBandeau cible={`resultat-demande-${demandeId}`} /> : null}

      {v.test ? <p className="border-border rounded-xl border-2 p-3 font-bold">{T.test}</p> : null}

      <h3 id={titreId} className="text-fg text-[22px] leading-tight font-extrabold">
        {T.titre(jour, heure)}
      </h3>
      <p className="text-fg-soft flex items-center gap-2 font-semibold">
        <span aria-hidden="true">{ICONES[v.etat]}</span>
        {T.etatNom[v.etat]}
      </p>

      {v.etat === "offre" ? (
        <>
          <p className="text-fg font-bold">{T.offre}</p>
          {v.faits.length > 0 ? (
            <p>
              {v.faits.join(" · ")}
              <br />
              <span className="text-fg-soft">{T.faitsSource}</span>
            </p>
          ) : null}
          {v.besoin ? <p>{T.besoinClient(v.besoin)}</p> : null}
          {v.faits.length === 0 && !v.besoin ? <p>{T.faitsAbsents}</p> : null}
        </>
      ) : null}

      {v.actif && v.delai && appel.fin ? (
        <>
          <Delai v={v} />
          <Echeance
            finMs={appel.fin.getTime()}
            etapeMs={
              v.essai === "premier_avant" && appel.finInitiale ? appel.finInitiale.getTime() : null
            }
            maintenantServeurMs={maintenant.getTime()}
            texteInitial={T.delaiDans(v.delai.dans)}
          >
            <div className="grid gap-3 font-normal">
              {v.etat === "offre" ? <p className="text-fg-soft">{T.sansReponse}</p> : null}
              {corpsPris}
              {principal ? <div data-action-principale="">{principal}</div> : null}
              {liens}
            </div>
          </Echeance>
        </>
      ) : null}

      {v.etat === "contact" && v.contact ? (
        <>
          <Coordonnees v={v} />
          <p className="text-fg font-bold">
            {v.contact.suite === "reservee" && v.contact.jusqua
              ? T.contactReservee(v.contact.faitLe, v.contact.jusqua)
              : v.contact.suite === "fiche_a_completer"
                ? T.contactFiche
                : T.contactATrancher}
          </p>
          <PhraseEcrire debut={T.uneErreurDebut} lien={lienEcrire} className="text-fg-soft" />
        </>
      ) : null}

      {v.etat === "trop_tard" ? (
        <>
          <p className="text-fg font-bold">{T.tropTard}</p>
          <p className="text-fg-soft">{T.tropTardAutres}</p>
          {v.avaitEtePris ? <PhraseEcrire debut={T.tropTardPriseDebut} lien={lienEcrire} /> : null}
        </>
      ) : null}
      {v.etat === "reprise_equipe" || v.etat === "inconnu" ? (
        <p className="text-fg font-bold">
          {v.etat === "inconnu" && appel.contactNote ? T.contactNeutre : T.repriseEquipe}
        </p>
      ) : null}
      {v.etat === "attribuee" ? (
        <>
          <p className="text-fg font-bold">{T.attribuee}</p>
          <Coordonnees v={v} />
          {v.sansTelephone ? <p>{T.sansTelephone}</p> : null}
          {liens}
          {peutAgir && lienSuite ? (
            <div data-action-principale="">
              <a
                href={lienSuite}
                className={`bg-terracotta text-paper inline-flex min-h-[48px] items-center rounded-full px-6 font-bold ${FOCUS}`}
              >
                {T.attribueeSuite}
              </a>
            </div>
          ) : null}
        </>
      ) : null}
      {v.etat === "deja_prise" ? <p className="text-fg font-bold">{T.dejaPrise}</p> : null}
      {v.etat === "pause" ? <p className="text-fg font-bold">{T.pause}</p> : null}
      {v.etat === "non_prenable" ? <p className="text-fg font-bold">{T.nonPrenable}</p> : null}
      {v.etat === "plus_disponible" ? (
        <p className="text-fg font-bold">{T.plusDisponible}</p>
      ) : null}
    </section>
  );
}
