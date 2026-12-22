import { chave } from '../dominio/calculo'
import { aplicarEscala } from '../dominio/escala'
import type { DePara, Etapa, FuncaoQQP, Obra, Pessoa } from '../dominio/tipos'
import { novoId } from './id'
import type { Aba } from './grade'
import { lerEscala, type EscalaLida } from './lerEscala'
import { lerImagem, lerPasta } from './leitorExcel'
import { cabecalho, data, matricula, texto } from './celulas'
import { lerPrecificacao } from './lerPrecificacao'

export interface ResultadoImportacao {
  /** null quando a planilha só tem a lista de efetivo. */
  obra: Obra | null
  efetivo: Pessoa[]
  avisos: string[]
  /** 'precificacao' = modelo de orçamento: traz funções, etapas e quantidades, sem de-para nem escala. */
  origem: 'planilha' | 'precificacao' | 'escala'
  /** Aba ESCALA, quando existe e tem matrículas. */
  escala: EscalaLida | null
  logo: string | null
}

export class ErroPlanilha extends Error {}

type Livro = Aba[]
const PRINCIPAIS = ['EFETIVO', 'BASE PRECIFICACAO', 'DE-PARA FUNCOES', 'ESCALA', 'PRECIFICACAO', 'RESUMO', 'HISTORICO ESCALA']
const aba = (wb: Livro, nome: string) => wb.find((w) => chave(w.nome) === chave(nome))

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
    escala: [],
  }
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
    return { obra, efetivo: [], avisos, origem: 'precificacao', escala: null, logo: null }
  }
  const efetivo = lerEfetivo(wb, avisos)
  const obra = lerObra(wb, avisos)
  const folha = aba(wb, 'ESCALA')
  const lida = folha ? lerEscala(folha) : null
  const escala = lida?.linhas.length ? lida : null
  if (obra && lida) {
    // Arquivo gerado pelo sistema: o histórico vem na aba oculta, e a ESCALA visível (que pode ter sido editada) prevalece no dia dela.
    const antigo = aba(wb, 'HISTÓRICO ESCALA')
    const historico = antigo ? lerEscala(antigo).linhas : []
    obra.escala = historico.length && lida.data
      ? aplicarEscala(historico, lida.linhas, { vigencia: lida.data, encerrarAusentes: true }).escala
      : lida.linhas
    obra.cabecalho = lida.cabecalho ?? undefined
  }
  if (!obra && !efetivo.length && !escala)
    throw new ErroPlanilha('Não achei a aba PRECIFICAÇÃO, a BASE PRECIFICAÇÃO, uma ESCALA com matrículas nem uma lista com as colunas MAT, NOME e FUNÇÃO.')
  const logo = folha ? lerImagem(new Uint8Array(conteudo), (n) => chave(n) === 'ESCALA') : null
  return { obra, efetivo, avisos, escala, logo, origem: !obra && escala ? 'escala' : 'planilha' }
}
