import { Download, Plus, Trash2 } from 'lucide-react'
import { memo, useCallback, useMemo, useState } from 'react'
import { Busca, Cabecalho, Campo, Filtros, Janela, Selo, Vazio } from '../componentes/base'
import { ExportarEscala } from '../componentes/EscalaArquivo'
import { Importador } from '../componentes/Importador'
import { novoId } from '../dados/id'
import { ativoNoPeriodo, chave, extrairMatriculas } from '../dominio/calculo'
import { numero, plural } from '../dominio/formato'
import type { LinhaEscala, LinhaResolvida, Turno } from '../dominio/tipos'
import { useLoja, useObra } from '../estado/loja'

type Filtro = 'todas' | 'hoje' | 'pendencias'
type Mudanca = Partial<Omit<LinhaEscala, 'id'>>
const ORIENTACAO = {
  'NÃO CADASTRADO': 'Matrícula não existe no Efetivo',
  DUPLICADO: 'Matrícula repetida no mesmo período',
  'SEM CORRESPONDÊNCIA': 'Função sem de-para',
} as const

export function Escala({ parametro }: { parametro: string }) {
  const { dados } = useLoja()
  const { obra, resolvida, alterarObra } = useObra()
  const [busca, setBusca] = useState('')
  const [adicionando, setAdicionando] = useState(false)
  const [exportando, setExportando] = useState(false)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [lote, setLote] = useState<Mudanca>({})
  const filtro: Filtro = parametro === 'pendencias' || parametro === 'hoje' ? parametro : 'todas'
  const hoje = new Date().toLocaleDateString('sv-SE')
  const nomes = useMemo(() => new Map(obra.funcoes.map((f) => [f.id, f.nome])), [obra.funcoes])
  const pendencias = resolvida.filter((r) => r.situacao !== 'OK').length
  const visiveis = useMemo(() => {
    const b = chave(busca)
    return resolvida.filter((r) => (filtro === 'todas' || (filtro === 'hoje' ? ativoNoPeriodo(r.linha, hoje, hoje) : r.situacao !== 'OK')) &&
      (!b || chave([r.linha.mat, r.pessoa?.nome, r.pessoa?.funcao, r.qqpId && nomes.get(r.qqpId), r.linha.letra, r.linha.os, r.linha.obs].join(' ')).includes(b)))
  }, [resolvida, filtro, busca, nomes, hoje])
  // Só age sobre o que está marcado E visível: nunca altera linha escondida por filtro.
  const alvo = visiveis.filter((r) => marcadas.has(r.linha.id)).map((r) => r.linha.id)

  const mudar = useCallback((ids: string[], m: Mudanca, mensagem?: string) => alterarObra((o, d) => {
    const alvoIds = new Set(ids)
    const turno = m.letra ? d.turnos.find((t) => t.letra === m.letra) : undefined
    for (const l of o.escala) if (alvoIds.has(l.id)) Object.assign(l, turno?.entrada && { entrada: turno.entrada, saida: turno.saida }, m)
  }, mensagem), [alterarObra])
  const remover = useCallback((ids: string[]) => {
    const s = new Set(ids)
    alterarObra((o) => { o.escala = o.escala.filter((l) => !s.has(l.id)) }, plural(ids.length, 'pessoa removida da escala.', 'pessoas removidas da escala.'))
    setMarcadas(new Set())
  }, [alterarObra])
  const marcar = useCallback((id: string) => setMarcadas((m) => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n }), [])

  return (
    <>
      <Cabecalho titulo="Escala" apoio={`${numero(resolvida.length)} linhas, ${numero(resolvida.length - pendencias)} contando no histograma.`}>
        <Importador botao="escala" />
        <button type="button" className="botao" disabled={!resolvida.length} onClick={() => setExportando(true)}><Download size={17} />Exportar escala</button>
        <button type="button" className="botao principal" onClick={() => setAdicionando(true)}><Plus size={17} />Adicionar pessoas</button>
      </Cabecalho>
      <section className="folha">
        <div className="barra">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar matrícula, nome, função, letra ou OS" />
          <Filtros<Filtro> rotulo="Filtrar escala" valor={filtro} aoMudar={(f) => { location.hash = f === 'todas' ? 'escala' : 'escala/' + f }}
            opcoes={[{ id: 'todas', nome: 'Todas', n: resolvida.length }, { id: 'hoje', nome: 'Na obra hoje', n: resolvida.filter((r) => ativoNoPeriodo(r.linha, hoje, hoje)).length }, { id: 'pendencias', nome: 'Pendências', n: pendencias }]} />
        </div>
        {alvo.length > 0 && (
          <form className="lote" onSubmit={(e) => {
            e.preventDefault()
            const m = Object.fromEntries(Object.entries(lote).filter(([, v]) => v)) as Mudanca
            if (Object.keys(m).length) mudar(alvo, m, plural(alvo.length, 'linha alterada.', 'linhas alteradas.'))
            setLote({}); setMarcadas(new Set())
          }}>
            <b>{plural(alvo.length, 'selecionada', 'selecionadas')}</b>
            <label>Letra <select className="campo" value={lote.letra ?? ''} onChange={(e) => setLote({ ...lote, letra: e.target.value })}><option value="">manter</option>{dados.turnos.map((t) => <option key={t.letra}>{t.letra}</option>)}</select></label>
            <label>De <input className="campo" type="date" value={lote.de ?? ''} onChange={(e) => setLote({ ...lote, de: e.target.value })} /></label>
            <label>Até <input className="campo" type="date" value={lote.ate ?? ''} onChange={(e) => setLote({ ...lote, ate: e.target.value })} /></label>
            <label>OS <input className="campo curto" value={lote.os ?? ''} onChange={(e) => setLote({ ...lote, os: e.target.value })} /></label>
            <button className="botao principal pequeno">Aplicar</button>
            <button type="button" className="botao perigo pequeno" onClick={() => remover(alvo)}><Trash2 size={15} />Remover</button>
          </form>
        )}
        {visiveis.length ? (
          <div className="rolagem alta">
            <table className="edicao">
              <thead><tr>
                <th><input type="checkbox" aria-label="Selecionar todas as visíveis" checked={alvo.length === visiveis.length} onChange={(e) => setMarcadas(e.target.checked ? new Set(visiveis.map((r) => r.linha.id)) : new Set())} /></th>
                <th className="n">Matrícula</th><th>Nome</th><th>Função Plamont</th><th>Função QQP</th><th>Letra</th><th>Entrada</th><th>Saída</th><th>De</th><th>Até</th><th>OS</th><th>Observação</th><th><span className="oculto">Remover</span></th>
              </tr></thead>
              <tbody>{visiveis.map((r) => <Linha key={r.linha.id} r={r} qqp={r.qqpId ? nomes.get(r.qqpId)! : ''} marcada={marcadas.has(r.linha.id)} turnos={dados.turnos} mudar={mudar} remover={remover} marcar={marcar} />)}</tbody>
            </table>
          </div>
        ) : resolvida.length === 0 ? (
          <Vazio titulo="A escala está vazia."><p>Importe a escala semanal em Excel, cole as matrículas ou busque pelo nome.</p><button type="button" className="botao principal" onClick={() => setAdicionando(true)}>Adicionar pessoas</button></Vazio>
        ) : <Vazio titulo={filtro === 'pendencias' && !busca ? 'Nenhuma pendência. Todas as linhas entram no histograma.' : 'Nada encontrado com essa busca.'} />}
      </section>
      {exportando && <ExportarEscala aoFechar={() => setExportando(false)} />}
      {adicionando && <Adicionar aoFechar={() => setAdicionando(false)} />}
    </>
  )
}

