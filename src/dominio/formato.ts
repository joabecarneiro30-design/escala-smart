import type { Comparacao, Dia, Etapa, Obra, Referencia } from './tipos'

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
  const etapas = obra.etapas.filter((e) => ref.etapaIds.includes(e.id))
  const { inicio, fim } = limites(etapas)
  return `${etapas.map((e) => e.nome).join(' + ')} (${dataLonga(inicio)} a ${dataLonga(fim)})`
}

function limites(etapas: Etapa[]) {
  return { inicio: etapas.map((e) => e.inicio).filter(Boolean).sort()[0] ?? '', fim: etapas.map((e) => e.fim).filter(Boolean).sort().at(-1) ?? '' }
}

/** Versão curta, para botão e títulos: várias etapas viram uma contagem. */
export function resumirReferencia(obra: Obra, ref: Referencia): string {
  if (ref.tipo === 'dia') return 'Um dia específico'
  if (ref.tipo === 'pico' || ref.etapaIds.length < 2) return descreverReferencia(obra, ref)
  const { inicio, fim } = limites(obra.etapas.filter((e) => ref.etapaIds.includes(e.id)))
  return `${ref.etapaIds.length} etapas (${dataCurta(inicio)} a ${dataCurta(fim)})`
}

export function rotuloStatus(c: Comparacao): string {
  if (c.status === 'FALTA') return `Falta ${-c.saldo}`
  if (c.status === 'EXCEDE') return `Excede ${c.saldo}`
  return { COMPLETO: 'Completo', 'NÃO PREVISTO': 'Não previsto', 'SEM USO': '–' }[c.status]
}
