// Help texts of the app. One source for the "?" buttons, the F1 panel and the user manual.
// Texts are plain Spanish for office staff. Two marks: **bold** and `F10` (a key).

export type HelpTask = {
  // "Cómo …": what the user wants to do, e.g. 'Anular una partida'.
  title: string
  steps: string[]
  note?: string
}

export type ScreenHelp = {
  // Route of the screen, as in lib/nav.ts.
  path: string
  // What the screen is for, in one or two sentences.
  summary: string
  tasks?: HelpTask[]
  // By the exact label of the Field or Checkbox: puts a "?" beside it, also inside dialogs.
  fields?: Record<string, string>
  // By column title. Shown in the panel and in the manual only.
  columns?: Record<string, string>
  // Buttons outside the common action bar.
  buttons?: Record<string, string>
  // Warnings and rules worth knowing before using the screen.
  tips?: string[]
  questions?: { q: string; a: string }[]
  // Routes of related screens.
  related?: string[]
}
