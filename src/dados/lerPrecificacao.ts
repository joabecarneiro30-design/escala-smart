import { chave } from '../dominio/calculo'
import type { Etapa, FuncaoQQP, Obra } from '../dominio/tipos'
import type { Aba } from './grade'
import { novoId } from './id'

const limpar = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()
const ehData = (v: unknown): v is number => typeof v === 'number' && v > 30000 && v < 80000
const iso = (n: number) => new Date(Math.floor(n - 25569) * 864e5).toISOString().slice(0, 10)

/**
 * Lê a aba PRECIFICAÇÃO do modelo de orçamento. Cada etapa é um bloco de colunas:
 *   linha do título:  FUNÇÃO | nome da etapa
 *   linha seguinte:            INICIO  _  data  TERMINO  _  data
 *   abaixo:                    QUANT (uma linha por função)
 * Os blocos são achados pelos rótulos, não pela posição, para aguentar colunas a mais.
 */
export function lerPrecificacao(ws: Aba, abas: Aba[], avisos: string[], nomeArquivo = ''): Obra | null {
  const t = (l: number, c: number) => chave(limpar(ws.valor(l, c)))
  let topo = 0
  let cf = 0
  for (let l = 1; l <= Math.min(15, ws.linhas) && !topo; l++)
    for (let c = 1; c <= 8; c++) if (t(l, c) === 'FUNCAO') { topo = l; cf = c; break }
  if (!topo) return null

  const blocos: { c: number; quant: number }[] = []
  for (let c = cf + 1; c <= ws.colunas; c++) {
    if (t(topo + 1, c) !== 'INICIO') continue
    for (let l = topo + 2; l <= topo + 6; l++) if (t(l, c).startsWith('QUANT')) { blocos.push({ c, quant: l }); break }
  }
  if (!blocos.length) return null

  const primeira = Math.max(...blocos.map((b) => b.quant)) + 1
  const funcoes: (FuncaoQQP & { linhas: number[] })[] = []
  for (let l = primeira; l <= ws.linhas; l++) {
    const nome = limpar(ws.valor(l, cf))
    // A lista de pessoas acaba em uma linha vazia, no total ou no começo dos equipamentos.
    if (!nome || /^(SUB)?-?\s?TOTAL|^EQUIPAMENTOS/.test(chave(nome))) break
    const ja = funcoes.find((f) => chave(f.nome) === chave(nome))
    if (ja) ja.linhas.push(l)
    else funcoes.push({ id: novoId(), nome, linhas: [l] })
  }

  const etapas: Etapa[] = []
  const quantidades: Obra['quantidades'] = {}
  blocos.forEach(({ c }, i) => {
    const q: Record<string, number> = {}
    for (const f of funcoes) {
      const n = f.linhas.reduce((s, l) => { const v = ws.valor(l, c); return s + (typeof v === 'number' && v > 0 ? v : 0) }, 0)
      if (n) q[f.id] = n
    }
    if (!Object.keys(q).length) return // bloco reservado do modelo, sem uso
    const titulo = limpar(ws.valor(topo, c))
    const fimBloco = blocos[i + 1]?.c ?? c + 7
    const datas: number[] = []
    for (let k = c + 1; k < fimBloco; k++) { const v = ws.valor(topo + 1, k); if (ehData(v)) datas.push(v) }
    const nome = titulo && titulo !== '0' ? titulo : `Etapa ${i + 1}`
    const e: Etapa = { id: novoId(), nome, inicio: datas[0] ? iso(datas[0]) : '', fim: datas[1] ? iso(datas[1]) : '' }
    if (!e.inicio || !e.fim) avisos.push(`Etapa "${nome}" está sem data de início ou término. Preencha na tela Precificação.`)
    else if (e.fim < e.inicio) avisos.push(`Etapa "${nome}" termina antes de começar.`)
    if (Object.values(q).some((n) => !Number.isInteger(n))) avisos.push(`Etapa "${nome}" tem quantidade quebrada (com vírgula). Confira.`)
    etapas.push(e)
    quantidades[e.id] = q
  })
  if (!funcoes.length || !etapas.length) return null
  const { nome, contrato } = identificar(abas, nomeArquivo)
  return { id: novoId(), nome, contrato, etapas, quantidades, depara: [], escala: [], funcoes: funcoes.map(({ id, nome }) => ({ id, nome })) }
}

/** O título "CT 0000000000 - Nº00 - Descrição" fica no RESUMO; o nome do arquivo é a reserva. */
function identificar(abas: Aba[], nomeArquivo: string) {
  const candidatos: string[] = []
  const resumo = abas.find((a) => chave(a.nome) === 'RESUMO')
  if (resumo) for (let l = 1; l <= Math.min(20, resumo.linhas); l++) for (let c = 1; c <= Math.min(15, resumo.colunas); c++) candidatos.push(limpar(resumo.valor(l, c)))
  candidatos.push(limpar(nomeArquivo.replace(/\.xls\w$/i, '').replace(/_/g, ' ')))
  for (const x of candidatos) {
    const m = x.match(/^CT\s*(\d{6,})\s*[-–]?\s*(.*)$/i)
    if (m) return { contrato: m[1], nome: m[2] || `Contrato ${m[1]}` }
  }
  return { contrato: '', nome: candidatos.at(-1) || 'Obra importada' }
}
