import type { Borders, Cell, Workbook, Worksheet } from 'exceljs'
import { ativoNoPeriodo, chave } from '../dominio/calculo'
import type { CabecalhoEscala, Dados, Dia, LinhaResolvida, Obra } from '../dominio/tipos'

/** Medidas e cores do modelo semanal usado na obra. */
export const ABA_HISTORICO = 'HISTÓRICO ESCALA'
export const AZUL = 'FF2F5496'
const CINZA_ESCURO = 'FF757171'
const CINZA = 'FFD0CECE'
const LARGURAS = [2.3, 1.9, 1.9, 15.6, 72.1, 58.3, 64.9, 19.6, 15.7, 15.7, 2.7, 2.7, 15.1, 38, 35, 35, 2.6]
const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO']

const fundo = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })
const fino = { style: 'thin' as const }
const medio = { style: 'medium' as const }
const duplo = { style: 'double' as const }
const contorno: Partial<Borders> = { top: fino, left: fino, bottom: fino, right: fino }
const centro = { horizontal: 'center' as const, vertical: 'middle' as const, wrapText: true }
const juntar = (c: Cell, b: Partial<Borders>) => { c.border = { ...c.border, ...b } }
const horaExcel = (h: string) => (h ? (Number(h.slice(0, 2)) * 60 + Number(h.slice(3))) / 1440 : null)

export function cabecalhoPadrao(obra: Obra): CabecalhoEscala {
  return obra.cabecalho ?? { os: obra.escala.find((l) => l.os)?.os ?? '', titulo: obra.nome.toUpperCase(), planejamento: '' }
}

/** O logotipo tem proporção aproximada de 3,55 para 1. */
export function porLogo(wb: Workbook, ws: Worksheet, logo: string | undefined, col: number, row: number, largura: number) {
  const m = logo?.match(/^data:image\/(png|jpeg);base64,/)
  if (m) ws.addImage(wb.addImage({ base64: logo!, extension: m[1] as 'png' | 'jpeg' }), { tl: { col, row } as never, ext: { width: largura, height: Math.round(largura / 3.55) } })
}

interface Opcoes {
  dia: Dia
  cabecalho: CabecalhoEscala
}

