import type { Cell, Worksheet } from 'exceljs'
import {
  calcularMatriz, comparar, indexarEfetivo, resolverEscala, totalizar,
} from '../dominio/calculo'
import type { Dados, Obra, Referencia } from '../dominio/tipos'
import { descreverReferencia, rotuloStatus } from '../dominio/formato'

const COR = { titulo: 'FF0B4F5C', faixa: 'FFE3EAEB', falta: 'FFF8DDD7', completo: 'FFDDEFE2', excede: 'FFFBEBC8' }
const fundo = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })
const borda = { style: 'thin' as const, color: { argb: 'FFC5CFD1' } }

function titulo(ws: Worksheet, texto: string, sub: string) {
  ws.getCell('A1').value = texto
  ws.getCell('A1').font = { bold: true, size: 15, color: { argb: COR.titulo } }
  ws.getCell('A2').value = sub
}
function cabecalho(ws: Worksheet, linha: number, rotulos: string[]) {
  rotulos.forEach((r, i) => {
    const c = ws.getRow(linha).getCell(i + 1)
    c.value = r
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = fundo(COR.titulo)
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })
  ws.getRow(linha).height = 30
}
const contornar = (c: Cell) => { c.border = { top: borda, left: borda, bottom: borda, right: borda } }
const dataExcel = (d: string) => (d ? new Date(d + 'T00:00:00Z') : null)

