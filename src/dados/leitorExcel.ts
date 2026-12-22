import { strFromU8, unzipSync } from 'fflate'
import { novaGrade, type Aba, type Valor } from './grade'
import { lerAbaBinaria, lerNomesBinarios, lerTextosBinarios } from './leitorXlsb'

/**
 * Leitor enxuto de .xlsx, .xlsm e .xlsb: devolve só valores (de fórmula, o resultado salvo pelo Excel).
 * Existe porque o ExcelJS falha em pastas de trabalho com gráficos, e porque assim
 * só as abas pedidas são descompactadas.
 */
export type { Aba, Valor } from './grade'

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
  const grade = novaGrade(nome)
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
    grade.por(l, c, v)
  }
  for (const m of xml.matchAll(/<mergeCell\b([^>]*)>/g)) {
    const [a, b] = (atributo(m[1], 'ref') ?? '').split(':')
    if (a && b) grade.aba.mescladas.push([...coordenada(a), ...coordenada(b)])
  }
  return grade.aba
}

function lerDestinos(rels: string): Map<string, string> {
  return new Map(
    [...rels.matchAll(/<Relationship\b([^>]*)>/g)].map((m) => {
      const alvo = atributo(m[1], 'Target') ?? ''
      return [atributo(m[1], 'Id') ?? '', alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo] as const
    }),
  )
}

/** `abrir` recebe o nome de uma aba e diz se ela interessa. */
export function lerPasta(conteudo: Uint8Array, abrir: (nome: string) => boolean): Aba[] {
  const semPrefixo = (b: Uint8Array | undefined) => (b ? strFromU8(b).replace(/<(\/?)[A-Za-z]\w*:/g, '<$1') : '')
  const indice = unzipSync(conteudo, { filter: (f) => /^xl\/(workbook\.(xml|bin)|_rels\/workbook\.(xml|bin)\.rels|sharedStrings\.(xml|bin))$/.test(f.name) })
  const binario = indice['xl/workbook.bin']
  const livro = semPrefixo(indice['xl/workbook.xml'])
  if (!livro && !binario) throw new Error('Não é uma pasta de trabalho do Excel')
  const destinos = lerDestinos(semPrefixo(indice[binario ? 'xl/_rels/workbook.bin.rels' : 'xl/_rels/workbook.xml.rels']))
  const todas = binario
    ? lerNomesBinarios(binario)
    : [...livro.matchAll(/<sheet\b([^>]*)>/g)].map((m) => ({ nome: atributo(m[1], 'name') ?? '', rel: atributo(m[1], '\\w+:id') ?? '' }))
  const escolhidas = todas.filter((a) => abrir(a.nome)).map((a) => ({ nome: a.nome, arquivo: destinos.get(a.rel) ?? '' }))
  const arquivos = new Set(escolhidas.map((a) => a.arquivo))
  const partes = unzipSync(conteudo, { filter: (f) => arquivos.has(f.name) })
  if (binario) {
    const textos = lerTextosBinarios(indice['xl/sharedStrings.bin'])
    return escolhidas.map((a) => lerAbaBinaria(a.nome, partes[a.arquivo], textos))
  }
  const textos = [...semPrefixo(indice['xl/sharedStrings.xml']).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => juntarTextos(m[1] ?? ''))
  return escolhidas.map((a) => lerAba(a.nome, semPrefixo(partes[a.arquivo]), textos))
}

/** Primeira imagem de uma aba (.xlsx), como endereço de dados. Serve para reaproveitar o logotipo do modelo. */
export function lerImagem(conteudo: Uint8Array, nomeAba: (nome: string) => boolean): string | null {
  try {
    const xmls = unzipSync(conteudo, { filter: (f) => /\.(xml|rels)$/.test(f.name) && /workbook|_rels/.test(f.name) })
    const ler = (n: string) => (xmls[n] ? strFromU8(xmls[n]) : '')
    const alvos = (rels: string, tipo: string) =>
      [...ler(rels).matchAll(/<Relationship\b([^>]*)>/g)]
        .filter((m) => (atributo(m[1], 'Type') ?? '').endsWith('/' + tipo))
        .map((m) => (atributo(m[1], 'Target') ?? '').replace(/^\.\.\//, 'xl/').replace(/^\//, ''))
    const folha = [...ler('xl/workbook.xml').matchAll(/<sheet\b([^>]*)>/g)].find((m) => nomeAba(atributo(m[1], 'name') ?? ''))
    if (!folha) return null
    const arquivo = lerDestinos(ler('xl/_rels/workbook.xml.rels')).get(atributo(folha[1], '\\w+:id') ?? '')?.split('/').at(-1)
    const desenho = alvos(`xl/worksheets/_rels/${arquivo}.rels`, 'drawing')[0]?.split('/').at(-1)
    const imagem = alvos(`xl/drawings/_rels/${desenho}.rels`, 'image')[0]
    const tipo = imagem?.match(/\.(png|jpe?g)$/i)?.[1].toLowerCase().replace('jpg', 'jpeg')
    if (!imagem || !tipo) return null
    const bytes = unzipSync(conteudo, { filter: (f) => f.name === imagem && f.originalSize < 400_000 })[imagem]
    if (!bytes) return null
    let binario = ''
    for (const b of bytes) binario += String.fromCharCode(b)
    return `data:image/${tipo};base64,${btoa(binario)}`
  } catch { return null }
}