/** Desenha a aba ESCALA no modelo semanal (título, logotipo, faixa azul, equipes mescladas). */
export function desenharEscala(wb: Workbook, linhas: LinhaResolvida[], logo: string | undefined, { dia, cabecalho: cab }: Opcoes) {
  const ultima = 13 + Math.max(1, linhas.length)
  const fim = ultima + 2
  const ws = wb.addWorksheet('ESCALA', {
    views: [{ state: 'frozen', ySplit: 13, zoomScale: 70, showGridLines: false }],
    pageSetup: {
      orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
      // O ExcelJS só trava a coluna; o $ na linha evita uma área de impressão que se desloca.
      printArea: `B$2:L$${fim + 1}`, printTitlesRow: '12:13', margins: { left: 0.2, right: 0.2, top: 0.2, bottom: 0.2, header: 0, footer: 0 },
    },
  })
  LARGURAS.forEach((w, i) => { ws.getColumn(i + 1).width = w })
  ;[9.95, 12, 20.25, 35.1, 17.25, 21.75, 19.5, 74.25, 74.25, 74.25, 15, 24.95, 24.95].forEach((h, i) => { ws.getRow(i + 1).height = h })

  ws.mergeCells('C3:K5')
  Object.assign(ws.getCell('C3'), { value: 'ESCALA SEMANAL', font: { name: 'Calibri', size: 60, bold: true }, alignment: centro })
  ws.mergeCells('C6:K6')
  Object.assign(ws.getCell('C6'), { value: 'Prezados Colaboradores,', font: { name: 'Calibri', size: 16 }, alignment: { horizontal: 'right', vertical: 'middle' } })
  ws.mergeCells('C8:K10')
  const titulo = [
    `Segue abaixo escala de trabalho atualizada diariamente - ${MESES[Number(dia.slice(5, 7)) - 1]}  (${dia.slice(8)}/${dia.slice(5, 7)}/${dia.slice(0, 4)})`,
    [cab.os, cab.titulo].filter(Boolean).join(' - '),
    cab.planejamento && `PLANEJAMENTO: ${cab.planejamento}`,
  ].filter(Boolean).join('\n')
  Object.assign(ws.getCell('C8'), { value: titulo, font: { name: 'Calibri', size: 36, color: { argb: 'FFFFFFFF' } }, fill: fundo(AZUL), alignment: centro })
  porLogo(wb, ws, logo, 2.6, 3, 242)

  const titular = (ref: string, valor: string, tamanho = 16) =>
    Object.assign(ws.getCell(ref), { value: valor, font: { name: 'Calibri', size: tamanho, bold: true, color: { argb: 'FFFFFFFF' } }, fill: fundo(AZUL), alignment: centro, border: contorno })
  ;[['D', 'MAT.'], ['E', 'NOME'], ['F', 'FUNÇÃO'], ['G', 'OBSERVAÇÕES'], ['H', 'LETRA']].forEach(([c, t]) => { ws.mergeCells(`${c}12:${c}13`); titular(c + '12', t) })
  ws.mergeCells('I12:J12')
  titular('I12', 'HORÁRIO'); titular('I13', 'INICIO'); titular('J13', 'TERMINO')
  ;[['M', 'OS'], ['N', 'RADAR NEURAL'], ['O', 'DEMANDA'], ['P', 'OBSERVAÇÕES']].forEach(([c, t]) => titular(c + '13', t, 14))

  linhas.forEach((r, i) => {
    const l = ws.getRow(14 + i)
    l.height = 33.75
    const funcao = r.pessoa?.funcao ?? 'CADASTRAR'
    // Destaques do modelo: supervisão em cinza-escuro, liderança em cinza-claro.
    const chefia = /^SUPERVIS/.test(chave(r.linha.obs))
    const lider = /^(LIDER|ENCARREGADO|MESTRE)\b/.test(chave(funcao))
    const valores: [number, string | number | null][] = [
      [4, Number(r.linha.mat)], [5, r.pessoa?.nome ?? 'CADASTRAR'], [6, funcao], [7, r.linha.obs], [8, r.linha.letra],
      [9, horaExcel(r.linha.entrada)], [10, horaExcel(r.linha.saida)],
    ]
    for (const [c, v] of valores) {
      const cel = l.getCell(c)
      cel.value = v
      cel.font = { name: 'Calibri', size: 16, bold: chefia || lider || c === 7, color: { argb: chefia ? 'FFFFFFFF' : 'FF000000' } }
      cel.alignment = { ...centro, horizontal: c === 5 || c === 6 ? 'left' : 'center' }
      cel.border = contorno
      if (chefia || lider) cel.fill = fundo(chefia ? CINZA_ESCURO : CINZA)
      if (c > 8) cel.numFmt = 'h:mm'
    }
    const os = r.linha.os
    const demanda = os && (os === cab.os ? `OS ${os} - ${cab.titulo}` : `OS ${os}`)
    ;[[13, os], [14, demanda], [15, demanda]].forEach(([c, v]) => { l.getCell(c as number).value = v || null })
    l.getCell(17).value = 'x'
  })
  if (linhas.length)
    for (let n = 14; n <= ultima; n++) ws.getCell(`H${n}`).dataValidation = { type: 'list', allowBlank: true, showErrorMessage: false, formulae: ['"ADM,ADM NOITE,INT. DIA,INT. NOITE,A,B,C,D,EXTRA"'] }

  // Mesma observação em linhas seguidas vira uma célula só, como nas equipes do modelo.
  for (let i = 0; i < linhas.length;) {
    let j = i
    while (j + 1 < linhas.length && linhas[i].linha.obs && linhas[j + 1].linha.obs === linhas[i].linha.obs) j++
    if (j > i) ws.mergeCells(`G${14 + i}:G${14 + j}`)
    i = j + 1
  }

  ws.getRow(ultima + 1).height = 15
  ws.getRow(fim).height = 30
  Object.assign(ws.getCell(`J${fim}`), { value: 'Atenciosamente, o Planejamento.', font: { name: 'Calibri', size: 16, bold: true }, alignment: { horizontal: 'right', vertical: 'middle' } })

  // Moldura: linha média em volta do conteúdo (C a K) e dupla por fora (B a L).
  for (let n = 3; n <= fim; n++) { juntar(ws.getCell(`C${n}`), { left: medio }); juntar(ws.getCell(`K${n}`), { right: medio }) }
  for (let n = 2; n <= fim + 1; n++) { juntar(ws.getCell(`B${n}`), { left: duplo }); juntar(ws.getCell(`L${n}`), { right: duplo }) }
  for (let c = 2; c <= 12; c++) {
    juntar(ws.getRow(2).getCell(c), { top: duplo })
    juntar(ws.getRow(fim + 1).getCell(c), { bottom: duplo })
    if (c < 3 || c > 11) continue
    juntar(ws.getRow(3).getCell(c), { top: medio })
    juntar(ws.getRow(6).getCell(c), { bottom: medio })
    juntar(ws.getRow(8).getCell(c), { top: medio })
    juntar(ws.getRow(10).getCell(c), { bottom: medio })
    juntar(ws.getRow(fim).getCell(c), { bottom: medio })
  }
  return ws
}

