import { chave } from '../dominio/calculo'
import type { CabecalhoEscala, Dia, LinhaEscala, Pessoa } from '../dominio/tipos'
import { cabecalho, data, hora, matricula, texto } from './celulas'
import type { Aba } from './grade'
import { novoId } from './id'

export interface EscalaLida {
  linhas: LinhaEscala[]
  /** Data do título: "DEZEMBRO (21/12/2026)". */
  data: Dia | ''
  cabecalho: CabecalhoEscala | null
  /** Nome e função que vieram ao lado da matrícula, para completar o cadastro. */
  pessoas: Pessoa[]
}

/** Lê a aba ESCALA do modelo semanal: título em cima, tabela com MAT., LETRA e HORÁRIO embaixo. */
export function lerEscala(ws: Aba): EscalaLida {
  const vazia: EscalaLida = { linhas: [], data: '', cabecalho: null, pessoas: [] }
  const h = cabecalho(ws, ['MAT', 'NOME', 'FUNCAO', 'OBSERVACOES', 'LETRA', 'HORARIO'])
  if (!h) return vazia
  const [cm, cn, cf, co, cl, ch] = h.col
  const sub = h.linha + 1
  let cos = 0, cde = 0, cate = 0
  for (let c = 1; c <= Math.min(ws.colunas, 40); c++) {
    const t = chave(texto(ws, sub, c)) || chave(texto(ws, h.linha, c))
    if (t === 'OS') cos = c
    if (t === 'DE') cde = c
    if (t === 'ATE') cate = c
    // No modelo semanal a coluna da OS não tem título; fica logo antes de RADAR NEURAL.
    if (t === 'RADAR NEURAL' && !cos && !texto(ws, sub, c - 1)) cos = c - 1
  }
  // "EQUIPE DE MECÂNICA" é uma célula mesclada: vale para todas as linhas que ela cobre.
  const obs = (l: number) => {
    const m = ws.mescladas.find(([l1, c1, l2, c2]) => l1 <= l && l <= l2 && c1 <= co && co <= c2)
    return texto(ws, m ? m[0] : l, m ? m[1] : co).replace(/\s+/g, ' ')
  }
  const linhas: LinhaEscala[] = []
  const pessoas: Pessoa[] = []
  for (let l = sub + 1; l <= ws.linhas; l++) {
    const t = texto(ws, l, cm)
    if (/^(COLAR DISTRIBUICAO|MATRICULA)/.test(chave(t))) break // bloco auxiliar abaixo da escala
    const mat = matricula(t)
    if (!mat) continue
    linhas.push({
      id: novoId(), mat, letra: texto(ws, l, cl).toUpperCase() || 'ADM',
      entrada: hora(ws, l, ch), saida: hora(ws, l, ch + 1),
      de: cde ? data(ws, l, cde) : '', ate: cate ? data(ws, l, cate) : '',
      os: cos ? texto(ws, l, cos).replace(/^OS\s*/i, '') : '', obs: obs(l),
    })
    const nome = texto(ws, l, cn)
    const funcao = texto(ws, l, cf).replace(/\s+/g, ' ')
    if (nome && funcao && !/^(PENDENTE|CADASTRAR)$/.test(chave(nome))) pessoas.push({ mat, nome, funcao })
  }
  return { linhas, pessoas, ...lerTitulo(ws, h.linha) }
}

function lerTitulo(ws: Aba, ate: number): Pick<EscalaLida, 'data' | 'cabecalho'> {
  for (let l = 1; l < ate; l++) {
    for (let c = 1; c <= Math.min(12, ws.colunas); c++) {
      const bruto = String(ws.valor(l, c) ?? '')
      if (!/escala de trabalho/i.test(bruto)) continue
      const d = bruto.match(/(\d{2})\/(\d{2})\/(\d{4})/)
      const os = bruto.match(/^\s*(?:OS\s*)?(\d+\.\d+)\s*[-–]\s*(.+)$/im)
      const plan = bruto.match(/^\s*PLANEJAMENTO:\s*(.+)$/im)
      return {
        data: d ? `${d[3]}-${d[2]}-${d[1]}` : '',
        cabecalho: os ? { os: os[1], titulo: os[2].trim(), planejamento: plan && !/^X+/.test(plan[1]) ? plan[1].trim() : '' } : null,
      }
    }
  }
  return { data: '', cabecalho: null }
}
