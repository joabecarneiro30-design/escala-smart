import type { Comparacao, Dia, Obra, Referencia } from './tipos'

export const numero = (n: number) => n.toLocaleString('pt-BR')
export const porcento = (n: number | null) => (n === null ? '–' : (n * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '%')
export const dataCurta = (d: Dia) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : '')
export const dataLonga = (d: Dia) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '')
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const diaDaSemana = (d: Dia) => SEMANA[new Date(d + 'T00:00:00Z').getUTCDay()]
export const fimDeSemana = (d: Dia) => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())
export const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`

export function descreverReferencia(obra: Obra, ref: Referencia): string {
  if (ref.tipo === 'pico') return 'Pico do contrato'
  if (ref.tipo === 'dia') return `${diaDaSemana(ref.dia)}, ${dataLonga(ref.dia)}`
  const e = obra.etapas.find((x) => x.id === ref.etapaId)
  return e ? `${e.nome} (${dataLonga(e.inicio)} a ${dataLonga(e.fim)})` : 'Etapa'
}

export function rotuloStatus(c: Comparacao): string {
  if (c.status === 'FALTA') return `Falta ${-c.saldo}`
  if (c.status === 'EXCEDE') return `Excede ${c.saldo}`
  return { COMPLETO: 'Completo', 'NÃO PREVISTO': 'Não previsto', 'SEM USO': '–' }[c.status]
}
