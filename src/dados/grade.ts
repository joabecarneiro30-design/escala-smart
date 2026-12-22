export type Valor = string | number | null

export interface Aba {
  nome: string
  linhas: number
  colunas: number
  /** Linha e coluna começam em 1, como no Excel. */
  valor(linha: number, coluna: number): Valor
}

export function novaGrade(nome: string) {
  const celulas = new Map<number, Map<number, Valor>>()
  const aba: Aba = { nome, linhas: 0, colunas: 0, valor: (l, c) => celulas.get(l)?.get(c) ?? null }
  return {
    aba,
    por(l: number, c: number, v: Valor) {
      if (v === '' || v === null) return
      if (!celulas.has(l)) celulas.set(l, new Map())
      celulas.get(l)!.set(c, v)
      aba.linhas = Math.max(aba.linhas, l)
      aba.colunas = Math.max(aba.colunas, c)
    },
  }
}
