import { chave } from './calculo'
import { novoId } from '../dados/id'
import type { Dados, Obra, Pessoa } from './tipos'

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
  }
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
