// The app's own menu and help texts. apps/web is not an ES module package, so its files
// arrive here as CommonJS and are read from the default export.
import * as helpModule from '../../apps/web/src/help/index'
import * as navModule from '../../apps/web/src/lib/nav'

const unwrap = <T>(m: T): T => (m as { default?: T }).default ?? m

export const { NAV } = unwrap(navModule)
export const { SCREEN_HELP, helpForPath, manualAnchor } = unwrap(helpModule)
export type { ScreenHelp } from '../../apps/web/src/help/types'
