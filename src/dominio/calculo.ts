import type {
  Comparacao, Dia, Etapa, LinhaEscala, LinhaResolvida, Obra, Pessoa, Referencia, StatusFuncao,
} from './tipos'

/** Ignora acento, caixa e espaço sobrando ao comparar nomes de função. */
export function chave(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
}

export function somarDias(dia: Dia, n: number): Dia {
  const d = new Date(dia + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Limite de segurança: uma data digitada errada (ano 2207) não pode travar a tela. */
const MAX_DIAS = 1100

export function listarDias(inicio: Dia, fim: Dia): Dia[] {
  const dias: Dia[] = []
  for (let d = inicio; d <= fim && dias.length < MAX_DIAS; d = somarDias(d, 1)) dias.push(d)
  return dias
}

export const indexarEfetivo = (efetivo: Pessoa[]) => new Map(efetivo.map((p) => [p.mat, p]))

export function indexarDePara(obra: Obra): Map<string, string> {
  const validas = new Set(obra.funcoes.map((f) => f.id))
  const mapa = new Map<string, string>()
  for (const d of obra.depara) if (d.qqpId && validas.has(d.qqpId)) mapa.set(chave(d.funcao), d.qqpId)
  return mapa
}

const cruza = (aDe: string, aAte: string, bDe: string, bAte: string) =>
  (!aAte || !bDe || aAte >= bDe) && (!bAte || !aDe || bAte >= aDe)

export const ativoNoPeriodo = (l: LinhaEscala, inicio: Dia, fim: Dia) => cruza(l.de, l.ate, inicio, fim)

/**
 * Mesma ordem de checagem da coluna "FUNÇÃO QQP" da planilha:
 * não cadastrado > duplicado > sem correspondência > função.
 * A repetição só é duplicidade quando os períodos se cruzam.
 */
export function resolverEscala(obra: Obra, efetivo: Map<string, Pessoa>): LinhaResolvida[] {
  const depara = indexarDePara(obra)
  const anteriores = new Map<string, LinhaEscala[]>()
  return obra.escala.map((linha) => {
    const pessoa = efetivo.get(linha.mat)
    const jaVistas = anteriores.get(linha.mat) ?? []
    const repetida = jaVistas.some((o) => cruza(o.de, o.ate, linha.de, linha.ate))
    anteriores.set(linha.mat, [...jaVistas, linha])
    if (!pessoa) return { linha, pessoa, qqpId: null, situacao: 'NÃO CADASTRADO' }
    if (repetida) return { linha, pessoa, qqpId: null, situacao: 'DUPLICADO' }
    const qqpId = depara.get(chave(pessoa.funcao)) ?? null
    return { linha, pessoa, qqpId, situacao: qqpId ? 'OK' : 'SEM CORRESPONDÊNCIA' }
  })
}

const qtd = (obra: Obra, etapaId: string, funcaoId: string) => obra.quantidades[etapaId]?.[funcaoId] ?? 0

export const totalEtapa = (obra: Obra, etapaId: string) =>
  obra.funcoes.reduce((s, f) => s + qtd(obra, etapaId, f.id), 0)

export const etapasDe = (obra: Obra, ids: string[]) => obra.etapas.filter((e) => ids.includes(e.id))

/** Etapas ainda não escolhidas que cruzam o calendário de alguma das escolhidas. */
export function etapasSimultaneas(obra: Obra, ids: string[]): Etapa[] {
  const escolhidas = etapasDe(obra, ids).filter((e) => e.inicio && e.fim)
  return obra.etapas.filter((e) => !ids.includes(e.id) && e.inicio && e.fim && totalEtapa(obra, e.id) > 0 &&
    escolhidas.some((x) => x.inicio <= e.fim && e.inicio <= x.fim))
}

/**
 * Previsto de um conjunto de etapas: soma as que acontecem juntas e, entre as que não
 * coincidem, fica com o maior dia. Assim a mesma equipe não é contada duas vezes.
 * O maior valor sempre ocorre no início de alguma delas, então basta olhar esses dias.
 */
export function previstoNasEtapas(obra: Obra, ids: string[], funcaoId: string): number {
  const etapas = etapasDe(obra, ids)
  return Math.max(0, ...etapas.map((a) =>
    etapas.reduce((s, b) => (a === b || (a.inicio && b.inicio <= a.inicio && a.inicio <= b.fim) ? s + qtd(obra, b.id, funcaoId) : s), 0)))
}

/** Soma das etapas ativas no dia (SOMARPRODUTO da aba HISTOGRAMA DIÁRIO). */
export const previstoNoDia = (obra: Obra, funcaoId: string, dia: Dia) =>
  obra.etapas.reduce((s, e) => (e.inicio <= dia && dia <= e.fim ? s + qtd(obra, e.id, funcaoId) : s), 0)

/** Do início da primeira ao fim da última etapa com efetivo previsto. */
export function diasDoContrato(obra: Obra): Dia[] {
  const comEfetivo = obra.etapas.filter((e) => totalEtapa(obra, e.id) > 0)
  const etapas: Etapa[] = (comEfetivo.length ? comEfetivo : obra.etapas).filter((e) => e.inicio && e.fim)
  if (!etapas.length) return []
  const inicio = etapas.map((e) => e.inicio).sort()[0]
  const fim = etapas.map((e) => e.fim).sort().at(-1)!
  return listarDias(inicio, fim)
}

export interface MatrizDiaria {
  dias: Dia[]
  previsto: Record<string, number[]>
  real: Record<string, number[]>
  totalPrevisto: number[]
  totalReal: number[]
}

export function calcularMatriz(obra: Obra, resolvida: LinhaResolvida[]): MatrizDiaria {
  const dias = diasDoContrato(obra)
  const previsto: Record<string, number[]> = {}
  const real: Record<string, number[]> = {}
  for (const f of obra.funcoes) {
    previsto[f.id] = dias.map((d) => previstoNoDia(obra, f.id, d))
    real[f.id] = dias.map(() => 0)
  }
  for (const r of resolvida) {
    if (!r.qqpId) continue
    dias.forEach((d, i) => { if (ativoNoPeriodo(r.linha, d, d)) real[r.qqpId!][i]++ })
  }
  const somar = (m: Record<string, number[]>) => dias.map((_, i) => obra.funcoes.reduce((s, f) => s + m[f.id][i], 0))
  return { dias, previsto, real, totalPrevisto: somar(previsto), totalReal: somar(real) }
}

export function statusDe(previsto: number, real: number): StatusFuncao {
  if (!previsto && !real) return 'SEM USO'
  if (!previsto) return 'NÃO PREVISTO'
  if (real < previsto) return 'FALTA'
  return real > previsto ? 'EXCEDE' : 'COMPLETO'
}

/** Linhas da escala que contam na referência escolhida. */
export function linhasNaReferencia(obra: Obra, resolvida: LinhaResolvida[], ref: Referencia): LinhaResolvida[] {
  let filtro = (_: LinhaResolvida) => true
  if (ref.tipo === 'dia') filtro = (r) => ativoNoPeriodo(r.linha, ref.dia, ref.dia)
  if (ref.tipo === 'etapas') {
    const etapas = etapasDe(obra, ref.etapaIds)
    filtro = (r) => etapas.some((e) => ativoNoPeriodo(r.linha, e.inicio, e.fim))
  }
  // Quem saiu e voltou tem duas linhas válidas, mas é uma pessoa só.
  const contadas = new Set<string>()
  return resolvida.filter((r) => {
    if (!r.qqpId || !filtro(r) || contadas.has(r.linha.mat)) return false
    contadas.add(r.linha.mat)
    return true
  })
}

export function comparar(
  obra: Obra, resolvida: LinhaResolvida[], matriz: MatrizDiaria, ref: Referencia,
): Comparacao[] {
  const linhas = linhasNaReferencia(obra, resolvida, ref)
  return obra.funcoes.map((funcao) => {
    const daFuncao = linhas.filter((r) => r.qqpId === funcao.id)
    const porLetra: Record<string, number> = {}
    for (const r of daFuncao) porLetra[r.linha.letra] = (porLetra[r.linha.letra] ?? 0) + 1
    const previsto =
      ref.tipo === 'pico' ? Math.max(0, ...matriz.previsto[funcao.id])
      : ref.tipo === 'etapas' ? previstoNasEtapas(obra, ref.etapaIds, funcao.id)
      : previstoNoDia(obra, funcao.id, ref.dia)
    const real = daFuncao.length
    return { funcao, previsto, real, saldo: real - previsto, status: statusDe(previsto, real), porLetra }
  })
}

export function totalizar(comparacao: Comparacao[]) {
  const t = { previsto: 0, real: 0, vagas: 0, excedentes: 0 }
  for (const c of comparacao) {
    t.previsto += c.previsto
    t.real += c.real
    if (c.saldo < 0) t.vagas -= c.saldo
    else t.excedentes += c.saldo
  }
  return { ...t, saldo: t.real - t.previsto, atendimento: t.previsto ? t.real / t.previsto : null }
}

/** Aceita uma coluna copiada do Excel, ou matrículas separadas por espaço, vírgula ou ponto e vírgula. */
export function extrairMatriculas(texto: string): string[] {
  const achadas = texto.split(/[\s,;]+/).filter((t) => /^\d{1,10}$/.test(t)).map((t) => String(Number(t)))
  return [...new Set(achadas)]
}
