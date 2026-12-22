import { expect, it } from 'vitest'
import { atualizarObra, mesclarEfetivo } from '../dominio/obra'
import { dadosDeDemonstracao } from './demonstracao'
import { gerarPlanilha } from './exportarPlanilha'
import { ErroPlanilha, lerPlanilha } from './importarPlanilha'

it('o que sai em Excel volta igual na importação', async () => {
  const d = dadosDeDemonstracao()
  const o = d.obras[0]
  const { obra } = lerPlanilha(await gerarPlanilha(d, o, { tipo: 'pico' }))
  const id = new Map(obra!.funcoes.map((f) => [f.nome, f.id]))
  expect(obra!.nome).toBe(o.nome)
  expect(obra!.etapas.map(({ id: _, ...e }) => e)).toEqual(o.etapas.map(({ id: _, ...e }) => e))
  o.etapas.forEach((e, i) => o.funcoes.forEach((f) =>
    expect(obra!.quantidades[obra!.etapas[i].id][id.get(f.nome)!] ?? 0).toBe(o.quantidades[e.id][f.id] ?? 0)))
  expect(obra!.escala.map(({ id: _, ...l }) => l)).toEqual(o.escala.map(({ id: _, ...l }) => l))
})

it('arquivo que não é Excel dá um erro claro', () => {
  expect(() => lerPlanilha(new TextEncoder().encode('oi').buffer as ArrayBuffer)).toThrow(ErroPlanilha)
})

it('nova revisão preserva a escala e o de-para já resolvido', async () => {
  const d = dadosDeDemonstracao()
  const nova = lerPlanilha(await gerarPlanilha(d, d.obras[0], { tipo: 'pico' })).obra!
  const atual = d.obras[0]
  atual.depara.find((x) => x.funcao === 'OPERADOR DE GUINDASTE')!.qqpId = 'f12'
  const r = atualizarObra(atual, { ...nova, escala: [] }, true)
  expect(r.id).toBe('demo')
  expect(r.escala).toBe(atual.escala)
  const g = r.depara.find((x) => x.funcao === 'OPERADOR DE GUINDASTE')!
  expect(r.funcoes.find((f) => f.id === g.qqpId)?.nome).toBe('Operador Munck')
})

it('reimportar o efetivo não desfaz a função conferida', () => {
  const novo = [{ mat: '1', nome: 'A', funcao: 'MONTADOR', divergentes: ['LIDER'] }, { mat: '2', nome: 'B', funcao: 'PINTOR' }]
  expect(mesclarEfetivo([{ mat: '1', nome: 'A', funcao: 'LIDER' }, { mat: '3', nome: 'C', funcao: 'X' }], novo).map((p) => p.funcao)).toEqual(['LIDER', 'X', 'PINTOR'])
})
