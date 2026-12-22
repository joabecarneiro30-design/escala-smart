import { useMemo, useState } from 'react'
import { cabecalhoPadrao, escaladosNoDia, gerarEscala } from '../dados/exportarEscala'
import type { ResultadoImportacao } from '../dados/importarPlanilha'
import { aplicarEscala } from '../dominio/escala'
import { indexarEfetivo, resolverEscala, somarDias } from '../dominio/calculo'
import { dataLonga, plural } from '../dominio/formato'
import { mesclarEfetivo, sugerirDePara } from '../dominio/obra'
import type { Dados } from '../dominio/tipos'
import { useLoja, useObra } from '../estado/loja'
import { baixar, Janela } from './base'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Mostra quem entra, quem sai e quem muda antes de gravar a escala importada. */
export function ConferenciaEscala({ r, base, aoFechar }: { r: ResultadoImportacao; base: Dados; aoFechar: () => void }) {
  const { substituir } = useLoja()
  const lida = r.escala!
  const osDasLinhas = [...new Set(lida.linhas.map((l) => l.os).filter(Boolean))]
  const osTitulo = lida.cabecalho?.os ?? ''
  const divergente = !!osTitulo && osDasLinhas.some((o) => o !== osTitulo)
  const [obraId, setObraId] = useState(base.obras.some((o) => o.id === base.obraAtualId) ? base.obraAtualId : base.obras[0].id)
  const [vigencia, setVigencia] = useState(lida.data)
  const [encerrar, setEncerrar] = useState(true)
  const [usarTitulo, setUsarTitulo] = useState(true)
  const alvo = base.obras.find((o) => o.id === obraId)!

  const previa = useMemo(() => {
    // Só entra no cadastro quem ainda não existe: a função já conferida no sistema prevalece.
    const cadastrados = new Set(base.efetivo.map((p) => p.mat))
    const partida = base.efetivo.length ? base.efetivo : r.efetivo
    if (partida !== base.efetivo) partida.forEach((p) => cadastrados.add(p.mat))
    const novos = lida.pessoas.filter((p, i, t) => !cadastrados.has(p.mat) && t.findIndex((x) => x.mat === p.mat) === i)
    const efetivo = novos.length ? mesclarEfetivo(partida, novos) : partida
    const linhas = lida.linhas.map((l) => (osTitulo && (usarTitulo || !l.os) ? { ...l, os: osTitulo } : l))
    const res = aplicarEscala(alvo.escala, linhas, { vigencia, encerrarAusentes: encerrar })
    const obra = sugerirDePara({ ...alvo, escala: res.escala, cabecalho: lida.cabecalho ?? alvo.cabecalho }, efetivo)
    const doArquivo = new Set(lida.linhas.map((l) => l.mat))
    const pendencias = resolverEscala(obra, indexarEfetivo(efetivo)).filter((x) => x.situacao !== 'OK' && doArquivo.has(x.linha.mat)).length
    return { res, obra, efetivo, novos, pendencias, nomes: new Map(efetivo.map((p) => [p.mat, p.nome])) }
  }, [base, r, lida, alvo, vigencia, encerrar, usarTitulo, osTitulo])
  const { res, obra, efetivo, novos, pendencias, nomes } = previa
  const pessoasNoArquivo = lida.linhas.length - res.repetidas.length

  const confirmar = () => {
    aoFechar()
    substituir({
      ...base, efetivo, logo: r.logo ?? base.logo, obraAtualId: obraId,
      obras: base.obras.map((o) => (o.id === obraId ? obra : o)),
    }, 'Escala importada.')
    location.hash = 'escala'
  }
  const lista = (titulo: string, mats: string[]) => mats.length > 0 && (
    <details className="detalhe"><summary>{titulo}</summary><ul className="colunas">{mats.map((m) => <li key={m}>{nomes.get(m) ?? m}</li>)}</ul></details>
  )
  return (
    <Janela titulo="Conferir escala" aoFechar={aoFechar}>
      <dl className="resumo">
        <dt>Arquivo</dt><dd>{lida.cabecalho ? `OS ${lida.cabecalho.os} - ${lida.cabecalho.titulo}` : 'Escala sem título'}</dd>
        <dt>Data da escala</dt><dd>{lida.data ? dataLonga(lida.data) : 'não informada'}</dd>
        <dt>Pessoas</dt><dd>{pessoasNoArquivo}</dd>
      </dl>
      <fieldset className="opcoes"><legend>Como entra no sistema</legend>
        <label className="par">Obra
          <select className="campo" value={obraId} onChange={(e) => setObraId(e.target.value)}>{base.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select>
        </label>
        <label className="par">Vale a partir de
          <input type="date" className="campo" value={vigencia} onChange={(e) => setVigencia(e.target.value)} />
        </label>
        <p className="suave">{vigencia ? 'Quem entra passa a contar deste dia em diante. Os dias anteriores ficam como estão.' : 'Sem data, as pessoas contam no contrato inteiro e o histórico anterior não é guardado.'}</p>
        {alvo.escala.length > 0 && (
          <label><input type="checkbox" checked={encerrar} onChange={(e) => setEncerrar(e.target.checked)} />Quem não está no arquivo sai da escala{vigencia && ` em ${dataLonga(somarDias(vigencia, -1))}`}</label>
        )}
      </fieldset>
      {divergente && (
        <fieldset className="opcoes destaque"><legend>A OS do título e a das linhas são diferentes</legend>
          <label><input type="radio" name="os" checked={usarTitulo} onChange={() => setUsarTitulo(true)} />Usar {osTitulo} em todas (título da escala)</label>
          <label><input type="radio" name="os" checked={!usarTitulo} onChange={() => setUsarTitulo(false)} />Manter {osDasLinhas.slice(0, 3).join(', ')} (coluna ao lado da tabela)</label>
        </fieldset>
      )}
      <div className="mudancas"><h3>O que muda na escala</h3>
        {lista(plural(res.entram.length, 'pessoa entra', 'pessoas entram'), res.entram)}
        {lista(plural(res.saem.length, 'pessoa sai', 'pessoas saem'), res.saem)}
        {lista(plural(res.mudam.length, 'pessoa muda de letra, horário, OS ou observação', 'pessoas mudam de letra, horário, OS ou observação'), res.mudam)}
        {res.iguais > 0 && <p>{plural(res.iguais, 'pessoa continua igual', 'pessoas continuam iguais')}.</p>}
        {lista(plural(novos.length, 'pessoa será cadastrada no efetivo', 'pessoas serão cadastradas no efetivo'), novos.map((p) => p.mat))}
        {res.repetidas.length > 0 && <p>{plural(res.repetidas.length, 'matrícula repetida no arquivo contou', 'matrículas repetidas no arquivo contaram')} uma vez só: {res.repetidas.join(', ')}.</p>}
        {pendencias > 0 && <p className="alerta-texto">{plural(pendencias, 'pessoa ficará', 'pessoas ficarão')} como pendência, fora do histograma, até ter função QQP no de-para.</p>}
      </div>
      <footer><button type="button" className="botao" onClick={aoFechar}>Cancelar</button><button type="button" className="botao principal" onClick={confirmar}>Importar escala</button></footer>
    </Janela>
  )
}

/** Gera a escala de um dia no modelo semanal da obra. */
export function ExportarEscala({ aoFechar }: { aoFechar: () => void }) {
  const { dados, avisar } = useLoja()
  const { obra, resolvida, matriz, alterarObra } = useObra()
  const hoje = new Date().toLocaleDateString('sv-SE')
  const [dia, setDia] = useState(matriz.dias.length && !matriz.dias.includes(hoje) ? matriz.dias[0] : hoje)
  const [cab, setCab] = useState(() => cabecalhoPadrao(obra))
  const [gerando, setGerando] = useState(false)
  const escalados = dia ? escaladosNoDia(resolvida, dia) : []
  return (
    <Janela titulo="Exportar escala" aoFechar={aoFechar}>
      <form className="formulario" onSubmit={async (e) => {
        e.preventDefault()
        setGerando(true)
        try {
          const limpo = { os: cab.os.trim(), titulo: cab.titulo.trim(), planejamento: cab.planejamento.trim() }
          const arquivo = await gerarEscala(dados, resolvida, dia, limpo)
          const nome = [limpo.os && `OS ${limpo.os}`, limpo.titulo, dataLonga(dia).replaceAll('/', '.')].filter(Boolean).join(' - ').replace(/[^\p{L}\d ._-]/gu, '')
          baixar(arquivo, nome + '.xlsx', XLSX)
          if (JSON.stringify(limpo) !== JSON.stringify(obra.cabecalho)) alterarObra((o) => { o.cabecalho = limpo })
          avisar('Escala gerada.')
          aoFechar()
        } catch { avisar('Não consegui gerar a escala. Tente de novo.', true); setGerando(false) }
      }}>
        <div className="parametros">
          <label>Data<input type="date" className="campo" required value={dia} onChange={(e) => setDia(e.target.value)} /></label>
          <label>OS<input className="campo curto" value={cab.os} placeholder="100.01" onChange={(e) => setCab({ ...cab, os: e.target.value })} /></label>
        </div>
        <label>Título<input className="campo" value={cab.titulo} onChange={(e) => setCab({ ...cab, titulo: e.target.value })} /></label>
        <label>Planejamento<input className="campo" value={cab.planejamento} placeholder="Nomes separados por I" onChange={(e) => setCab({ ...cab, planejamento: e.target.value })} /></label>
        <p className="suave">{plural(escalados.length, 'pessoa escalada', 'pessoas escaladas')} neste dia, na ordem da tela. Observações iguais em linhas seguidas saem em uma célula só.{!dados.logo && ' O logotipo aparece depois que você importar uma escala no modelo da empresa.'}</p>
        <footer><button className="botao principal" disabled={!escalados.length || gerando}>{gerando ? 'Gerando…' : 'Exportar escala'}</button></footer>
      </form>
    </Janela>
  )
}
