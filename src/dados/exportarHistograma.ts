import type { Borders, Cell, Workbook } from 'exceljs'
import { totalizar, type MatrizDiaria } from '../dominio/calculo'
import { dataLonga, descreverReferencia, numero, rotuloStatus } from '../dominio/formato'
import type { Comparacao, Dados, Obra, Referencia } from '../dominio/tipos'
import { AZUL, porLogo } from './exportarEscala'

const AZUL_ESCURO = 'FF1F3864'
const AZUL_CLARO = 'FFD9E2F3'
const ZEBRA = 'FFF5F7FB'
const COR = {
  falta: { fundo: 'FFF8D7DA', texto: 'FF9C1C28' },
  completo: { fundo: 'FFD5EDDB', texto: 'FF1E6B34' },
  excede: { fundo: 'FFFDEBC8', texto: 'FF8A5300' },
}
const fundo = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })
const linha = { style: 'thin' as const, color: { argb: 'FFBFC8D9' } }
const grade: Partial<Borders> = { top: linha, left: linha, bottom: linha, right: linha }
const centro = { horizontal: 'center' as const, vertical: 'middle' as const, wrapText: true }
const letraColuna = (n: number): string => (n > 26 ? letraColuna(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26))

interface Entrada { dados: Dados; obra: Obra; ref: Referencia; comp: Comparacao[]; matriz: MatrizDiaria; pendencias: number }

/**
 * Aba de apresentação: título, cartões com os totais e tabela por função.
 * Saldo, atendimento, situação e totais são fórmulas, então acompanham uma edição feita no Excel.
 */
