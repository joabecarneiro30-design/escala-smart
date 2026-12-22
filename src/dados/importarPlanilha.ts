import { chave } from '../dominio/calculo'
import type { DePara, Etapa, FuncaoQQP, LinhaEscala, Obra, Pessoa } from '../dominio/tipos'
import { novoId } from './id'
import type { Aba } from './grade'
import { lerPasta } from './leitorExcel'
import { lerPrecificacao } from './lerPrecificacao'

export interface ResultadoImportacao {
  /** null quando a planilha só tem a lista de efetivo. */
  obra: Obra | null
  efetivo: Pessoa[]
  avisos: string[]
  /** 'precificacao' = modelo de orçamento: traz funções, etapas e quantidades, sem de-para nem escala. */
  origem: 'planilha' | 'precificacao'
}

export class ErroPlanilha extends Error {}

const texto = (ws: Aba, l: number, c: number) => String(ws.valor(l, c) ?? '').trim()

/** No Excel, data é o número de dias desde 30/12/1899. */
function data(ws: Aba, l: number, c: number): string {
  const v = ws.valor(l, c)
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.floor(v - 25569) * 864e5).toISOString().slice(0, 10) : ''
  const t = String(v ?? '')
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (t.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '')
}
/** E hora é a fração do dia. */
function hora(ws: Aba, l: number, c: number): string {
  const v = ws.valor(l, c)
  if (typeof v === 'number') {
    const min = Math.round((v % 1) * 1440)
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  }
  const m = String(v ?? '').match(/^(\d{1,2}):(\d{2})/)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}
const matricula = (t: string) => (/^\d+(\.0+)?$/.test(t) ? String(parseInt(t, 10)) : '')

type Livro = Aba[]
const PRINCIPAIS = ['EFETIVO', 'BASE PRECIFICACAO', 'DE-PARA FUNCOES', 'ESCALA', 'PRECIFICACAO', 'RESUMO']
const aba = (wb: Livro, nome: string) => wb.find((w) => chave(w.nome) === chave(nome))

/** Procura o cabeçalho nas primeiras linhas; cada coluna é achada pelo início do texto. */
function cabecalho(ws: Aba, colunas: string[], ate = 20): { linha: number; col: number[] } | null {
  for (let l = 1; l <= Math.min(ate, ws.linhas); l++) {
    const titulos: string[] = []
    for (let c = 1; c <= Math.min(ws.colunas, 60); c++) titulos.push(chave(texto(ws, l, c)))
    const col = colunas.map((n) => titulos.findIndex((t) => t.startsWith(n)) + 1)
    if (col.every((c) => c > 0)) return { linha: l, col }
  }
  return null
}

function lerEfetivo(wb: Livro, avisos: string[]): Pessoa[] {
  let ws = aba(wb, 'EFETIVO')
  let inicio = 1
  let [cm, cn, cf] = [1, 2, 3]
  if (!ws) {
    for (const w of wb) {
      const h = cabecalho(w, ['MAT', 'NOME', 'FUNCAO'])
      if (h) { ws = w; inicio = h.linha + 1; [cm, cn, cf] = h.col; break }
    }
  }
  if (!ws) return []
  const pessoas = new Map<string, Pessoa>()
  let repetidas = 0
  for (let l = inicio; l <= ws.linhas; l++) {
    const mat = matricula(texto(ws, l, cm))
    const nome = texto(ws, l, cn)
    if (!mat || !nome) continue
    const funcao = texto(ws, l, cf).replace(/\s+/g, ' ')
    const ja = pessoas.get(mat)
    if (!ja) { pessoas.set(mat, { mat, nome, funcao }); continue }
    repetidas++
    // Vale a primeira, como no PROCV; as diferentes ficam anotadas para conferência.
    if (funcao && chave(funcao) !== chave(ja.funcao) && !ja.divergentes?.some((f) => chave(f) === chave(funcao)))
      ja.divergentes = [...(ja.divergentes ?? []), funcao]
  }
  const lista = [...pessoas.values()]
  const divergentes = lista.filter((p) => p.divergentes).length
  if (repetidas) avisos.push(`${repetidas} linhas repetidas no efetivo foram unificadas por matrícula.`)
  if (divergentes) avisos.push(`${divergentes} matrículas aparecem com funções diferentes. Vale a primeira, como no Excel; confira na tela Efetivo.`)
  return lista
}

