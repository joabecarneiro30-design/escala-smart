import { chave } from '../dominio/calculo'
import type { Aba } from './grade'

export const texto = (ws: Aba, l: number, c: number) => String(ws.valor(l, c) ?? '').trim()

/** No Excel, data é o número de dias desde 30/12/1899. */
export function data(ws: Aba, l: number, c: number): string {
  const v = ws.valor(l, c)
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.floor(v - 25569) * 864e5).toISOString().slice(0, 10) : ''
  const t = String(v ?? '')
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (t.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '')
}
/** E hora é a fração do dia. */
export function hora(ws: Aba, l: number, c: number): string {
  const v = ws.valor(l, c)
  if (typeof v === 'number') {
    const min = Math.round((v % 1) * 1440)
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  }
  const m = String(v ?? '').match(/^(\d{1,2}):(\d{2})/)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}
export const matricula = (t: string) => (/^\d+(\.0+)?$/.test(t) ? String(parseInt(t, 10)) : '')

/** Procura o cabeçalho nas primeiras linhas; cada coluna é achada pelo início do texto. */
export function cabecalho(ws: Aba, colunas: string[], ate = 20): { linha: number; col: number[] } | null {
  for (let l = 1; l <= Math.min(ate, ws.linhas); l++) {
    const titulos: string[] = []
    for (let c = 1; c <= Math.min(ws.colunas, 60); c++) titulos.push(chave(texto(ws, l, c)))
    const col = colunas.map((n) => titulos.findIndex((t) => t.startsWith(n)) + 1)
    if (col.every((c) => c > 0)) return { linha: l, col }
  }
  return null
}
