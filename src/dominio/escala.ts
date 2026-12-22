import { somarDias } from './calculo'
import type { Dia, LinhaEscala } from './tipos'

export interface OpcoesEscala {
  /** Primeiro dia em que a escala importada vale. Vazio = vale para o contrato inteiro. */
  vigencia: Dia | ''
  /** Quem está no sistema e não veio no arquivo sai da escala. */
  encerrarAusentes: boolean
}
export interface ResultadoEscala {
  escala: LinhaEscala[]
  entram: string[]
  saem: string[]
  mudam: string[]
  iguais: number
  repetidas: string[]
}

/**
 * Aplica uma escala nova sobre a que já existe, guardando o histórico: quem entra ganha
 * primeiro dia, quem some ganha último dia. Assim o real de cada dia continua certo.
 */
export function aplicarEscala(atual: LinhaEscala[], arquivo: LinhaEscala[], { vigencia, encerrarAusentes }: OpcoesEscala): ResultadoEscala {
  const r: ResultadoEscala = { escala: [], entram: [], saem: [], mudam: [], iguais: 0, repetidas: [] }
  const usadas = new Set<string>()
  const vistas = new Set<string>()
  const naoEncerrada = (l: LinhaEscala) => !vigencia || !l.ate || l.ate >= vigencia

  for (const n of arquivo) {
    if (vistas.has(n.mat)) { r.repetidas.push(n.mat); continue }
    vistas.add(n.mat)
    const antes = atual.find((l) => l.mat === n.mat && naoEncerrada(l))
    if (!antes) {
      r.escala.push({ ...n, de: n.de || vigencia })
      r.entram.push(n.mat)
      continue
    }
    usadas.add(antes.id)
    const chegouAntes = !!vigencia && antes.de > vigencia
    const nova: LinhaEscala = {
      ...antes, letra: n.letra, entrada: n.entrada || antes.entrada, saida: n.saida || antes.saida,
      os: n.os || antes.os, obs: n.obs || antes.obs, de: n.de || (chegouAntes ? vigencia : antes.de), ate: n.ate || antes.ate,
    }
    const mudou = (Object.keys(nova) as (keyof LinhaEscala)[]).some((k) => nova[k] !== antes[k])
    r.escala.push(mudou ? nova : antes)
    if (mudou) r.mudam.push(n.mat)
    else r.iguais++
  }

  for (const l of atual) {
    if (usadas.has(l.id)) continue
    const jaSaiu = !naoEncerrada(l)
    const aindaNaoChegou = !!vigencia && l.de > vigencia
    if (jaSaiu || aindaNaoChegou || !encerrarAusentes) { r.escala.push(l); continue }
    r.saem.push(l.mat)
    // Entrou no mesmo dia em que saiu: nunca chegou a trabalhar, então a linha some.
    if (vigencia && l.de < vigencia) r.escala.push({ ...l, ate: somarDias(vigencia, -1) })
  }
  return r
}
