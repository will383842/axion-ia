"use client"; // use-client: `React.lazy` n'isole un fichier que depuis un composant client.
// Client requis : `React.lazy` met l'écran « Mes outils » du nouvel espace (dessin, copie, téléchargement) dans
// son propre fichier, chargé seulement s'il est affiché. La page est commune à l'espace en service, qui ne le
// télécharge pas. `React.lazy` plutôt que `next/dynamic`, dont le chargeur alourdit la page.

import { lazy, Suspense, type ComponentProps } from "react";

import type { OutilsCommunicationV10 } from "./OutilsCommunicationV10";

const Ecran = lazy(async () => ({
  default: (await import("./OutilsCommunicationV10")).OutilsCommunicationV10,
}));

export function OutilsCommunicationV10Differe(
  props: ComponentProps<typeof OutilsCommunicationV10>,
) {
  return (
    <Suspense>
      <Ecran {...props} />
    </Suspense>
  );
}
