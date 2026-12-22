import { Check, ChevronDown, Layers } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { etapasSimultaneas, totalEtapa } from '../dominio/calculo'
import { dataCurta, numero, plural, resumirReferencia } from '../dominio/formato'
import type { Referencia } from '../dominio/tipos'
import { useLoja, useObra } from '../estado/loja'

/** Escolhe com o que comparar: pico, um dia ou uma ou mais etapas. */
export function SeletorReferencia() {
  const { definirRef } = useLoja()
  const { obra, matriz, ref } = useObra()
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const id = useId()
  const marcadas = ref.tipo === 'etapas' ? ref.etapaIds : []
  const simultaneas = etapasSimultaneas(obra, marcadas)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus() } }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla) }
  }, [aberto])

  const fechar = (r: Referencia) => { definirRef(r); setAberto(false); botao.current?.focus() }
  // Mantém a ordem da precificação, qualquer que seja a ordem dos cliques.
  const marcar = (ids: Set<string>) =>
    definirRef(ids.size ? { tipo: 'etapas', etapaIds: obra.etapas.filter((e) => ids.has(e.id)).map((e) => e.id) } : { tipo: 'pico' })
  const alternar = (etapaId: string) => { const s = new Set(marcadas); if (!s.delete(etapaId)) s.add(etapaId); marcar(s) }
  const incluirSimultaneas = () => marcar(new Set([...marcadas, ...simultaneas.map((e) => e.id)]))
  const abrirDia = () => {
    const hoje = new Date().toLocaleDateString('sv-SE')
    fechar({ tipo: 'dia', dia: matriz.dias.includes(hoje) ? hoje : matriz.dias[0] })
  }
  const botaoSimultaneas = simultaneas.length > 0 && (
    <button type="button" className="simultaneas" onClick={incluirSimultaneas}>
      <Layers size={16} aria-hidden />Somar {simultaneas.length === 1 ? 'a etapa' : `as ${simultaneas.length} etapas`} do mesmo período
    </button>
  )

  return (
    <div className="referencia" ref={raiz}>
      <span className="ref-rotulo" id={id}>Comparar com</span>
      <button ref={botao} type="button" className="ref-botao" aria-expanded={aberto} aria-describedby={id} onClick={() => setAberto(!aberto)}>
        <span>{resumirReferencia(obra, ref)}</span><ChevronDown size={18} aria-hidden />
      </button>
      {aberto && (
        <div className="ref-painel" role="group" aria-labelledby={id}>
          <button type="button" className="ref-opcao" aria-pressed={ref.tipo === 'pico'} onClick={() => fechar({ tipo: 'pico' })}><Check size={17} aria-hidden />Pico do contrato</button>
          <button type="button" className="ref-opcao" aria-pressed={ref.tipo === 'dia'} onClick={abrirDia}><Check size={17} aria-hidden /><span>Um dia específico <small>soma todas as etapas do dia</small></span></button>
          <p className="ref-titulo">Etapas <small>marque uma ou mais</small></p>
          <ul>
            {obra.etapas.map((e) => (
              <li key={e.id}><label className="ref-opcao">
                <input type="checkbox" checked={marcadas.includes(e.id)} onChange={() => alternar(e.id)} />
                <span>{e.nome}<small>{dataCurta(e.inicio)} a {dataCurta(e.fim)}, {plural(totalEtapa(obra, e.id), 'pessoa', 'pessoas')}</small></span>
                {simultaneas.some((s) => s.id === e.id) && <i>mesmo período</i>}
              </label></li>
            ))}
          </ul>
          <div className="ref-rodape">
            {botaoSimultaneas}
            <span className="ref-conta">{marcadas.length ? plural(marcadas.length, 'etapa marcada', 'etapas marcadas') : ''}</span>
            {marcadas.length > 0 && <button type="button" className="ligacao" onClick={() => marcar(new Set())}>Limpar</button>}
            <button type="button" className="botao principal pequeno" onClick={() => { setAberto(false); botao.current?.focus() }}>Pronto</button>
          </div>
        </div>
      )}
      {!aberto && botaoSimultaneas}
      {ref.tipo === 'dia' && (
        <label>Dia
          <input type="date" value={ref.dia} min={matriz.dias[0]} max={matriz.dias.at(-1)} onChange={(e) => matriz.dias.includes(e.target.value) && definirRef({ tipo: 'dia', dia: e.target.value })} />
        </label>
      )}
      {marcadas.length > 1 && (
        <ul className="ref-marcadas" aria-label="Etapas somadas">
          {obra.etapas.filter((e) => marcadas.includes(e.id)).map((e) => <li key={e.id}><span title={e.nome}>{e.nome}</span><b>{numero(totalEtapa(obra, e.id))}</b></li>)}
        </ul>
      )}
    </div>
  )
}
