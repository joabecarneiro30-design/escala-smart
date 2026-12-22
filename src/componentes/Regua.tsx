import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { etapasDe } from '../dominio/calculo'
import { useLoja, useObra } from '../estado/loja'
import { dataLonga, diaDaSemana, dataCurta, numero } from '../dominio/formato'

/** Linha do tempo do contrato: barra larga = previsto, barra estreita = real. Clicar escolhe o dia. */
export function Regua() {
  const { definirRef } = useLoja()
  const { obra, matriz, ref } = useObra()
  const area = useRef<HTMLDivElement>(null)
  const [sobre, setSobre] = useState<number | null>(null)
  const { dias, totalPrevisto, totalReal } = matriz
  const maximo = Math.max(1, ...totalPrevisto, ...totalReal)
  const etapas = ref.tipo === 'etapas' ? etapasDe(obra, ref.etapaIds) : []
  const marcado = (d: string) => (ref.tipo === 'dia' ? ref.dia === d : etapas.some((e) => e.inicio <= d && d <= e.fim))

  const indice = (e: PointerEvent) => {
    const r = area.current!.getBoundingClientRect()
    return Math.min(dias.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * dias.length)))
  }
  const escolher = (i: number) => definirRef({ tipo: 'dia', dia: dias[Math.min(dias.length - 1, Math.max(0, i))] })
  const pico = totalPrevisto.indexOf(Math.max(...totalPrevisto))
  const iAtual = ref.tipo === 'dia' ? dias.indexOf(ref.dia) : etapas.length ? Math.max(0, dias.findIndex(marcado)) : pico
  const tecla = (e: KeyboardEvent) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1, PageDown: 7, PageUp: -7 }[e.key]
    if (passo) { e.preventDefault(); escolher(iAtual + passo) }
    if (e.key === 'Home') { e.preventDefault(); escolher(0) }
    if (e.key === 'End') { e.preventDefault(); escolher(dias.length - 1) }
  }
  const salto = Math.max(1, Math.ceil(dias.length / 9))
  const ativas = sobre === null ? [] : obra.etapas.filter((e) => e.inicio <= dias[sobre] && dias[sobre] <= e.fim && Object.keys(obra.quantidades[e.id] ?? {}).length)

  return (
    <div className="regua">
      <div className="regua-legenda">
        <span><i className="l-prev" />Previsto</span><span><i className="l-real" />Real na escala</span>
        <span className="regua-dica">Clique em um dia para comparar</span>
      </div>
      <div
        ref={area} className="regua-area" role="slider" tabIndex={0} aria-label="Dia do contrato"
        aria-valuemin={0} aria-valuemax={dias.length - 1} aria-valuenow={iAtual}
        aria-valuetext={`${dataLonga(dias[iAtual])}: previsto ${totalPrevisto[iAtual]}, real ${totalReal[iAtual]}`}
        onKeyDown={tecla} onPointerMove={(e) => setSobre(indice(e))} onPointerLeave={() => setSobre(null)} onClick={(e) => escolher(indice(e as unknown as PointerEvent))}
      >
        <span className="regua-max">{numero(maximo)}</span>
        {dias.map((d, i) => (
          <div key={d} className={'dia' + (marcado(d) ? ' marcado' : '') + (sobre === i ? ' sobre' : '')}>
            <div className="b-prev" style={{ height: `${(totalPrevisto[i] / maximo) * 100}%` }} />
            <div className="b-real" style={{ height: `${(totalReal[i] / maximo) * 100}%` }} />
          </div>
        ))}
        {sobre !== null && (
          <div className="dica" style={sobre > dias.length / 2 ? { right: `${(1 - sobre / dias.length) * 100 + 1}%` } : { left: `${((sobre + 1) / dias.length) * 100 + 1}%` }}>
            <b>{diaDaSemana(dias[sobre])}, {dataLonga(dias[sobre])}</b>
            <span>Previsto {numero(totalPrevisto[sobre])}, real {numero(totalReal[sobre])}</span>
            <small>{ativas.slice(0, 3).map((e) => e.nome).join('; ')}{ativas.length > 3 && ` e mais ${ativas.length - 3}`}</small>
          </div>
        )}
      </div>
      <div className="regua-eixo" aria-hidden>
        {dias.map((d, i) => (i % salto === 0 && i <= dias.length - salto / 2 ? <span key={d} style={{ left: `${((i + 0.5) / dias.length) * 100}%` }}>{dataCurta(d)}</span> : null))}
      </div>
    </div>
  )
}
