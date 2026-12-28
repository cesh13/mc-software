// Prints the screen (and its preview) on a letter page turned sideways.
export function LandscapePage() {
  return <style>{'@page { size: letter landscape; margin: 0.5in; } html.print-preview { --sheet-width: 11in; --sheet-height: 8.5in; }'}</style>
}
