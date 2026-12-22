import { Download, Plus, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { baixar, Busca, Cabecalho, Filtros, Janela, Selo, Vazio } from '../componentes/base'
import { Regua } from '../componentes/Regua'
import { novoId } from '../dados/id'
import { gerarPlanilha } from '../dados/exportarPlanilha'
import { chave, comparar, indexarDePara, linhasNaReferencia, totalizar } from '../dominio/calculo'
import { dataCurta, dataLonga, descreverReferencia, numero, plural, porcento, rotuloStatus } from '../dominio/formato'
import type { Comparacao, Referencia } from '../dominio/tipos'
import { useLoja, useObra } from '../estado/loja'

type Filtro = 'previstas' | 'falta' | 'completo' | 'excede' | 'todas'
const passa: Record<Filtro, (c: Comparacao) => boolean> = {
  previstas: (c) => c.status !== 'SEM USO',
  falta: (c) => c.status === 'FALTA',
  completo: (c) => c.status === 'COMPLETO',
  excede: (c) => c.status === 'EXCEDE' || c.status === 'NÃO PREVISTO',
  todas: () => true,
}

export function Painel() {
  const { dados, definirRef, avisar } = useLoja()
  const { obra, resolvida, matriz, ref } = useObra()
  const [filtro, setFiltro] = useState<Filtro>('previstas')
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)
  const comp = useMemo(() => comparar(obra, resolvida, matriz, ref), [obra, resolvida, matriz, ref])
  const t = totalizar(comp)
  const pendencias = resolvida.filter((r) => r.situacao !== 'OK').length
  const comVaga = comp.filter(passa.falta).length
  const visiveis = comp.filter((c) => passa[filtro](c) && chave(c.funcao.nome).includes(chave(busca)))
  const letras = [...new Set([...dados.turnos.map((x) => x.letra), ...obra.escala.map((l) => l.letra)])].filter((l) => comp.some((c) => c.porLetra[l]))
  const teto = Math.max(1, ...visiveis.map((c) => Math.max(c.previsto, c.real)))
  const picoDiario = Math.max(0, ...matriz.totalPrevisto)

  const exportar = async () => {
    try {
      baixar(await gerarPlanilha(dados, obra, ref), `Escala e Histograma - ${obra.nome.replace(/[^\p{L}\d ._-]/gu, '')}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      avisar('Planilha gerada.')
    } catch { avisar('Não consegui gerar a planilha. Tente de novo.', true) }
  }
  if (!matriz.dias.length)
    return <><Cabecalho titulo="Painel" /><Vazio titulo="Esta obra ainda não tem etapas com data."><p>Cadastre etapas e quantidades para o histograma aparecer.</p><a className="botao principal" href="#precificacao">Abrir precificação</a></Vazio></>

  return (
    <>
      <section className="faixa">
        <div className="faixa-topo">
          <div>
            <h1>{obra.nome}</h1>
            <p>{obra.contrato && `Contrato ${obra.contrato}, `}{dataLonga(matriz.dias[0])} a {dataLonga(matriz.dias.at(-1)!)}</p>
          </div>
          <div className="acoes nao-imprimir">
            <button type="button" className="botao claro" onClick={() => window.print()}><Printer size={17} />Imprimir</button>
            <button type="button" className="botao claro" onClick={exportar}><Download size={17} />Exportar Excel</button>
          </div>
        </div>
        <div className="faixa-corpo">
          <div className="leitura">
            <SeletorReferencia valor={ref} aoMudar={definirRef} />
            <p className="placar"><strong>{numero(t.real)}</strong> de {numero(t.previsto)} previstos</p>
            <p className="placar-apoio">
              {t.vagas > 0 ? <>{t.vagas === 1 ? 'Falta' : 'Faltam'} <b>{plural(t.vagas, 'pessoa', 'pessoas')}</b> em {plural(comVaga, 'função', 'funções')}.</> : 'Nenhuma vaga em aberto.'}
              {t.excedentes > 0 && <> {plural(t.excedentes, 'pessoa', 'pessoas')} acima do previsto.</>}
            </p>
            {ref.tipo === 'pico' && t.previsto !== picoDiario && (
              <p className="placar-nota">Soma do pico de cada função. O maior dia do contrato tem {numero(picoDiario)}.</p>
            )}
          </div>
          <Regua />
        </div>
      </section>

      {pendencias > 0 && (
        <p className="alerta">{plural(pendencias, 'linha da escala não entrou', 'linhas da escala não entraram')} na conta. <a href="#escala/pendencias">Resolver {pendencias === 1 ? 'pendência' : 'pendências'}</a></p>
      )}

      <section className="folha">
        <div className="barra">
          <h2>Funções <span className="suave">{descreverReferencia(obra, ref)}</span></h2>
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar função" />
          <Filtros rotulo="Filtrar funções" valor={filtro} aoMudar={setFiltro} opcoes={[
            { id: 'previstas', nome: 'Em uso', n: comp.filter(passa.previstas).length },
            { id: 'falta', nome: 'Falta', n: comVaga },
            { id: 'completo', nome: 'Completo', n: comp.filter(passa.completo).length },
            { id: 'excede', nome: 'Acima', n: comp.filter(passa.excede).length },
            { id: 'todas', nome: 'Todas', n: comp.length },
          ]} />
        </div>
        <div className="rolagem">
          <table>
            <thead><tr><th>Função QQP</th><th className="col-barra">Real sobre previsto</th><th className="n">Previsto</th><th className="n">Real</th><th className="n">Saldo</th><th>Situação</th>{letras.map((l) => <th key={l} className="n">{l}</th>)}</tr></thead>
            <tbody>
              {visiveis.map((c) => (
                <tr key={c.funcao.id}>
                  <th scope="row"><button type="button" className="ligacao" onClick={() => setAberta(c.funcao.id)}>{c.funcao.nome}</button></th>
                  <td className="col-barra"><div className="medidor" style={{ width: `${(Math.max(c.previsto, c.real) / teto) * 100}%` }}>
                    <i style={{ width: `${(c.previsto / Math.max(1, c.previsto, c.real)) * 100}%` }} /><b style={{ width: `${(c.real / Math.max(1, c.previsto, c.real)) * 100}%` }} />
                  </div></td>
                  <td className="n">{c.previsto}</td><td className="n forte">{c.real}</td><td className="n">{c.saldo > 0 ? '+' : ''}{c.saldo}</td>
                  <td><Selo tipo={c.status}>{rotuloStatus(c)}</Selo></td>
                  {letras.map((l) => <td key={l} className="n suave">{c.porLetra[l] ?? ''}</td>)}
                </tr>
              ))}
            </tbody>
            {visiveis.length > 0 && filtro !== 'todas' && busca ? null : (
              <tfoot><tr><th>Total do contrato</th><td className="col-barra" /><td className="n">{numero(t.previsto)}</td><td className="n">{numero(t.real)}</td><td className="n">{t.saldo > 0 ? '+' : ''}{numero(t.saldo)}</td><td>{porcento(t.atendimento)} atendido</td>{letras.map((l) => <td key={l} className="n">{comp.reduce((s, c) => s + (c.porLetra[l] ?? 0), 0)}</td>)}</tr></tfoot>
            )}
          </table>
        </div>
        {!visiveis.length && <Vazio titulo="Nenhuma função com esse filtro." />}
      </section>
      {aberta && <DetalheFuncao comparacao={comp.find((c) => c.funcao.id === aberta)!} aoFechar={() => setAberta(null)} />}
    </>
  )
}

function SeletorReferencia({ valor, aoMudar }: { valor: Referencia; aoMudar: (r: Referencia) => void }) {
  const { obra, matriz } = useObra()
  const v = valor.tipo === 'pico' ? 'pico' : valor.tipo === 'etapa' ? valor.etapaId : 'dia'
  return (
    <div className="referencia">
      <label>Comparar com
        <select value={v} onChange={(e) => {
          const x = e.target.value
          const hoje = new Date().toLocaleDateString('sv-SE')
          aoMudar(x === 'pico' ? { tipo: 'pico' } : x === 'dia' ? { tipo: 'dia', dia: matriz.dias.includes(hoje) ? hoje : matriz.dias[0] } : { tipo: 'etapa', etapaId: x })
        }}>
          <option value="pico">Pico do contrato</option>
          <option value="dia">Um dia específico</option>
          <optgroup label="Etapas">{obra.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome} ({dataCurta(e.inicio)} a {dataCurta(e.fim)})</option>)}</optgroup>
        </select>
      </label>
      {valor.tipo === 'dia' && (
        <label>Dia
          <input type="date" value={valor.dia} min={matriz.dias[0]} max={matriz.dias.at(-1)} onChange={(e) => matriz.dias.includes(e.target.value) && aoMudar({ tipo: 'dia', dia: e.target.value })} />
        </label>
      )}
    </div>
  )
}

function DetalheFuncao({ comparacao: c, aoFechar }: { comparacao: Comparacao; aoFechar: () => void }) {
  const { dados } = useLoja()
  const { obra, resolvida, ref, alterarObra } = useObra()
  const [busca, setBusca] = useState('')
  const [letra, setLetra] = useState(dados.turnos[0]?.letra ?? 'ADM')
  const naFuncao = linhasNaReferencia(obra, resolvida, ref).filter((r) => r.qqpId === c.funcao.id)
  const candidatos = useMemo(() => {
    const depara = indexarDePara(obra)
    const naEscala = new Set(obra.escala.map((l) => l.mat))
    return dados.efetivo.filter((p) => !naEscala.has(p.mat) && depara.get(chave(p.funcao)) === c.funcao.id)
  }, [obra, dados.efetivo, c.funcao.id])
  const achados = candidatos.filter((p) => chave(`${p.mat} ${p.nome} ${p.funcao}`).includes(chave(busca)))
  const turno = dados.turnos.find((t) => t.letra === letra)
  return (
    <Janela lateral titulo={c.funcao.nome} aoFechar={aoFechar}>
      <p className="linha-status"><b>{c.real}</b> de <b>{c.previsto}</b> <Selo tipo={c.status}>{rotuloStatus(c)}</Selo> <span className="suave">{descreverReferencia(obra, ref)}</span></p>
      <h3>Na escala</h3>
      {naFuncao.length ? (
        <ul className="pessoas">{naFuncao.map((r) => (
          <li key={r.linha.id}><span><b>{r.pessoa!.nome}</b><small>{r.linha.mat}, {r.pessoa!.funcao}</small></span><span className="suave">{r.linha.letra} {r.linha.entrada}</span></li>
        ))}</ul>
      ) : <p className="suave">Ninguém desta função na escala.</p>}
      <h3>Disponíveis no efetivo <span className="suave">{numero(candidatos.length)}</span></h3>
      {candidatos.length ? (
        <>
          <div className="barra compacta">
            <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar nome ou matrícula" />
            <label className="em-linha">Entrar na letra <select className="campo" value={letra} onChange={(e) => setLetra(e.target.value)}>{dados.turnos.map((t) => <option key={t.letra}>{t.letra}</option>)}</select></label>
          </div>
          <ul className="pessoas">{achados.slice(0, 60).map((p) => (
            <li key={p.mat}><span><b>{p.nome}</b><small>{p.mat}, {p.funcao}</small></span>
              <button type="button" className="botao pequeno" onClick={() => alterarObra((o) => {
                o.escala.push({ id: novoId(), mat: p.mat, letra, entrada: turno?.entrada ?? '', saida: turno?.saida ?? '', de: '', ate: '', os: '', obs: '' })
              }, `${p.nome} entrou na escala.`)}><Plus size={15} />Escalar</button></li>
          ))}</ul>
          {achados.length > 60 && <p className="suave">Mostrando 60 de {numero(achados.length)}. Use a busca para achar os demais.</p>}
        </>
      ) : <p className="suave">Ninguém do cadastro aponta para esta função no de-para, ou todos já estão na escala.</p>}
    </Janela>
  )
}