export function desenharHistograma(wb: Workbook, { dados, obra, ref, comp, matriz, pendencias }: Entrada) {
  const emUso = comp.filter((c) => c.status !== 'SEM USO')
  const omitidas = comp.length - emUso.length
  const usadas = new Set(comp.flatMap((c) => Object.keys(c.porLetra)))
  const letras = [...new Set([...dados.turnos.map((t) => t.letra), ...usadas])].filter((l) => usadas.has(l))
  const t = totalizar(comp)

  // B e C formam a coluna da função; D a H, os números; de I em diante, uma por letra.
  const ultimaCol = 8 + letras.length
  const Z = letraColuna(ultimaCol)
  const topo = 13
  const ini = topo + 2
  const fim = ini + Math.max(1, emUso.length) - 1
  const lt = fim + 1
  const ws = wb.addWorksheet('HISTOGRAMA QQP', {
    properties: { tabColor: { argb: AZUL } },
    views: [{ state: 'frozen', ySplit: topo + 1, showGridLines: false, zoomScale: 85 }],
    pageSetup: {
      orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
      printArea: `B$2:${Z}$${lt + 1}`, printTitlesRow: `${topo}:${topo + 1}`,
      margins: { left: 0.3, right: 0.3, top: 0.35, bottom: 0.45, header: 0.2, footer: 0.2 },
    },
    headerFooter: { oddFooter: '&LEscala Smart&RPágina &P de &N' },
  })
  ;[2, 33, 33, 15, 15, 15, 15, 22, ...letras.map(() => 12)].forEach((w, i) => { ws.getColumn(i + 1).width = w })

  const pintar = (area: string, valor: Cell['value'], estilo: Partial<Pick<Cell, 'font' | 'fill' | 'alignment' | 'numFmt'>> & { borda?: Partial<Borders> }) => {
    const [a, b] = area.split(':')
    if (b && a !== b) ws.mergeCells(area)
    const c = ws.getCell(a)
    c.value = valor
    c.alignment = centro
    const { borda, ...resto } = estilo
    Object.assign(c, resto)
    if (borda) c.border = borda
    return c
  }
  const fonte = (size: number, bold = false, argb = 'FF1B2433') => ({ name: 'Calibri', size, bold, color: { argb } })

  // Título, com o logotipo à esquerda.
  ws.getRow(1).height = 8
  ;[2, 3].forEach((l) => { ws.getRow(l).height = 27 })
  pintar(`B2:${Z}3`, 'HISTOGRAMA DE EFETIVO', { font: fonte(26, true, AZUL_ESCURO) })
  porLogo(wb, ws, dados.logo, 1.15, 1.2, 190)
  ws.getRow(4).height = 30
  pintar(`B4:${Z}4`, [obra.nome, obra.contrato && `CT ${obra.contrato}`].filter(Boolean).join('  |  '), { font: fonte(16, true, 'FFFFFFFF'), fill: fundo(AZUL) })
  const comparacao = `Comparação: ${descreverReferencia(obra, ref)}`
  ws.getRow(5).height = 24 * Math.ceil(comparacao.length / 120)
  pintar(`B5:${Z}5`, comparacao, { font: fonte(13, true, AZUL_ESCURO), fill: fundo(AZUL_CLARO) })
  ws.getRow(6).height = 8

  // Cartões: o número grande é o que se lê primeiro.
  const soma = (c: string) => `SUM(${c}${ini}:${c}${fim})`
  const cartoes: { area: [string, string]; rotulo: string; formula: string; valor: number | string; cor: string; numFmt?: string }[] = [
    { area: ['B', 'B'], rotulo: 'PREVISTO', formula: soma('D'), valor: t.previsto, cor: AZUL_ESCURO },
    { area: ['C', 'C'], rotulo: 'REAL NA ESCALA', formula: soma('E'), valor: t.real, cor: AZUL_ESCURO },
    { area: ['D', 'E'], rotulo: 'VAGAS EM ABERTO', formula: `-SUMIF(F${ini}:F${fim},"<0")`, valor: t.vagas, cor: t.vagas ? COR.falta.texto : COR.completo.texto },
    { area: ['F', 'G'], rotulo: 'ACIMA DO PREVISTO', formula: `SUMIF(F${ini}:F${fim},">0")`, valor: t.excedentes, cor: t.excedentes ? COR.excede.texto : COR.completo.texto },
    { area: ['H', Z], rotulo: 'ATENDIMENTO', formula: `IF(D${lt}=0,"-",E${lt}/D${lt})`, valor: t.atendimento ?? '-', cor: AZUL_ESCURO, numFmt: '0%' },
  ]
  const moldura = { style: 'medium' as const, color: { argb: AZUL } }
  ws.getRow(7).height = 22
  ws.getRow(8).height = 46
  for (const c of cartoes) {
    const [a, b] = c.area
    pintar(`${a}7:${b}7`, c.rotulo, { font: fonte(12, true, 'FF4A5873'), fill: fundo(ZEBRA) })
    pintar(`${a}8:${b}8`, { formula: c.formula, result: c.valor }, { font: fonte(32, true, c.cor), fill: fundo(ZEBRA), numFmt: c.numFmt ?? '#,##0' })
    const [ca, cb] = [ws.getColumn(a).number, ws.getColumn(b).number]
    for (let k = ca; k <= cb; k++) {
      ws.getRow(7).getCell(k).border = { top: moldura, ...(k === ca && { left: moldura }), ...(k === cb && { right: moldura }) }
      ws.getRow(8).getCell(k).border = { bottom: moldura, ...(k === ca && { left: moldura }), ...(k === cb && { right: moldura }) }
    }
  }
  ws.getRow(9).height = 8

  // Dados gerais do contrato.
  const pico = Math.max(0, ...matriz.totalPrevisto)
  const diaPico = matriz.dias[matriz.totalPrevisto.indexOf(pico)]
  const faltando = emUso.filter((c) => c.status === 'FALTA').length
  const gerais: [string, string, string][] = [
    ['B', 'PERÍODO', matriz.dias.length ? `${dataLonga(matriz.dias[0])} a ${dataLonga(matriz.dias.at(-1)!)}` : '-'],
    ['C', 'MAIOR DIA PREVISTO', diaPico ? `${numero(pico)} pessoas em ${dataLonga(diaPico)}` : '-'],
    ['D:G', 'FUNÇÕES COM FALTA', `${faltando} de ${emUso.filter((c) => c.previsto).length} previstas`],
    [`H:${Z}`, 'PENDÊNCIAS NA ESCALA', pendencias ? `${pendencias} fora da conta` : 'Nenhuma'],
  ]
  ws.getRow(10).height = 18
  ws.getRow(11).height = 24
  for (const [cols, rotulo, valor] of gerais) {
    const [a, b = a] = cols.split(':')
    pintar(`${a}10:${b}10`, rotulo, { font: fonte(10, true, 'FF4A5873') })
    pintar(`${a}11:${b}11`, valor, { font: fonte(13, true) })
  }
  ws.getRow(12).height = 8

  // Tabela.
  const cab = (area: string, valor: string, cor = AZUL) => pintar(area, valor, { font: fonte(12, true, 'FFFFFFFF'), fill: fundo(cor), borda: grade })
  ws.getRow(topo).height = 24
  ws.getRow(topo + 1).height = 24
  cab(`B${topo}:C${topo + 1}`, 'FUNÇÃO QQP')
  ;[['D', 'PREVISTO'], ['E', 'REAL'], ['F', 'SALDO'], ['G', 'ATENDIDO'], ['H', 'SITUAÇÃO']].forEach(([c, r]) => cab(`${c}${topo}:${c}${topo + 1}`, r))
  if (letras.length) {
    cab(`I${topo}:${Z}${topo}`, letras.length > 1 ? 'REAL POR LETRA' : 'LETRA', AZUL_ESCURO)
    letras.forEach((l, i) => cab(`${letraColuna(9 + i)}${topo + 1}`, l, AZUL_ESCURO))
  }
  emUso.forEach((c, i) => {
    const n = ini + i
    const cor = i % 2 ? { fill: fundo(ZEBRA) } : {}
    ws.getRow(n).height = c.funcao.nome.length > 62 ? 36 : 23
    const cel = (area: string, v: Cell['value'], bold = false, numFmt?: string) => pintar(area, v, { font: fonte(12, bold), borda: grade, ...cor, ...(numFmt && { numFmt }) })
    cel(`B${n}:C${n}`, c.funcao.nome, true)
    cel(`D${n}`, c.previsto)
    cel(`E${n}`, c.real, true)
    cel(`F${n}`, { formula: `E${n}-D${n}`, result: c.saldo }, false, '+0;-0;0')
    cel(`G${n}`, { formula: `IF(D${n}=0,"-",E${n}/D${n})`, result: c.previsto ? c.real / c.previsto : '-' }, false, '0%')
    cel(`H${n}`, {
      formula: `IF(D${n}=0,IF(E${n}=0,"-","Não previsto"),IF(F${n}<0,"Falta "&-F${n},IF(F${n}>0,"Excede "&F${n},"Completo")))`,
      result: rotuloStatus(c),
    }, true)
    letras.forEach((l, k) => cel(`${letraColuna(9 + k)}${n}`, c.porLetra[l] ?? 0, false, '0;-0;"-"'))
  })

  const total = (area: string, v: Cell['value'], numFmt?: string) => pintar(area, v, { font: fonte(13, true, 'FFFFFFFF'), fill: fundo(AZUL), borda: grade, ...(numFmt && { numFmt }) })
  ws.getRow(lt).height = 28
  total(`B${lt}:C${lt}`, 'TOTAL')
  total(`D${lt}`, { formula: soma('D'), result: t.previsto }, '#,##0')
  total(`E${lt}`, { formula: soma('E'), result: t.real }, '#,##0')
  total(`F${lt}`, { formula: soma('F'), result: t.saldo }, '+#,##0;-#,##0;0')
  total(`G${lt}`, { formula: `IF(D${lt}=0,"-",E${lt}/D${lt})`, result: t.atendimento ?? '-' }, '0%')
  total(`H${lt}`, '')
  letras.forEach((l, k) => {
    const c = letraColuna(9 + k)
    total(`${c}${lt}`, { formula: soma(c), result: comp.reduce((s, x) => s + (x.porLetra[l] ?? 0), 0) }, '#,##0')
  })
  ws.getRow(lt + 1).height = 20
  const notas = [
    ref.tipo === 'pico' && t.previsto !== pico && `O previsto soma o pico de cada função, que pode cair em dias diferentes; o maior dia tem ${numero(pico)}.`,
    ref.tipo === 'etapas' && ref.etapaIds.length > 1 && 'Etapas que coincidem no calendário são somadas; entre as que não coincidem, vale o maior dia.',
    omitidas > 0 && `${omitidas} funções sem previsão e sem pessoal não aparecem.`,
  ].filter(Boolean).join(' ')
  pintar(`B${lt + 1}:${Z}${lt + 1}`, notas, { font: { ...fonte(10, false, 'FF5B6880'), italic: true } })

  const regra = (texto: string, c: { fundo: string; texto: string }, priority: number) => ({
    type: 'expression' as const, priority, formulae: [`LEFT($H${ini},${texto.length})="${texto}"`],
    style: { fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb: c.fundo } }, font: { bold: true, color: { argb: c.texto } } },
  })
  ws.addConditionalFormatting({
    ref: `H${ini}:H${fim}`,
    rules: [regra('Falta', COR.falta, 1), regra('Completo', COR.completo, 2), regra('Excede', COR.excede, 3), regra('Não previsto', COR.excede, 4)],
  })
  return ws
}