/** Lista para a pergunta de nome dos formulários: a coluna FORMS junta matrícula, nome e função. */
export function desenharFare(wb: Workbook, linhas: LinhaResolvida[]) {
  const ws = wb.addWorksheet('FARE', { views: [{ state: 'frozen', ySplit: 1 }], pageSetup: { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' } })
  const vistas = new Set<string>()
  const pessoas = linhas.filter((r) => r.pessoa && !vistas.has(r.linha.mat) && vistas.add(r.linha.mat)).map((r) => r.pessoa!)
  const rows = pessoas.map((p, i) => {
    const n = i + 2
    return [Number(p.mat), p.nome, p.funcao, { formula: `CONCATENATE(A${n}," - ",B${n}," - ",C${n})`, result: `${p.mat} - ${p.nome} - ${p.funcao}` }]
  })
  ws.addTable({
    name: 'Tabela1', ref: 'A1', headerRow: true, style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: ['MAT', 'NOME', 'FUNÇÃO', 'FORMS'].map((name) => ({ name, filterButton: true })),
    rows: rows.length ? rows : [['', '', '', '']],
  })
  ;[11, 45, 36, 80].forEach((w, i) => {
    const col = ws.getColumn(i + 1)
    col.width = w
    col.alignment = { vertical: 'middle', horizontal: i ? 'left' : 'center' }
  })
  for (let c = 1; c <= 4; c++) Object.assign(ws.getRow(1).getCell(c), { alignment: centro, fill: fundo(AZUL), font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } } })
  ws.getRow(1).height = 22
  ws.addConditionalFormatting({
    ref: `C2:C${Math.max(2, rows.length + 1)}`,
    rules: ['ENCARREGADO', 'MESTRE', 'LIDER'].map((t, i) => ({
      type: 'expression' as const, priority: i + 1, formulae: [`ISNUMBER(SEARCH("${t}",C2))`],
      style: { fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb: 'FFFFEB9C' } }, font: { color: { argb: 'FF9C5700' } } },
    })),
  })
  return ws
}

/** Todas as linhas da escala, com entrada e saída de cada pessoa. Fica oculta. */
export function desenharHistorico(wb: Workbook, linhas: LinhaResolvida[]) {
  const ws = wb.addWorksheet(ABA_HISTORICO, { state: 'hidden', views: [{ state: 'frozen', ySplit: 2 }] })
  ws.getRow(1).values = ['MAT.', 'NOME', 'FUNÇÃO', 'OBSERVAÇÕES', 'LETRA', 'HORÁRIO', '', 'DE', 'ATÉ', 'OS']
  ws.getRow(2).values = ['', '', '', '', '', 'INICIO', 'TERMINO']
  ws.getRow(1).font = ws.getRow(2).font = { bold: true }
  linhas.forEach((r, i) => {
    const l = ws.getRow(3 + i)
    const d = (x: string) => (x ? new Date(x + 'T00:00:00Z') : null)
    l.values = [Number(r.linha.mat), r.pessoa?.nome ?? 'CADASTRAR', r.pessoa?.funcao ?? 'CADASTRAR', r.linha.obs, r.linha.letra, horaExcel(r.linha.entrada), horaExcel(r.linha.saida), d(r.linha.de), d(r.linha.ate), r.linha.os]
    l.getCell(6).numFmt = l.getCell(7).numFmt = 'h:mm'
    l.getCell(8).numFmt = l.getCell(9).numFmt = 'dd/mm/yyyy'
  })
  ;[10, 42, 34, 30, 12, 10, 10, 12, 12, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w })
  return ws
}

/** Arquivo só com a escala do dia, pronto para enviar ou imprimir. */
export async function gerarEscala(dados: Dados, resolvida: LinhaResolvida[], dia: Dia, cabecalho: CabecalhoEscala): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const linhas = escaladosNoDia(resolvida, dia)
  desenharEscala(wb, linhas, dados.logo, { dia, cabecalho })
  desenharFare(wb, linhas)
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

export const escaladosNoDia = (resolvida: LinhaResolvida[], dia: Dia) => resolvida.filter((r) => ativoNoPeriodo(r.linha, dia, dia))
