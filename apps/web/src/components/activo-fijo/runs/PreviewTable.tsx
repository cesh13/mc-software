import type { FaPreview } from '@accounting/shared'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'

// What the run will post. An asset with months left behind can catch up in this run.
export function PreviewTable({ preview, catchUp, onCatchUp }: { preview: FaPreview; catchUp: string[]; onCatchUp: (ids: string[]) => void }) {
  const late = preview.lines.filter((l) => l.missed > 0)
  const chosen = new Set(catchUp)
  const toggle = (id: string) => onCatchUp(chosen.has(id) ? catchUp.filter((x) => x !== id) : [...catchUp, id])
  const all = late.length > 0 && late.every((l) => chosen.has(l.assetId))
  return (
    <div>
      {late.length > 0 && (
        <p className="mb-1 text-sm text-gray-700">
          {late.length === 1 ? 'Hay un activo con meses atrasados.' : `Hay ${late.length} activos con meses atrasados.`} Marque los que desee poner al día en esta partida.
        </p>
      )}
      <Table aria-label="Depreciación por generar">
        <thead>
          <tr>
            <Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-40">Clasificación</Th><Th className="w-24">Cuota</Th>
            <Th className="w-28">Cta. de cargo</Th><Th className="w-28">Cta. de abono</Th><Th className="w-20">C. costo</Th>
            {late.length > 0 && (
              <Th className="w-40">
                <label className="inline-flex items-center gap-1">
                  <input type="checkbox" checked={all} onChange={() => onCatchUp(all ? [] : late.map((l) => l.assetId))} /> Poner al día
                </label>
              </Th>
            )}
            <Th className="w-28 text-right">Valor</Th>
          </tr>
        </thead>
        <tbody>
          {preview.lines.map((l) => (
            <tr key={l.assetId}>
              <Td className="font-mono text-xs">{l.assetCode}</Td><Td>{l.assetName}</Td><Td>{l.categoryName}</Td>
              <Td className="tabular-nums">{l.installmentNo} de {l.lifeMonths ?? ''}</Td>
              <Td className="font-mono text-xs">{l.expenseAccountCode ?? ''}</Td><Td className="font-mono text-xs">{l.accumAccountCode ?? ''}</Td>
              <Td className="font-mono text-xs">{l.costCenterCode ?? ''}</Td>
              {late.length > 0 && (
                <Td>
                  {l.missed > 0 && (
                    <label className="inline-flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={chosen.has(l.assetId)} onChange={() => toggle(l.assetId)} />
                      {l.missed === 1 ? '1 mes atrasado' : `${l.missed} meses atrasados`}
                    </label>
                  )}
                </Td>
              )}
              <MoneyTd value={l.amount} showZero />
            </tr>
          ))}
          <tr>
            <Td colSpan={late.length > 0 ? 8 : 7} className="text-right font-semibold">Total ({preview.lines.length} activos)</Td>
            <MoneyTd value={preview.total} bold showZero />
          </tr>
        </tbody>
      </Table>
    </div>
  )
}