const Linha = memo(function Linha({ r, qqp, marcada, turnos, mudar, remover, marcar }: {
  r: LinhaResolvida; qqp: string; marcada: boolean; turnos: Turno[]
  mudar: (ids: string[], m: Mudanca) => void; remover: (ids: string[]) => void; marcar: (id: string) => void
}) {
  const l = r.linha
  const nome = r.pessoa?.nome ?? l.mat
  const m = (x: Mudanca) => mudar([l.id], x)
  return (
    <tr className={marcada ? 'marcada' : ''}>
      <td><input type="checkbox" aria-label={`Selecionar ${nome}`} checked={marcada} onChange={() => marcar(l.id)} /></td>
      <td className="n">{l.mat}</td>
      <td className="forte corta" title={r.pessoa?.nome}>{r.pessoa?.nome ?? '–'}</td>
      <td className="corta" title={r.pessoa?.funcao}>{r.pessoa?.funcao ?? '–'}</td>
      <td className={r.situacao === 'OK' ? 'corta' : ''} title={qqp}>{r.situacao === 'OK' ? qqp : <><Selo tipo={r.situacao}>{ORIENTACAO[r.situacao]}</Selo> {r.situacao === 'SEM CORRESPONDÊNCIA' && <a href="#depara/sem">Resolver</a>}{r.situacao === 'NÃO CADASTRADO' && <a href={`#efetivo/novo-${l.mat}`}>Cadastrar</a>}</>}</td>
      <td><select aria-label={`Letra de ${nome}`} value={l.letra} onChange={(e) => m({ letra: e.target.value })}>{[...new Set([l.letra, ...turnos.map((t) => t.letra)])].map((t) => <option key={t}>{t}</option>)}</select></td>
      <td><Campo type="time" aria-label={`Entrada de ${nome}`} valor={l.entrada} aoMudar={(entrada) => m({ entrada })} /></td>
      <td><Campo type="time" aria-label={`Saída de ${nome}`} valor={l.saida} aoMudar={(saida) => m({ saida })} /></td>
      <td><Campo type="date" aria-label={`Primeiro dia de ${nome}`} className={l.de ? '' : 'sem-valor'} valor={l.de} aoMudar={(de) => m({ de })} /></td>
      <td><Campo type="date" aria-label={`Último dia de ${nome}`} className={l.ate ? '' : 'sem-valor'} valor={l.ate} aoMudar={(ate) => m({ ate })} aria-invalid={!!l.de && !!l.ate && l.ate < l.de} /></td>
      <td><Campo className="curto" aria-label={`OS de ${nome}`} valor={l.os} aoMudar={(os) => m({ os })} /></td>
      <td><Campo aria-label={`Observação de ${nome}`} valor={l.obs} aoMudar={(obs) => m({ obs })} /></td>
      <td><button type="button" className="icone" aria-label={`Remover ${nome}`} onClick={() => remover([l.id])}><Trash2 size={16} /></button></td>
    </tr>
  )
})

