// Bloc « Donnez-lui envie de réserver une visio » : le lien personnel d'une déclaration et trois messages prêts à
// copier (e-mail, message court, LinkedIn). Composant SANS état propre : seul `BoutonCopier` est client.
//
// ⚠️ NON BRANCHÉ. Pour l'afficher sous une déclaration (dans `ListeDeclarations.tsx`, sans toucher
// `DeclarationEntreprise.tsx`), la page serveur doit, pour chaque déclaration, et SEULEMENT si
// `lienReservationActif()` : `const code = await assurerCodeReservation(presentationId)`, puis passer
// `lien={urlLienReservation(code)}`, `prenom`, `entreprise` et `prenomApporteur` à `<BlocLienReservation />`.
// `ListeDeclarations` est un composant qui reçoit déjà ses lignes : il faut y ajouter ces champs, ce qui dépasse
// l'import d'une ligne — c'est la branche à faire dans un lot suivant. Pas de compteur de validations ici.

import {
  messagesLienReservation,
  type DonneesMessages,
} from "@/features/apporteurs-reseau/messages-lien-reservation";

import { BoutonCopier } from "./ma-page/BoutonCopier";

function Message({ titre, texte, objet }: { titre: string; texte: string; objet?: string }) {
  return (
    <li className="border-border rounded-2xl border p-4">
      <h4 className="text-[20px] font-bold">{titre}</h4>
      {objet ? (
        <>
          <p className="mt-2 text-[18px]">
            <span className="font-bold">Objet : </span>
            {objet}
          </p>
          <BoutonCopier texte={objet} libelle="Copier l'objet" copie="Objet copié" />
        </>
      ) : null}
      <p className="mt-2 text-[18px] leading-relaxed whitespace-pre-line">{texte}</p>
      <BoutonCopier texte={texte} libelle="Copier le message" copie="Message copié" />
    </li>
  );
}

export function BlocLienReservation(props: DonneesMessages) {
  const m = messagesLienReservation(props);
  return (
    <section aria-labelledby="bloc-lien-reservation" className="mt-6">
      <h3 id="bloc-lien-reservation" className="text-[22px] font-bold">
        Donnez-lui envie de réserver une visio
      </h3>
      <p className="mt-2 text-[18px] leading-relaxed">
        Voici le lien personnel de cette déclaration. Il mène au Diagnostic IA d&apos;Axion-IA.com
        et rattache le rendez-vous à votre déclaration. Choisissez le message qui vous convient,
        copiez-le et envoyez-le vous-même.
      </p>
      <p className="mt-2 text-[18px] font-bold break-all">{props.lien}</p>
      <ul className="mt-4 grid gap-4">
        <Message titre="Par e-mail" objet={m.emailObjet} texte={m.emailTexte} />
        <Message titre="Message court" texte={m.court} />
        <Message titre="Sur LinkedIn" texte={m.linkedin} />
      </ul>
    </section>
  );
}
