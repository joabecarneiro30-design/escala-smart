import { expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { aproveitarDePara, atualizarObra, compararRevisao, mesclarEfetivo, numeroDaObra, sugerirDePara } from '../dominio/obra'
import { aplicarEscala } from '../dominio/escala'
import { indexarEfetivo, resolverEscala } from '../dominio/calculo'
import { gerarEscala } from './exportarEscala'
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
  // Volta com o histórico completo, mesmo a aba visível mostrando só um dia.
  const limpar = (e: typeof o.escala) => e.map(({ id: _, ...l }) => JSON.stringify(l)).sort()
  expect(limpar(obra!.escala)).toEqual(limpar(o.escala))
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

/** Monta um .xlsb mínimo, só com os registros que o leitor usa. */
function xlsb(abas: Record<string, (string | number | null)[][]>): ArrayBuffer {
  const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]
  const txt = (t: string) => [...u32(t.length), ...[...t].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]
  const f64 = (n: number) => [...new Uint8Array(new Float64Array([n]).buffer)]
  const reg = (tipo: number, corpo: number[]) => {
    const n = corpo.length
    return [...(tipo > 127 ? [(tipo & 127) | 128, tipo >> 7] : [tipo]), ...(n > 127 ? [(n & 127) | 128, n >> 7] : [n]), ...corpo]
  }
  const nomes = Object.keys(abas)
  const textos: string[] = []
  const celula = (v: string | number, c: number) => {
    const p = [...u32(c), ...u32(0)]
    if (typeof v === 'string') return reg(7, [...p, ...u32(textos.push(v) - 1)])
    return Number.isInteger(v) ? reg(2, [...p, ...u32((v << 2) | 2)]) : reg(9, [...p, ...f64(v), 0, 0])
  }
  const partes: Record<string, Uint8Array> = {}
  nomes.forEach((n, i) => {
    partes[`xl/worksheets/sheet${i + 1}.bin`] = new Uint8Array(abas[n].flatMap((l, r) => [...reg(0, u32(r)), ...l.flatMap((v, c) => (v === null ? [] : celula(v, c)))]))
  })
  partes['xl/workbook.bin'] = new Uint8Array(nomes.flatMap((n, i) => reg(156, [...u32(0), ...u32(i + 1), ...txt('rId' + (i + 1)), ...txt(n)])))
  partes['xl/sharedStrings.bin'] = new Uint8Array(textos.flatMap((t) => reg(19, [0, ...txt(t)])))
  partes['xl/_rels/workbook.bin.rels'] = strToU8(`<Relationships>${nomes.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.bin"/>`).join('')}</Relationships>`)
  return zipSync(partes).buffer as ArrayBuffer
}
const bloco = (nome: string | number, ini: number, fim: number) => ({ nome, datas: ['INICIO', null, ini, 'TERMINO', null, fim, 5] })
const modelo = (qMontador = 4) => {
  const b = [bloco('Preparação', 46405, 46414), bloco(0, 46418, 46425), bloco('Itens\n5.1 ', 46415, 46417.5)]
  const seis = [null, null, null, null, null, null]
  return xlsb({
    RESUMO: [[null], [null, 'CT 1234567890 - Nº7 - Obra Exemplo']],
    EFETIVO: [[1, 'isto não é', 'lista de pessoas']],
    'PRECIFICAÇÃO': [
      ['FUNÇÃO ', ...b.flatMap((x) => [x.nome, ...seis])],
      [null, ...b.flatMap((x) => x.datas)],
      [null, ...b.flatMap(() => ['QUANT', ...seis])],
      ['Montador', qMontador, 99, ...seis.slice(1), null, ...seis, 6],
      ['Auxiliar  de Apoio', 1, 88],
      ['TOTAL', 5],
      ['EQUIPAMENTOS'],
      ['Guindaste', 3],
    ],
  })
}

it('lê a precificação .xlsb: só pessoas, só etapas em uso', () => {
  const r = lerPlanilha(modelo())
  const o = r.obra!
  expect([r.origem, r.efetivo.length, o.nome, o.contrato]).toEqual(['precificacao', 0, 'Nº7 - Obra Exemplo', '1234567890'])
  expect(o.funcoes.map((f) => f.nome)).toEqual(['Montador', 'Auxiliar de Apoio'])
  expect(o.etapas.map((e) => [e.nome, e.inicio, e.fim])).toEqual([['Preparação', '2027-01-18', '2027-01-27'], ['Itens 5.1', '2027-01-28', '2027-01-30']])
  expect(o.etapas.map((e) => o.funcoes.map((f) => o.quantidades[e.id][f.id] ?? 0))).toEqual([[4, 1], [6, 0]])
})

it('precificação nova aproveita o de-para e sugere cargos de outro nível', () => {
  const o = lerPlanilha(modelo()).obra!
  const antiga = { ...lerPlanilha(modelo()).obra!, id: 'x' }
  antiga.depara = [{ funcao: 'MONTADOR', qqpId: antiga.funcoes[0].id, validar: false }]
  const r = sugerirDePara(aproveitarDePara(o, antiga), [{ mat: '1', nome: 'A', funcao: 'MONTADOR III' }, { mat: '2', nome: 'B', funcao: 'MEDICO' }])
  expect(r.id).toBe(o.id)
  expect(r.depara).toEqual([{ funcao: 'MONTADOR', qqpId: o.funcoes[0].id, validar: false }, { funcao: 'MONTADOR III', qqpId: o.funcoes[0].id, validar: true }])
})

it('mostra o que muda entre revisões e reconhece o número da obra', () => {
  const d = compararRevisao(lerPlanilha(modelo(4)).obra!, lerPlanilha(modelo(9)).obra!)
  expect(d).toEqual({ etapasNovas: [], etapasRemovidas: [], datas: [], quantidades: [{ funcao: 'Montador', etapa: 'Preparação', antes: 4, depois: 9 }] })
  expect(['Nº81 - Píer', 'N 81 x', 'N82 - Parada', 'Nova obra 5'].map((nome) => numeroDaObra({ nome }))).toEqual(['81', '81', '82', null])
})

it('escala do dia no modelo semanal volta com equipes mescladas, título e data', async () => {
  const d = dadosDeDemonstracao()
  const o = d.obras[0]
  o.escala = o.escala.slice(0, 6).map((l, i) => ({ ...l, de: '', ate: i === 5 ? '2027-03-01' : '', os: '100.01', obs: i === 0 ? 'SUPERVISÃO' : 'EQUIPE A' }))
  const x = await gerarEscala(d, resolverEscala(o, indexarEfetivo(d.efetivo)), '2027-03-15', { os: '100.01', titulo: 'OBRA', planejamento: 'FULANO' })
  const r = lerPlanilha(x)
  expect([r.origem, r.obra, r.escala!.data, r.escala!.cabecalho]).toEqual(['escala', null, '2027-03-15', { os: '100.01', titulo: 'OBRA', planejamento: 'FULANO' }])
  expect(r.escala!.linhas.map(({ id: _, ...l }) => l)).toEqual(o.escala.slice(0, 5).map(({ id: _, ...l }) => l))
  expect(r.escala!.pessoas[0]).toEqual({ mat: d.efetivo[0].mat, nome: d.efetivo[0].nome, funcao: d.efetivo[0].funcao })
})

it('escala nova guarda o histórico de quem entra e de quem sai', () => {
  const l = (mat: string, extra = {}) => ({ id: mat, mat, letra: 'ADM', entrada: '06:30', saida: '16:00', de: '', ate: '', os: '', obs: '', ...extra })
  const atual = [l('1'), l('2'), l('3', { de: '2027-01-20' }), l('4', { ate: '2027-01-05' }), l('5', { de: '2027-01-10' })]
  const arquivo = [l('6'), l('1', { letra: 'B' }), l('4'), l('6')]
  const r = aplicarEscala(atual, arquivo, { vigencia: '2027-01-10', encerrarAusentes: true })
  expect([r.entram, r.saem, r.mudam, r.repetidas]).toEqual([['6', '4'], ['2', '5'], ['1'], ['6']])
  expect(r.escala.map((x) => [x.mat, x.letra, x.de, x.ate])).toEqual([
    ['6', 'ADM', '2027-01-10', ''], ['1', 'B', '', ''], ['4', 'ADM', '2027-01-10', ''], // 4 voltou
    ['2', 'ADM', '', '2027-01-09'], ['3', 'ADM', '2027-01-20', ''], ['4', 'ADM', '', '2027-01-05'],
  ])
  expect(aplicarEscala(r.escala, arquivo, { vigencia: '2027-01-10', encerrarAusentes: true })).toMatchObject({ entram: [], saem: [], mudam: [], iguais: 3 })
  expect(aplicarEscala(atual, [], { vigencia: '', encerrarAusentes: false }).escala).toEqual(atual)
})

it('arquivo exportado mostra só ESCALA, HISTOGRAMA QQP e FARE', async () => {
  const { default: ExcelJS } = await import('exceljs')
  const d = dadosDeDemonstracao()
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await gerarPlanilha(d, d.obras[0], { tipo: 'dia', dia: '2027-03-20' }))
  expect(wb.worksheets.filter((w) => w.state === 'visible').map((w) => w.name)).toEqual(['ESCALA', 'HISTOGRAMA QQP', 'FARE'])
  const fare = wb.getWorksheet('FARE')!
  expect(fare.getRow(1).values).toEqual([, 'MAT', 'NOME', 'FUNÇÃO', 'FORMS'])
  const p = d.efetivo[0]
  expect(fare.getCell('D2').result).toBe(`${p.mat} - ${p.nome} - ${p.funcao}`)
})