function lerObra(wb: Livro, avisos: string[]): Obra | null {
  const base = aba(wb, 'BASE PRECIFICAÇÃO')
  if (!base) return null
  const h = cabecalho(base, ['FUNCAO QQP'])
  if (!h) throw new ErroPlanilha('A aba BASE PRECIFICAÇÃO não tem a coluna "FUNÇÃO QQP" no cabeçalho.')
  const cf = h.col[0]
  const [lIni, lFim] = [h.linha + 1, h.linha + 2]

  const funcoes: (FuncaoQQP & { l: number })[] = []
  for (let l = h.linha + 3; l <= base.linhas; l++) {
    const nome = texto(base, l, cf)
    if (!nome || chave(nome) === 'TOTAL') break
    funcoes.push({ id: novoId(), nome, l })
  }
  const etapas: Etapa[] = []
  const quantidades: Obra['quantidades'] = {}
  let vazias = 0
  for (let c = cf + 1; c <= base.colunas; c++) {
    const nome = texto(base, h.linha, c)
    if (!nome) continue
    const q: Record<string, number> = {}
    for (const f of funcoes) {
      const n = Number(base.valor(f.l, c))
      if (Number.isFinite(n) && n > 0) q[f.id] = n
    }
    if (!Object.keys(q).length && /^ETAPA LIVRE/.test(chave(nome))) { vazias++; continue }
    const e: Etapa = { id: novoId(), nome, inicio: data(base, lIni, c), fim: data(base, lFim, c) }
    if (!e.inicio || !e.fim) avisos.push(`Etapa "${nome}" está sem data de início ou término.`)
    else if (e.fim < e.inicio) avisos.push(`Etapa "${nome}" termina antes de começar.`)
    etapas.push(e)
    quantidades[e.id] = q
  }
  if (!funcoes.length || !etapas.length) throw new ErroPlanilha('A aba BASE PRECIFICAÇÃO está sem funções ou sem etapas.')
  if (vazias) avisos.push(`${vazias} colunas "Etapa livre" sem quantidade foram ignoradas. Você cria etapas novas na tela Precificação.`)

  const porNome = new Map(funcoes.map((f) => [chave(f.nome), f.id]))
  const depara: DePara[] = []
  const dp = aba(wb, 'DE-PARA FUNÇÕES')
  if (dp) {
    const hd = cabecalho(dp, ['FUNCAO - PLAMONT', 'FUNCAO CT', 'ORIGEM'])
    const [c1, c2, c3] = hd?.col ?? [1, 2, 3]
    const vistas = new Set<string>()
    for (let l = (hd?.linha ?? 3) + 1; l <= dp.linhas; l++) {
      const funcao = texto(dp, l, c1).replace(/\s+/g, ' ')
      if (!funcao || vistas.has(chave(funcao))) continue
      vistas.add(chave(funcao))
      const qqpId = porNome.get(chave(texto(dp, l, c2))) ?? null
      depara.push({ funcao, qqpId, validar: chave(texto(dp, l, c3)).includes('VALIDAR') })
    }
    const sem = depara.filter((d) => !d.qqpId).length
    if (sem) avisos.push(`${sem} funções Plamont estão sem função QQP. Resolva na tela De-para.`)
  } else avisos.push('Aba DE-PARA FUNÇÕES não encontrada.')

  const fonte = texto(base, 2, 1).replace(/^Fonte:\s*/i, '').replace(/,\s*aba .*/i, '')
  const contrato = fonte.match(/CT\s*(\d{6,})/i)?.[1] ?? ''
  return {
    id: novoId(), contrato, etapas, quantidades, depara,
    nome: fonte.replace(/^CT\s*\d+\s*-\s*/i, '').trim() || 'Obra importada',
    funcoes: funcoes.map(({ id, nome }) => ({ id, nome })),
    escala: lerEscala(wb),
  }
}

function lerEscala(wb: Livro): LinhaEscala[] {
  const ws = aba(wb, 'ESCALA')
  const h = ws && cabecalho(ws, ['MAT', 'OBSERVACOES', 'LETRA', 'HORARIO'])
  if (!ws || !h) return []
  const [cm, co, cl, ch] = h.col
  const sub = h.linha + 1
  let cos = 0, cde = 0, cate = 0
  for (let c = 1; c <= Math.min(ws.colunas, 40); c++) {
    const t = chave(texto(ws, sub, c)) || chave(texto(ws, h.linha, c))
    if (t === 'OS') cos = c
    if (t === 'DE') cde = c
    if (t === 'ATE') cate = c
  }
  const linhas: LinhaEscala[] = []
  for (let l = sub + 1; l <= ws.linhas; l++) {
    const t = texto(ws, l, cm)
    if (/^(COLAR DISTRIBUICAO|MATRICULA)/.test(chave(t))) break // bloco auxiliar abaixo da escala
    const mat = matricula(t)
    if (!mat) continue
    linhas.push({
      id: novoId(), mat, letra: texto(ws, l, cl).toUpperCase() || 'ADM',
      entrada: hora(ws, l, ch), saida: hora(ws, l, ch + 1),
      de: cde ? data(ws, l, cde) : '', ate: cate ? data(ws, l, cate) : '',
      os: cos ? texto(ws, l, cos) : '', obs: texto(ws, l, co),
    })
  }
  return linhas
}

export function lerPlanilha(conteudo: ArrayBuffer, nomeArquivo = ''): ResultadoImportacao {
  let wb: Livro
  try {
    const bytes = new Uint8Array(conteudo)
    wb = lerPasta(bytes, (n) => PRINCIPAIS.includes(chave(n)))
    // Nenhuma aba conhecida: pode ser uma lista simples de efetivo. Aí olhamos todas.
    if (!wb.length) wb = lerPasta(bytes, () => true)
  } catch {
    throw new ErroPlanilha('Não consegui abrir o arquivo. Ele precisa ser .xlsb, .xlsx ou .xlsm e não pode ter senha.')
  }
  const avisos: string[] = []
  const preco = aba(wb, 'PRECIFICAÇÃO')
  if (preco && !aba(wb, 'BASE PRECIFICAÇÃO')) {
    // Neste modelo a aba EFETIVO é um quadro de quantidades, não a lista de pessoas.
    const obra = lerPrecificacao(preco, wb, avisos, nomeArquivo)
    if (!obra) throw new ErroPlanilha('Achei a aba PRECIFICAÇÃO, mas ela não segue o modelo: faltam a coluna FUNÇÃO, os blocos INICIO/TERMINO/QUANT ou as quantidades.')
    return { obra, efetivo: [], avisos, origem: 'precificacao' }
  }
  const efetivo = lerEfetivo(wb, avisos)
  const obra = lerObra(wb, avisos)
  if (!obra && !efetivo.length)
    throw new ErroPlanilha('Não achei a aba PRECIFICAÇÃO, a BASE PRECIFICAÇÃO nem uma lista com as colunas MAT, NOME e FUNÇÃO.')
  return { obra, efetivo, avisos, origem: 'planilha' }
}
