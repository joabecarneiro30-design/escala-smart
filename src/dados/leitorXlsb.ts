import { novaGrade, type Aba, type Valor } from './grade'

/**
 * Formato binário do Excel (.xlsb, especificação MS-XLSB). O arquivo é uma sequência de
 * registros: tipo, tamanho e conteúdo. Aqui só interessam nomes de aba, textos e células.
 */
const TIPO = { LINHA: 0, TEXTO: 19, ABA: 156, MESCLA: 176 }

interface Registro { tipo: number; inicio: number; fim: number }

function* registros(b: Uint8Array): Generator<Registro> {
  let p = 0
  while (p < b.length) {
    let tipo = b[p++]
    if (tipo & 0x80) tipo = (tipo & 0x7f) | ((b[p++] & 0x7f) << 7)
    let tamanho = 0
    for (let i = 0; i < 4; i++) {
      const x = b[p++]
      tamanho |= (x & 0x7f) << (7 * i)
      if (!(x & 0x80)) break
    }
    yield { tipo, inicio: p, fim: p + tamanho }
    p += tamanho
  }
}
const visao = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)
const utf16 = new TextDecoder('utf-16le')

/** Texto com o tamanho na frente. Devolve também onde ele termina. */
function lerTexto(b: Uint8Array, v: DataView, p: number): [string, number] {
  const n = v.getUint32(p, true)
  if (n === 0xffffffff) return ['', p + 4]
  const fim = p + 4 + n * 2
  return [utf16.decode(b.subarray(p + 4, fim)), fim]
}

/** Número compactado em 30 bits: inteiro ou a parte alta de um decimal, às vezes vezes 100. */
function lerRk(v: DataView, p: number): number {
  const bruto = v.getInt32(p, true)
  let n: number
  if (bruto & 2) n = bruto >> 2
  else {
    const d = new DataView(new ArrayBuffer(8))
    d.setInt32(4, bruto & ~3, true)
    n = d.getFloat64(0, true)
  }
  return bruto & 1 ? n / 100 : n
}

export function lerNomesBinarios(b: Uint8Array): { nome: string; rel: string }[] {
  const v = visao(b)
  const abas = []
  for (const r of registros(b)) {
    if (r.tipo !== TIPO.ABA) continue
    const [rel, p] = lerTexto(b, v, r.inicio + 8)
    abas.push({ rel, nome: lerTexto(b, v, p)[0] })
  }
  return abas
}

export function lerTextosBinarios(b: Uint8Array | undefined): string[] {
  if (!b) return []
  const v = visao(b)
  const textos: string[] = []
  for (const r of registros(b)) if (r.tipo === TIPO.TEXTO) textos.push(lerTexto(b, v, r.inicio + 1)[0])
  return textos
}

export function lerAbaBinaria(nome: string, b: Uint8Array, textos: string[]): Aba {
  const v = visao(b)
  const grade = novaGrade(nome)
  let linha = 0
  let coluna = 0
  for (const r of registros(b)) {
    if (r.tipo === TIPO.LINHA) { linha = v.getUint32(r.inicio, true) + 1; coluna = 0; continue }
    if (r.tipo === TIPO.MESCLA) {
      const n = (i: number) => v.getUint32(r.inicio + i * 4, true) + 1
      grade.aba.mescladas.push([n(0), n(2), n(1), n(3)])
      continue
    }
    // 1 a 11 e 62 trazem a coluna; 12 a 18 são as versões curtas, sempre a coluna seguinte.
    const curta = r.tipo >= 12 && r.tipo <= 18
    if (!curta && !(r.tipo >= 1 && r.tipo <= 11) && r.tipo !== 62) continue
    coluna = curta ? coluna + 1 : v.getUint32(r.inicio, true) + 1
    const p = r.inicio + (curta ? 4 : 8)
    let x: Valor = null
    switch (r.tipo) {
      case 2: case 13: x = lerRk(v, p); break
      case 5: case 16: case 9: x = v.getFloat64(p, true); break
      case 6: case 17: case 8: x = lerTexto(b, v, p)[0]; break
      case 7: case 18: x = textos[v.getUint32(p, true)] ?? ''; break
      case 62: x = lerTexto(b, v, p + 1)[0]; break
    }
    grade.por(linha, coluna, x)
  }
  return grade.aba
}