function Adicionar({ aoFechar }: { aoFechar: () => void }) {
  const { dados } = useLoja()
  const { obra, efetivo, alterarObra } = useObra()
  const [texto, setTexto] = useState('')
  const [busca, setBusca] = useState('')
  const [p, setP] = useState({ letra: dados.turnos[0]?.letra ?? 'ADM', de: '', ate: '', os: '' })
  const naEscala = new Set(obra.escala.map((l) => l.mat))
  const lidas = extrairMatriculas(texto)
  const novas = lidas.filter((m) => !naEscala.has(m))
  const semCadastro = novas.filter((m) => !efetivo.has(m))
  const b = chave(busca)
  const achados = b.length < 2 ? [] : dados.efetivo.filter((x) => chave(`${x.mat} ${x.nome} ${x.funcao}`).includes(b)).slice(0, 30)
  const turno = dados.turnos.find((t) => t.letra === p.letra)
  return (
    <Janela titulo="Adicionar pessoas" aoFechar={aoFechar}>
      <div className="duas">
        <div>
          <label className="rotulo" htmlFor="mats">Cole as matrículas</label>
          <textarea id="mats" className="campo" rows={9} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'Uma por linha, como sai do Excel.\nNomes e funções colados junto são ignorados.'} />
          <p className="suave" aria-live="polite">
            {lidas.length === 0 ? 'Nenhuma matrícula ainda.' : `${plural(lidas.length, 'matrícula lida', 'matrículas lidas')}.`}
            {lidas.length > novas.length && ` ${lidas.length - novas.length} já na escala, serão ignoradas.`}
          </p>
          {semCadastro.length > 0 && <p className="alerta-texto">{plural(semCadastro.length, 'não está', 'não estão')} no efetivo: {semCadastro.slice(0, 6).join(', ')}{semCadastro.length > 6 && '…'}. Entram como pendência.</p>}
        </div>
        <div>
          <label className="rotulo">Ou busque no efetivo<Busca valor={busca} aoMudar={setBusca} rotulo="Nome, matrícula ou função" /></label>
          <ul className="pessoas baixa">{achados.map((x) => (
            <li key={x.mat}><span><b>{x.nome}</b><small>{x.mat}, {x.funcao}</small></span>
              {naEscala.has(x.mat) ? <span className="suave">na escala</span> : lidas.includes(x.mat) ? <span className="suave">incluída</span> :
                <button type="button" className="botao pequeno" onClick={() => setTexto((t) => (t.trim() ? t.trimEnd() + '\n' : '') + x.mat)}>Incluir</button>}</li>
          ))}</ul>
        </div>
      </div>
      <fieldset className="parametros"><legend>Valem para todas</legend>
        <label>Letra <select className="campo" value={p.letra} onChange={(e) => setP({ ...p, letra: e.target.value })}>{dados.turnos.map((t) => <option key={t.letra}>{t.letra}</option>)}</select></label>
        <label>Primeiro dia <input type="date" className="campo" value={p.de} onChange={(e) => setP({ ...p, de: e.target.value })} /></label>
        <label>Último dia <input type="date" className="campo" value={p.ate} onChange={(e) => setP({ ...p, ate: e.target.value })} /></label>
        <label>OS <input className="campo curto" value={p.os} onChange={(e) => setP({ ...p, os: e.target.value })} /></label>
      </fieldset>
      <p className="suave">Sem datas, a pessoa conta em todos os dias do contrato.</p>
      <footer>
        <button type="button" className="botao principal" disabled={!novas.length} onClick={() => {
          alterarObra((o) => { for (const mat of novas) o.escala.push({ id: novoId(), mat, ...p, entrada: turno?.entrada ?? '', saida: turno?.saida ?? '', obs: '' }) }, plural(novas.length, 'pessoa adicionada.', 'pessoas adicionadas.'))
          aoFechar()
        }}>Adicionar {novas.length ? plural(novas.length, 'pessoa', 'pessoas') : 'pessoas'}</button>
      </footer>
    </Janela>
  )
}
