import { strFromU8, unzipSync } from 'fflate'

/**
 * Leitor enxuto de .xlsx: devolve só valores (de fórmula, o resultado salvo pelo Excel).
 * Existe porque o ExcelJS falha em pastas de trabalho com gráficos, e porque assim
 * só as abas pedidas são descompactadas.
 */
export type Valor = string | number | null

export interface Aba {
  nome: string
  linhas: number
  colunas: number
  valor(linha: number, coluna: number): Valor
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodificar = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (t, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTIDADES[e] ?? t))
const atributo = (tag: string, nome: string) => {
  const m = tag.match(new RegExp(`(?:^|\\s)${nome}="([^"]*)"`))
  return m ? decodificar(m[1]) : undefined
}
const juntarTextos = (xml: string) =>
  [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodificar(m[1])).join('')

function coordenada(ref: string): [number, number] {
  let c = 0
  let i = 0
  for (; i < ref.length && ref.charCodeAt(i) >= 65; i++) c = c * 26 + ref.charCodeAt(i) - 64
  return [Number(ref.slice(i)), c]
}

function lerAba(nome: string, xml: string, textos: string[]): Aba {
  const celulas = new Map<number, Map<number, Valor>>()
  let linhas = 0
  let colunas = 0
  let proxL = 0
  let proxC = 0
  for (const m of xml.matchAll(/<row\b([^>]*)>|<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    if (m[1] !== undefined) {
      proxL = Number(atributo(m[1], 'r') ?? proxL + 1)
      proxC = 0
      continue
    }
    const ref = atributo(m[2], 'r')
    const [l, c] = ref ? coordenada(ref) : [proxL, proxC + 1]
    proxC = c
    const corpo = m[3]
    if (!corpo) continue
    const tipo = atributo(m[2], 't')
    const bruto = corpo.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1]
    let v: Valor = null
    if (tipo === 'inlineStr') v = juntarTextos(corpo)
    else if (bruto === undefined || tipo === 'e') continue
    else if (tipo === 's') v = textos[Number(bruto)] ?? ''
    else if (tipo === 'str' || tipo === 'd') v = decodificar(bruto)
    else v = Number(bruto)
    if (v === '' || v === null) continue
    if (!celulas.has(l)) celulas.set(l, new Map())
    celulas.get(l)!.set(c, v)
    linhas = Math.max(linhas, l)
    colunas = Math.max(colunas, c)
  }
  return { nome, linhas, colunas, valor: (l, c) => celulas.get(l)?.get(c) ?? null }
}

/** `abrir` recebe o nome de uma aba e diz se ela interessa. */
export function lerXlsx(conteudo: Uint8Array, abrir: (nome: string) => boolean): { nomes: string[]; abas: Aba[] } {
  const semPrefixo = (b: Uint8Array | undefined) => (b ? strFromU8(b).replace(/<(\/?)[A-Za-z]\w*:/g, '<$1') : '')
  const indice = unzipSync(conteudo, { filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml)$/.test(f.name) })
  const livro = semPrefixo(indice['xl/workbook.xml'])
  if (!livro) throw new Error('Não é um arquivo .xlsx')
  const destinos = new Map(
    [...semPrefixo(indice['xl/_rels/workbook.xml.rels']).matchAll(/<Relationship\b([^>]*)>/g)].map((m) => {
      const alvo = atributo(m[1], 'Target') ?? ''
      return [atributo(m[1], 'Id'), alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo] as const
    }),
  )
  const todas = [...livro.matchAll(/<sheet\b([^>]*)>/g)].map((m) => ({
    nome: atributo(m[1], 'name') ?? '',
    arquivo: destinos.get(atributo(m[1], '\\w+:id')) ?? '',
  }))
  const escolhidas = todas.filter((a) => abrir(a.nome))
  const arquivos = new Set(escolhidas.map((a) => a.arquivo))
  const xmls = unzipSync(conteudo, { filter: (f) => arquivos.has(f.name) })
  const textos = [...semPrefixo(indice['xl/sharedStrings.xml']).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => juntarTextos(m[1] ?? ''))
  return { nomes: todas.map((a) => a.nome), abas: escolhidas.map((a) => lerAba(a.nome, semPrefixo(xmls[a.arquivo]), textos)) }
}
