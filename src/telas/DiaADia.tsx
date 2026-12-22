import { useMemo, useState } from 'react'
import { Cabecalho, Filtros, Vazio } from '../componentes/base'
import { dataCurta, dataLonga, diaDaSemana, fimDeSemana, numero } from '../dominio/formato'
import { useLoja, useObra } from '../estado/loja'

type Modo = 'previsto' | 'real' | 'saldo'

export function DiaADia() {
  const { definirRef } = useLoja()
  const { obra, matriz } = useObra()
  const [modo, setModo] = useState<Modo>('previsto')
  const { dias, previsto, real, totalPrevisto, totalReal } = matriz
  const funcoes = useMemo(() => obra.funcoes.filter((f) => previsto[f.id].some(Boolean) || real[f.id].some(Boolean)), [obra, previsto, real])
  const valor = (id: string, i: number) => (modo === 'previsto' ? previsto[id][i] : modo === 'real' ? real[id][i] : real[id][i] - previsto[id][i])
  const teto = Math.max(1, ...funcoes.flatMap((f) => dias.map((_, i) => Math.abs(valor(f.id, i)))))
  const total = dias.map((_, i) => (modo === 'previsto' ? totalPrevisto[i] : modo === 'real' ? totalReal[i] : totalReal[i] - totalPrevisto[i]))
  // Raiz quadrada: sem ela, as funções com centenas de pessoas apagam as de 1 ou 2.
  const cor = (v: number) => (v ? { background: `color-mix(in srgb, var(${v < 0 ? '--falta' : modo === 'saldo' ? '--excede' : '--real'}) ${Math.round(10 + Math.sqrt(Math.abs(v) / teto) * 50)}%, var(--papel))` } : undefined)
  if (!dias.length) return <><Cabecalho titulo="Dia a dia" /><Vazio titulo="Cadastre etapas com data para ver o efetivo por dia."><a className="botao principal" href="#precificacao">Abrir precificação</a></Vazio></>
  return (
    <>
      <Cabecalho titulo="Dia a dia" apoio="Efetivo por função em cada dia do contrato. Clique em uma data para abrir a comparação daquele dia.">
        <Filtros rotulo="O que mostrar" valor={modo} aoMudar={setModo} opcoes={[{ id: 'previsto', nome: 'Previsto' }, { id: 'real', nome: 'Real' }, { id: 'saldo', nome: 'Saldo' }]} />
      </Cabecalho>
      <section className="folha">
        <div className="rolagem alta">
          <table className="calor">
            <thead><tr><th className="fixa">Função QQP</th><th className="n">{modo === 'saldo' ? 'Pior' : 'Pico'}</th>
              {dias.map((d) => <th key={d} className={fimDeSemana(d) ? 'fds' : ''}><button type="button" title={`Comparar em ${dataLonga(d)}`} onClick={() => { definirRef({ tipo: 'dia', dia: d }); location.hash = 'painel' }}><small>{diaDaSemana(d)}</small>{dataCurta(d)}</button></th>)}
            </tr></thead>
            <tbody>{funcoes.map((f) => {
              const vs = dias.map((_, i) => valor(f.id, i))
              return <tr key={f.id}><th scope="row" className="fixa" title={f.nome}>{f.nome}</th><td className="n forte">{modo === 'saldo' ? Math.min(...vs) : Math.max(...vs)}</td>{vs.map((v, i) => <td key={i} style={cor(v)}>{v || ''}</td>)}</tr>
            })}</tbody>
            <tfoot><tr><th className="fixa">Total</th><td className="n">{numero(modo === 'saldo' ? Math.min(...total) : Math.max(...total))}</td>{total.map((v, i) => <td key={i}>{v}</td>)}</tr></tfoot>
          </table>
        </div>
      </section>
    </>
  )
}
