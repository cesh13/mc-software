// Catalogs published by Hacienda for the electronic documents (CAT-*), normativa 2.0.
// From the npm package sv-dte-catalogs (MIT), corrected on 24/12/2026 against Hacienda's
// own file (factura.gob.sv, catalogs v1.2): activities, customs offices and Cabañas.
import activities from './activities.json' with { type: 'json' }
import countries from './countries.json' with { type: 'json' }
import customs from './customs.json' with { type: 'json' }
import departments from './departments.json' with { type: 'json' }
import districts from './districts.json' with { type: 'json' }
import incoterms from './incoterms.json' with { type: 'json' }
import municipalities from './municipalities.json' with { type: 'json' }
import payments from './payments.json' with { type: 'json' }
import personDocuments from './personDocuments.json' with { type: 'json' }
import regimes from './regimes.json' with { type: 'json' }
import regimeTypes from './regimeTypes.json' with { type: 'json' }
import units from './units.json' with { type: 'json' }

// `parent`: department of a municipality or district.
export type MhCode = { code: string; name: string; parent?: string }

const CATALOGS = {
  activities, countries, customs, departments, districts, incoterms, municipalities, payments, personDocuments,
  regimes, regimeTypes, units,
} satisfies Record<string, MhCode[]>
export type MhCatalog = keyof typeof CATALOGS

export const isMhCatalog = (name: string): name is MhCatalog => Object.hasOwn(CATALOGS, name)
export const mhCatalog = (name: MhCatalog): readonly MhCode[] => CATALOGS[name]
export const mhName = (name: MhCatalog, code: string | null | undefined, parent?: string): string | null =>
  mhCatalog(name).find((c) => c.code === code && (parent === undefined || c.parent === parent))?.name ?? null
