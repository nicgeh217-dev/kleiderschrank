import type { Category } from './types';

export interface FoldTechnique {
  id: string;
  name: string;
  bestFor: Category[];
  description: string;
}

export const FOLD_TECHNIQUES: FoldTechnique[] = [
  { id: 'roll', name: 'Rollen', bestFor: ['top', 'bottom', 'underwear'],
    description: 'Eng aufrollen, knitterarm und platzsparend; ideal für T-Shirts, Jeans, Unterwäsche.' },
  { id: 'konmari', name: 'Datei-Falten', bestFor: ['top', 'bottom'],
    description: 'In flache Rechtecke falten und hochkant wie Akten stellen; man sieht alles auf einen Blick.' },
  { id: 'bundle', name: 'Bundle-Wrapping', bestFor: ['top', 'bottom', 'outer'],
    description: 'Teile um einen weichen Kern wickeln; reduziert Knitterfalten bei Hemden und Hosen.' },
  { id: 'shoe-stuff', name: 'Schuhe als Hohlraum', bestFor: ['shoes'],
    description: 'Schuhe an den Rand, Sohle nach außen; Socken und Kleinteile in die Schuhe stopfen.' },
  { id: 'vacuum', name: 'Vakuumbeutel', bestFor: ['outer', 'top'],
    description: 'Pullover und Jacken im Vakuumbeutel flachdrücken; spart bis zur Hälfte des Volumens.' },
];
