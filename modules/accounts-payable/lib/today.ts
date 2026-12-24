// Today in El Salvador (UTC−6, no daylight saving), as AAAA-MM-DD.
export const today = () => new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10)
