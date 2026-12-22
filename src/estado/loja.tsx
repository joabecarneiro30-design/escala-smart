import { produce } from 'immer'
import { get, set } from 'idb-keyval'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { calcularMatriz, indexarEfetivo, resolverEscala, type MatrizDiaria } from '../dominio/calculo'
import { dadosVazios } from '../dominio/obra'
import type { Dados, LinhaResolvida, Obra, Pessoa, Referencia } from '../dominio/tipos'

const CHAVE = 'escala-smart'
const MAX_DESFAZER = 40

export interface Aviso { id: number; texto: string; desfazer: boolean; erro?: boolean }
interface Loja {
  dados: Dados
  gravacao: 'salvo' | 'salvando' | 'indisponivel'
  /** Altera os dados. Com `mensagem`, mostra um aviso com a opção Desfazer. */
  alterar: (receita: (d: Dados) => void, mensagem?: string) => void
  substituir: (d: Dados, mensagem?: string) => void
  desfazer: () => void
  podeDesfazer: boolean
  aviso: Aviso | null
  avisar: (texto: string, erro?: boolean) => void
  fecharAviso: () => void
  ref: Referencia
  definirRef: (r: Referencia) => void
}
const Contexto = createContext<Loja | null>(null)

export function ProvedorLoja({ children }: { children: ReactNode }) {
  const [dados, setDados] = useState<Dados | null>(null)
  const [gravacao, setGravacao] = useState<Loja['gravacao']>('salvo')
  const [historico, setHistorico] = useState<Dados[]>([])
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [ref, definirRef] = useState<Referencia>({ tipo: 'pico' })
  const atual = useRef<Dados | null>(null)
  const pendente = useRef(false)
  const canal = useRef<BroadcastChannel | null>(null)

  const gravar = useCallback(async () => {
    if (!pendente.current || !atual.current) return
    pendente.current = false
    try {
      await set(CHAVE, atual.current)
      if (!pendente.current) setGravacao('salvo')
      canal.current?.postMessage('mudou')
    } catch {
      setGravacao('indisponivel')
    }
  }, [])

  useEffect(() => {
    const ler = async () => {
      let d: Dados | undefined
      try { d = await get<Dados>(CHAVE) } catch { setGravacao('indisponivel') }
      atual.current = d ?? dadosVazios()
      setDados(atual.current)
    }
    void ler()
    void navigator.storage?.persist?.().catch(() => false)
    // Outra aba gravou: recarrega para uma não apagar o trabalho da outra.
    try {
      canal.current = new BroadcastChannel(CHAVE)
      canal.current.onmessage = () => { setHistorico([]); void ler() }
    } catch { /* navegador sem suporte: segue com uma aba só */ }
    const aoSair = () => { if (document.visibilityState === 'hidden') void gravar() }
    document.addEventListener('visibilitychange', aoSair)
    return () => { document.removeEventListener('visibilitychange', aoSair); canal.current?.close() }
  }, [gravar])

  const aplicar = useCallback((novo: Dados) => {
    atual.current = novo
    pendente.current = true
    setDados(novo)
    setGravacao((g) => (g === 'indisponivel' ? g : 'salvando'))
    setTimeout(() => void gravar(), 250)
  }, [gravar])

  const mostrar = useCallback((texto: string, desfazer: boolean, erro = false) => setAviso({ id: Date.now() + Math.random(), texto, desfazer, erro }), [])

  const substituir = useCallback((novo: Dados, mensagem?: string) => {
    const antes = atual.current!
    if (novo === antes) return
    setHistorico((h) => [...h.slice(-MAX_DESFAZER + 1), antes])
    aplicar(novo)
    if (mensagem) mostrar(mensagem, true)
  }, [aplicar, mostrar])

  const alterar = useCallback<Loja['alterar']>((receita, mensagem) => substituir(produce(atual.current!, (d) => { receita(d) }), mensagem), [substituir])

  const desfazer = useCallback(() => {
    const antes = historico.at(-1)
    if (!antes) return
    setHistorico(historico.slice(0, -1))
    aplicar(antes)
    mostrar('Última alteração desfeita.', false)
  }, [historico, aplicar, mostrar])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const digitando = (e.target as HTMLElement)?.matches?.('input, textarea, select')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !digitando) { e.preventDefault(); desfazer() }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [desfazer])

  const avisar = useCallback((t: string, erro?: boolean) => mostrar(t, false, erro), [mostrar])
  const fecharAviso = useCallback(() => setAviso(null), [])
  if (!dados) return <p className="carregando">Abrindo seus dados…</p>
  return (
    <Contexto.Provider value={{ dados, gravacao, alterar, substituir, desfazer, podeDesfazer: historico.length > 0, aviso, avisar, fecharAviso, ref, definirRef }}>
      {children}
    </Contexto.Provider>
  )
}

export function useLoja(): Loja {
  const l = useContext(Contexto)
  if (!l) throw new Error('useLoja fora do ProvedorLoja')
  return l
}

interface ObraCalculada {
  obra: Obra
  efetivo: Map<string, Pessoa>
  resolvida: LinhaResolvida[]
  matriz: MatrizDiaria
  ref: Referencia
  /** Altera só a obra aberta. */
  alterarObra: (receita: (o: Obra, d: Dados) => void, mensagem?: string) => void
}
const ContextoObra = createContext<ObraCalculada | null>(null)

/** Calcula uma vez por alteração e entrega pronto para todas as telas. */
export function ProvedorObra({ obra, children }: { obra: Obra; children: ReactNode }) {
  const { dados, alterar, ref: escolhida } = useLoja()
  const efetivo = useMemo(() => indexarEfetivo(dados.efetivo), [dados.efetivo])
  const resolvida = useMemo(() => resolverEscala(obra, efetivo), [obra, efetivo])
  const matriz = useMemo(() => calcularMatriz(obra, resolvida), [obra, resolvida])
  // Etapa excluída sai da seleção; sem nenhuma, ou com o dia fora do contrato, volta para o pico.
  const ref = useMemo<Referencia>(() => {
    if (escolhida.tipo === 'dia') return matriz.dias.includes(escolhida.dia) ? escolhida : { tipo: 'pico' }
    if (escolhida.tipo === 'pico') return escolhida
    const etapaIds = escolhida.etapaIds.filter((id) => obra.etapas.some((e) => e.id === id))
    return etapaIds.length ? { tipo: 'etapas', etapaIds } : { tipo: 'pico' }
  }, [escolhida, obra.etapas, matriz.dias])
  const alterarObra = useCallback<ObraCalculada['alterarObra']>(
    (receita, mensagem) => alterar((d) => { const o = d.obras.find((x) => x.id === obra.id); if (o) receita(o, d) }, mensagem),
    [alterar, obra.id],
  )
  return <ContextoObra.Provider value={{ obra, efetivo, resolvida, matriz, ref, alterarObra }}>{children}</ContextoObra.Provider>
}

export function useObra(): ObraCalculada {
  const o = useContext(ContextoObra)
  if (!o) throw new Error('useObra fora do ProvedorObra')
  return o
}