/** Gera o mesmo conjunto de abas da planilha original, já calculado. */
export async function gerarPlanilha(dados: Dados, obra: Obra, ref: Referencia): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const resolvida = resolverEscala(obra, indexarEfetivo(dados.efetivo))
  const matriz = calcularMatriz(obra, resolvida)
  const comp = comparar(obra, resolvida, matriz, ref)
  const nomeQqp = new Map(obra.funcoes.map((f) => [f.id, f.nome]))
  const sub = [obra.contrato && `CT ${obra.contrato}`, obra.nome].filter(Boolean).join(' - ')

  const e = wb.addWorksheet('ESCALA', { views: [{ state: 'frozen', ySplit: 5 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0, paperSize: 9 } })
  titulo(e, 'ESCALA DE TRABALHO', sub)
  cabecalho(e, 4, ['MAT.', 'NOME', 'FUNÇÃO', 'LETRA', 'HORÁRIO', '', 'DE', 'ATÉ', 'OS', 'OBSERVAÇÕES', 'FUNÇÃO QQP'])
  cabecalho(e, 5, ['', '', '', '', 'INICIO', 'TERMINO', 'DE', 'ATÉ', 'OS', '', ''])
  e.mergeCells('E4:F4')
  resolvida.forEach((r, i) => {
    const l = e.getRow(6 + i)
    l.values = [
      Number(r.linha.mat), r.pessoa?.nome ?? 'CADASTRAR', r.pessoa?.funcao ?? 'CADASTRAR', r.linha.letra,
      r.linha.entrada, r.linha.saida, dataExcel(r.linha.de), dataExcel(r.linha.ate), r.linha.os, r.linha.obs,
      r.qqpId ? nomeQqp.get(r.qqpId)! : r.situacao,
    ]
    for (let c = 1; c <= 11; c++) contornar(l.getCell(c))
    l.getCell(7).numFmt = l.getCell(8).numFmt = 'dd/mm/yyyy'
    if (!r.qqpId) l.getCell(11).fill = fundo(COR.falta)
  })
  ;[10, 40, 34, 11, 10, 10, 12, 12, 12, 28, 40].forEach((w, i) => { e.getColumn(i + 1).width = w })

  const h = wb.addWorksheet('HISTOGRAMA QQP', { views: [{ state: 'frozen', ySplit: 4, xSplit: 1 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0, paperSize: 9 } })
  titulo(h, 'HISTOGRAMA DE EFETIVO: PRECIFICADO x REAL', `${sub} | ${descreverReferencia(obra, ref)}`)
  const letras = dados.turnos.map((t) => t.letra)
  cabecalho(h, 4, ['FUNÇÃO QQP', 'PREVISTO', 'REAL', 'SALDO', 'STATUS', '% ATEND.', ...letras])
  comp.forEach((c, i) => {
    const l = h.getRow(5 + i)
    l.values = [c.funcao.nome, c.previsto, c.real, c.saldo, rotuloStatus(c), c.previsto ? c.real / c.previsto : '-', ...letras.map((x) => c.porLetra[x] ?? 0)]
    for (let k = 1; k <= 6 + letras.length; k++) contornar(l.getCell(k))
    l.getCell(6).numFmt = '0%'
    if (c.status === 'FALTA') l.getCell(5).fill = fundo(COR.falta)
    if (c.status === 'COMPLETO') l.getCell(5).fill = fundo(COR.completo)
    if (c.status === 'EXCEDE' || c.status === 'NÃO PREVISTO') l.getCell(5).fill = fundo(COR.excede)
  })
  const t = totalizar(comp)
  const lt = h.getRow(5 + comp.length)
  lt.values = ['TOTAL', t.previsto, t.real, t.saldo, '', t.atendimento ?? '-', ...letras.map((x) => comp.reduce((s, c) => s + (c.porLetra[x] ?? 0), 0))]
  lt.font = { bold: true }
  lt.getCell(6).numFmt = '0%'
  for (let k = 1; k <= 6 + letras.length; k++) lt.getCell(k).fill = fundo(COR.faixa)
  h.getColumn(1).width = 58
  for (let k = 2; k <= 6 + letras.length; k++) h.getColumn(k).width = k === 5 ? 16 : 11

  const d = wb.addWorksheet('HISTOGRAMA DIÁRIO', { views: [{ state: 'frozen', ySplit: 4, xSplit: 2 }] })
  titulo(d, 'HISTOGRAMA DIÁRIO: PREVISTO POR FUNÇÃO', sub)
  cabecalho(d, 4, ['FUNÇÃO QQP', 'PICO', ...matriz.dias.map(() => '')])
  matriz.dias.forEach((x, i) => {
    const c = d.getRow(4).getCell(3 + i)
    c.value = dataExcel(x)
    c.numFmt = 'dd/mm'
    d.getColumn(3 + i).width = 7
  })
  obra.funcoes.forEach((f, i) => { d.getRow(5 + i).values = [f.nome, Math.max(0, ...matriz.previsto[f.id]), ...matriz.previsto[f.id]] })
  const fim = 5 + obra.funcoes.length
  d.getRow(fim).values = ['TOTAL PREVISTO', Math.max(0, ...matriz.totalPrevisto), ...matriz.totalPrevisto]
  d.getRow(fim + 1).values = ['TOTAL REAL', Math.max(0, ...matriz.totalReal), ...matriz.totalReal]
  d.getRow(fim).font = d.getRow(fim + 1).font = { bold: true }
  d.getColumn(1).width = 58
  if (matriz.dias.length)
    d.addConditionalFormatting({
      ref: `C5:${d.getColumn(2 + matriz.dias.length).letter}${fim - 1}`,
      rules: [{ type: 'colorScale', priority: 1, cfvo: [{ type: 'min' }, { type: 'max' }], color: [{ argb: 'FFFFFFFF' }, { argb: 'FF3B8C99' }] }],
    })

  // A base e o de-para vão junto para o arquivo poder ser importado de novo.
  const b = wb.addWorksheet('BASE PRECIFICAÇÃO', { views: [{ state: 'frozen', ySplit: 5, xSplit: 2 }] })
  titulo(b, 'BASE DE PRECIFICAÇÃO (quantidade por função e etapa)', `Fonte: ${sub}`)
  cabecalho(b, 3, ['#', 'FUNÇÃO QQP', ...obra.etapas.map((x) => x.nome)])
  b.getRow(4).values = ['', 'Início', ...obra.etapas.map((x) => dataExcel(x.inicio))]
  b.getRow(5).values = ['', 'Término', ...obra.etapas.map((x) => dataExcel(x.fim))]
  obra.etapas.forEach((_, i) => {
    b.getRow(4).getCell(3 + i).numFmt = b.getRow(5).getCell(3 + i).numFmt = 'dd/mm/yyyy'
    b.getColumn(3 + i).width = 18
  })
  obra.funcoes.forEach((f, i) => { b.getRow(6 + i).values = [i + 1, f.nome, ...obra.etapas.map((x) => obra.quantidades[x.id]?.[f.id] ?? 0)] })
  b.getColumn(2).width = 58

  const p = wb.addWorksheet('DE-PARA FUNÇÕES', { views: [{ state: 'frozen', ySplit: 3 }] })
  titulo(p, 'DE-PARA: FUNÇÃO PLAMONT → FUNÇÃO QQP', sub)
  cabecalho(p, 3, ['FUNÇÃO - PLAMONT', 'FUNÇÃO CT - EVENTUAL', 'ORIGEM'])
  obra.depara.forEach((x, i) => { p.getRow(4 + i).values = [x.funcao, x.qqpId ? nomeQqp.get(x.qqpId)! : '', x.validar ? 'Sugerido: VALIDAR' : ''] })
  ;[40, 58, 22].forEach((w, i) => { p.getColumn(i + 1).width = w })

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}
