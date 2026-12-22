import { chave } from './calculo'
import { novoId } from '../dados/id'
import type { Dados, DePara, Obra, Pessoa } from './tipos'

export const TURNOS_PADRAO = [
  { letra: 'ADM', entrada: '06:30', saida: '16:00' },
  { letra: 'ADM NOITE', entrada: '', saida: '' },
  { letra: 'INT. DIA', entrada: '', saida: '' },
  { letra: 'INT. NOITE', entrada: '', saida: '' },
  { letra: 'A', entrada: '', saida: '' },
  { letra: 'B', entrada: '18:30', saida: '06:30' },
  { letra: 'C', entrada: '', saida: '' },
  { letra: 'D', entrada: '18:30', saida: '06:30' },
  { letra: 'EXTRA', entrada: '', saida: '' },
]

export const dadosVazios = (): Dados => ({
  versao: 1, obras: [], obraAtualId: '', efetivo: [], turnos: TURNOS_PADRAO, ultimoBackup: null, demonstracao: false,
})

/** Nova obra aproveitando funções e de-para de outra (o contrato mãe costuma ser o mesmo). */
export function criarObra(nome: string, contrato: string, modelo?: Obra): Obra {
  return {
    id: novoId(), nome, contrato, etapas: [], quantidades: {}, escala: [],
    funcoes: modelo ? structuredClone(modelo.funcoes) : [],
    depara: modelo ? structuredClone(modelo.depara) : [],
  }
}

/** Nova revisão da precificação sobre uma obra em andamento, sem perder o que já foi feito. */
export function atualizarObra(atual: Obra, nova: Obra, manterEscala: boolean): Obra {
  const nomeAtual = new Map(atual.funcoes.map((f) => [f.id, chave(f.nome)]))
  const idNovo = new Map(nova.funcoes.map((f) => [chave(f.nome), f.id]))
  const jaResolvido = new Map(
    atual.depara.map((d) => [chave(d.funcao), { ...d, qqpId: (d.qqpId && idNovo.get(nomeAtual.get(d.qqpId) ?? '')) || null }]),
  )
  const depara = nova.depara.map((d) => {
    const antes = jaResolvido.get(chave(d.funcao))
    jaResolvido.delete(chave(d.funcao))
    // O que o usuário já escolheu ou validou no sistema vale mais que a planilha.
    return antes?.qqpId && (!d.qqpId || !antes.validar) ? { ...d, qqpId: antes.qqpId, validar: antes.validar } : d
  })
  return {
    ...nova, id: atual.id,
    depara: [...depara, ...jaResolvido.values()],
    escala: manterEscala ? atual.escala : nova.escala,
    cabecalho: nova.cabecalho ?? atual.cabecalho,
  }
}

/** Leva o de-para de uma obra para outra, ligando as funções QQP pelo nome. */
export function aproveitarDePara(nova: Obra, modelo: Obra | undefined): Obra {
  if (!modelo) return nova
  return { ...atualizarObra({ ...modelo, escala: [], cabecalho: undefined }, nova, true), id: nova.id }
}

const NIVEL = /\s+(I{1,3}|IV|VI{0,3}|JR|SR|PL|JUNIOR|PLENO|SENIOR|TRAINEE)$/
const semNivel = (f: string) => { let k = chave(f); while (NIVEL.test(k)) k = k.replace(NIVEL, ''); return k }

/**
 * Funções do cadastro que ainda não estão no de-para: procura o mesmo cargo em outro nível
 * (MONTADOR III → MONTADOR) ou uma função QQP de mesmo nome. Tudo entra marcado para validar.
 */
export function sugerirDePara(obra: Obra, efetivo: Pessoa[]): Obra {
  const conhecidas = new Set(obra.depara.map((d) => chave(d.funcao)))
  const porCargo = new Map<string, string>()
  for (const f of obra.funcoes) porCargo.set(semNivel(f.nome), f.id)
  for (const d of obra.depara) if (d.qqpId) porCargo.set(semNivel(d.funcao), d.qqpId)
  const novas: DePara[] = []
  for (const { funcao } of efetivo) {
    if (!funcao || conhecidas.has(chave(funcao))) continue
    conhecidas.add(chave(funcao))
    const qqpId = porCargo.get(semNivel(funcao))
    if (qqpId) novas.push({ funcao, qqpId, validar: true })
  }
  return novas.length ? { ...obra, depara: [...obra.depara, ...novas] } : obra
}

/** "Nº81", "N 81" e "N82" viram o número da precificação, para reconhecer revisões da mesma obra. */
export const numeroDaObra = (o: Pick<Obra, 'nome'>) => chave(o.nome).match(/^N[^A-Z\d]{0,3}(\d+)/)?.[1] ?? null

export interface Diferencas {
  etapasNovas: string[]
  etapasRemovidas: string[]
  datas: string[]
  quantidades: { funcao: string; etapa: string; antes: number; depois: number }[]
}

/** O que muda ao trocar a precificação de uma obra por outra revisão. */
export function compararRevisao(atual: Obra, nova: Obra): Diferencas {
  const antes = new Map(atual.etapas.map((e) => [chave(e.nome), e]))
  const depois = new Set(nova.etapas.map((e) => chave(e.nome)))
  const porNome = (o: Obra, etapaId: string) =>
    new Map(o.funcoes.map((f) => [chave(f.nome), { nome: f.nome, n: o.quantidades[etapaId]?.[f.id] ?? 0 }]))
  const d: Diferencas = {
    etapasNovas: nova.etapas.filter((e) => !antes.has(chave(e.nome))).map((e) => e.nome),
    etapasRemovidas: atual.etapas.filter((e) => !depois.has(chave(e.nome))).map((e) => e.nome),
    datas: [], quantidades: [],
  }
  for (const e of nova.etapas) {
    const velha = antes.get(chave(e.nome))
    if (!velha) continue
    if (velha.inicio !== e.inicio || velha.fim !== e.fim) d.datas.push(e.nome)
    const [x, y] = [porNome(atual, velha.id), porNome(nova, e.id)]
    for (const k of new Set([...x.keys(), ...y.keys()])) {
      const [a, b] = [x.get(k)?.n ?? 0, y.get(k)?.n ?? 0]
      if (a !== b) d.quantidades.push({ funcao: (y.get(k) ?? x.get(k))!.nome, etapa: e.nome, antes: a, depois: b })
    }
  }
  return d
}

/** Atualiza quem já existe e inclui os novos; ninguém é apagado. */
export function mesclarEfetivo(atual: Pessoa[], novos: Pessoa[]): Pessoa[] {
  const mapa = new Map(atual.map((p) => [p.mat, p]))
  for (const n of novos) {
    const antes = mapa.get(n.mat)
    const conferida = antes && !antes.divergentes && n.divergentes && [n.funcao, ...n.divergentes].some((f) => chave(f) === chave(antes.funcao))
    mapa.set(n.mat, conferida ? { mat: n.mat, nome: n.nome, funcao: antes.funcao } : n)
  }
  return [...mapa.values()]
}

/** Confere o formato de um backup antes de substituir tudo. */
export function validarBackup(x: unknown): Dados {
  const d = x as Dados
  const ok = d && d.versao === 1 && Array.isArray(d.obras) && Array.isArray(d.efetivo) && Array.isArray(d.turnos) &&
    d.obras.every((o) => o.id && Array.isArray(o.etapas) && Array.isArray(o.funcoes) && Array.isArray(o.escala) && Array.isArray(o.depara) && o.quantidades)
  if (!ok) throw new Error('Este arquivo não é um backup do Escala Smart.')
  return { ...dadosVazios(), ...d }
}
