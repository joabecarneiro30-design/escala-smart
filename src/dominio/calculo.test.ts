import { describe, expect, it } from 'vitest'
import {
  calcularMatriz, chave, comparar, etapasSimultaneas, previstoNasEtapas, extrairMatriculas, indexarEfetivo, resolverEscala, totalizar,
} from './calculo'
import type { LinhaEscala, Obra } from './tipos'

const linha = (mat: string, extra: Partial<LinhaEscala> = {}): LinhaEscala =>
  ({ id: mat + JSON.stringify(extra), mat, letra: 'ADM', entrada: '06:30', saida: '16:00', de: '', ate: '', os: '', obs: '', ...extra })

const obra = (escala: LinhaEscala[]): Obra => ({
  id: 'o', nome: 'Teste', contrato: '',
  funcoes: [{ id: 'mec', nome: 'Mecânico' }, { id: 'sol', nome: 'Soldador' }],
  etapas: [
    { id: 'e1', nome: 'Preparação', inicio: '2027-01-01', fim: '2027-01-03' },
    { id: 'e2', nome: 'Execução', inicio: '2027-01-03', fim: '2027-01-05' },
    { id: 'e3', nome: 'Vazia', inicio: '2027-02-01', fim: '2027-02-10' },
  ],
  quantidades: { e1: { mec: 2 }, e2: { mec: 1, sol: 3 } },
  depara: [
    { funcao: 'MECANICO MONTADOR', qqpId: 'mec', validar: false },
    { funcao: 'SOLDADOR RX', qqpId: 'sol', validar: false },
    { funcao: 'MEDICO', qqpId: null, validar: true },
  ],
  escala,
})
const efetivo = indexarEfetivo([
  { mat: '1', nome: 'A', funcao: ' Mecânico  Montador ' },
  { mat: '2', nome: 'B', funcao: 'SOLDADOR RX' },
  { mat: '3', nome: 'C', funcao: 'MEDICO' },
])
const rodar = (escala: LinhaEscala[]) => {
  const o = obra(escala)
  const r = resolverEscala(o, efetivo)
  return { o, r, m: calcularMatriz(o, r) }
}

describe('situação de cada linha', () => {
  it('segue a ordem da planilha', () => {
    const { r } = rodar([linha('1'), linha('1', { obs: 'x' }), linha('3'), linha('99'), linha('99', { obs: 'x' })])
    expect(r.map((x) => x.situacao)).toEqual(['OK', 'DUPLICADO', 'SEM CORRESPONDÊNCIA', 'NÃO CADASTRADO', 'NÃO CADASTRADO'])
  })
  it('quem sai e volta em outro período não é duplicado e conta uma vez no pico', () => {
    const { o, r, m } = rodar([linha('1', { ate: '2027-01-02' }), linha('1', { de: '2027-01-04' })])
    expect(r.every((x) => x.situacao === 'OK')).toBe(true)
    expect(comparar(o, r, m, { tipo: 'pico' })[0].real).toBe(1)
    expect(m.real.mec).toEqual([1, 1, 0, 1, 1])
  })
})

describe('previsto', () => {
  it('soma etapas sobrepostas no dia e ignora etapas vazias no calendário', () => {
    const { m } = rodar([])
    expect(m.dias.length).toBe(5)
    expect(m.previsto.mec).toEqual([2, 2, 3, 1, 1])
    expect(m.totalPrevisto).toEqual([2, 2, 6, 4, 4])
  })
  it('compara por pico, etapa e dia', () => {
    const { o, r, m } = rodar([linha('1'), linha('2', { de: '2027-01-04' })])
    expect(comparar(o, r, m, { tipo: 'pico' }).map((c) => [c.previsto, c.real, c.status])).toEqual([[3, 1, 'FALTA'], [3, 1, 'FALTA']])
    expect(comparar(o, r, m, { tipo: 'etapas', etapaIds: ['e1'] }).map((c) => [c.previsto, c.real])).toEqual([[2, 1], [0, 0]])
    expect(comparar(o, r, m, { tipo: 'dia', dia: '2027-01-05' }).map((c) => c.status)).toEqual(['COMPLETO', 'FALTA'])
  })
  it('soma etapas que coincidem e não conta duas vezes as que não coincidem', () => {
    const { o } = rodar([])
    o.etapas.push({ id: 'e4', nome: 'Depois', inicio: '2027-01-10', fim: '2027-01-12' })
    o.quantidades.e4 = { mec: 2, sol: 1 }
    const previsto = (ids: string[]) => o.funcoes.map((f) => previstoNasEtapas(o, ids, f.id))
    expect(previsto(['e1', 'e2'])).toEqual([3, 3]) // dia 03/01 em comum
    expect(previsto(['e1', 'e4'])).toEqual([2, 1]) // sem dia em comum
    expect(previsto(['e1', 'e2', 'e4'])).toEqual([3, 3])
    expect(etapasSimultaneas(o, ['e1']).map((e) => e.id)).toEqual(['e2'])
    expect(etapasSimultaneas(o, ['e4'])).toEqual([])
  })
  it('excesso em uma função não esconde a falta em outra', () => {
    const base = { funcao: { id: 'x', nome: 'x' }, porLetra: {}, status: 'FALTA' as const }
    const t = totalizar([{ ...base, previsto: 5, real: 2, saldo: -3 }, { ...base, previsto: 1, real: 4, saldo: 3 }])
    expect([t.saldo, t.vagas, t.excedentes]).toEqual([0, 3, 3])
  })
})

it('lê matrículas coladas, sem repetir', () => {
  expect(extrairMatriculas('19880\tFULANO\n17538; 19880, 00120')).toEqual(['19880', '17538', '120'])
})
it('compara nomes sem acento nem espaço sobrando', () => {
  expect(chave(' Mecânico  montador')).toBe('MECANICO MONTADOR')
})
