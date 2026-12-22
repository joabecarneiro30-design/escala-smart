import { FileSpreadsheet, FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { ErroPlanilha, lerPlanilha, type ResultadoImportacao } from '../dados/importarPlanilha'
import { calcularMatriz, chave } from '../dominio/calculo'
import { aproveitarDePara, atualizarObra, compararRevisao, dadosVazios, mesclarEfetivo, numeroDaObra, sugerirDePara } from '../dominio/obra'
import { dataLonga, numero, plural } from '../dominio/formato'
import type { Obra } from '../dominio/tipos'
import { useLoja } from '../estado/loja'
import { Janela } from './base'
import { ConferenciaEscala } from './EscalaArquivo'

const TIPOS = '.xlsb,.xlsx,.xlsm'

/** Sem `botao`: quadro para arrastar qualquer arquivo. Com `botao`: só o botão, para a barra de uma tela. */
export function Importador({ botao }: { botao?: 'precificacao' | 'escala' }) {
  const { dados, avisar } = useLoja()
  const entrada = useRef<HTMLInputElement>(null)
  const [lendo, setLendo] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const [erro, setErro] = useState('')
  const [r, setR] = useState<ResultadoImportacao | null>(null)

  const ler = async (arquivo: File | undefined) => {
    if (!arquivo) return
    setErro(''); setLendo(true)
    await new Promise((ok) => setTimeout(ok, 30)) // deixa a tela mostrar "Lendo"
    try {
      const x = lerPlanilha(await arquivo.arrayBuffer(), arquivo.name)
      if (botao === 'escala' && !x.escala) throw new ErroPlanilha('Este arquivo não tem uma aba ESCALA com matrículas preenchidas.')
      if (botao === 'precificacao' && !x.obra) throw new ErroPlanilha('Este arquivo não tem precificação. Se for uma escala, importe na tela Escala.')
      setR(x)
    } catch (e) {
      const m = e instanceof ErroPlanilha ? e.message : 'Não consegui ler este arquivo. Confira se é o arquivo certo.'
      if (botao) avisar(m, true)
      else setErro(m)
    }
    setLendo(false)
    if (entrada.current) entrada.current.value = ''
  }
  const campo = <input ref={entrada} type="file" accept={TIPOS} hidden onChange={(e) => void ler(e.target.files?.[0])} />
  const escolher = () => entrada.current?.click()
  const base = dados.demonstracao && botao !== 'escala' ? dadosVazios() : dados
  const soEscala = r?.escala && base.obras.length > 0 && (botao === 'escala' || !r.obra)
  return (
    <>
      {botao ? (
        <button type="button" className={botao === 'escala' ? 'botao' : 'botao principal'} disabled={lendo} onClick={escolher}><FileUp size={17} />{lendo ? 'Lendo arquivo…' : botao === 'escala' ? 'Importar escala' : 'Importar precificação'}</button>
      ) : (
        <div className={arrastando ? 'soltar ativo' : 'soltar'} onDragOver={(e) => { e.preventDefault(); setArrastando(true) }} onDragLeave={() => setArrastando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastando(false); void ler(e.dataTransfer.files[0]) }}>
          <FileSpreadsheet size={30} aria-hidden />
          <p><b>Arraste o arquivo do Excel para cá</b><br />Precificação (.xlsb), escala semanal, planilha de escala e histograma, ou lista com matrícula, nome e função.</p>
          <button type="button" className="botao principal" disabled={lendo} onClick={escolher}>{lendo ? 'Lendo arquivo…' : 'Escolher arquivo'}</button>
        </div>
      )}
      {campo}
      {erro && <p className="alerta" role="alert">{erro}</p>}
      {r && (soEscala ? <ConferenciaEscala r={r} base={base} aoFechar={() => setR(null)} /> : <Conferencia key={dados.obraAtualId} r={r} aoFechar={() => setR(null)} />)}
    </>
  )
}

/** Qual obra esta importação deve atualizar: a de mesmo número ou nome, ou a aberta se ainda estiver vazia. */
function obraCorrespondente(obras: Obra[], aberta: Obra | undefined, nova: Obra): Obra | undefined {
  const n = numeroDaObra(nova)
  return obras.find((o) => (n ? numeroDaObra(o) === n && (!o.contrato || !nova.contrato || o.contrato === nova.contrato) : chave(o.nome) === chave(nova.nome)))
    ?? (aberta && !aberta.etapas.length ? aberta : undefined)
}

function Conferencia({ r, aoFechar }: { r: ResultadoImportacao; aoFechar: () => void }) {
  const { dados, substituir, definirRef } = useLoja()
  // Dados de exemplo saem de cena quando entra dado real.
  const base = dados.demonstracao ? dadosVazios() : dados
  const aberta = base.obras.find((o) => o.id === base.obraAtualId) ?? base.obras[0]
  const [destino, setDestino] = useState<string>(() => (r.obra && obraCorrespondente(base.obras, aberta, r.obra)?.id) || 'nova')
  const [manter, setManter] = useState(true)
  const alvo = base.obras.find((o) => o.id === destino)
  const ehPreco = r.origem === 'precificacao'
  const efetivo = r.efetivo.length ? mesclarEfetivo(base.efetivo, r.efetivo) : base.efetivo

  const montar = (): Obra | null => {
    if (!r.obra) return null
    if (alvo) {
      const o = atualizarObra(alvo, r.obra, ehPreco || manter)
      return sugerirDePara(ehPreco ? { ...o, nome: alvo.nome, contrato: alvo.contrato || r.obra.contrato } : o, efetivo)
    }
    const modelo = aberta?.depara.length ? aberta : base.obras.find((o) => o.depara.length)
    return sugerirDePara(ehPreco ? aproveitarDePara(r.obra, modelo) : r.obra, efetivo)
  }
  const pronta = montar()
  const dif = alvo?.etapas.length && r.obra ? compararRevisao(alvo, r.obra) : null
  const semMudanca = dif && !dif.etapasNovas.length && !dif.etapasRemovidas.length && !dif.datas.length && !dif.quantidades.length
  const matriz = r.obra && calcularMatriz(r.obra, [])

  const confirmar = () => {
    let { obras, obraAtualId } = base
    if (pronta) {
      obras = alvo ? obras.map((o) => (o.id === alvo.id ? pronta : o)) : [...obras, pronta]
      obraAtualId = pronta.id
    }
    aoFechar()
    substituir({ ...base, efetivo, obras, obraAtualId, logo: r.logo ?? base.logo }, ehPreco ? 'Precificação importada.' : 'Planilha importada.')
    definirRef({ tipo: 'pico' })
    location.hash = pronta ? 'painel' : 'efetivo'
  }
  const comDePara = pronta?.depara.filter((d) => d.qqpId).length ?? 0
  return (
    <Janela titulo={ehPreco ? 'Conferir precificação' : 'Conferir antes de importar'} aoFechar={aoFechar}>
      <dl className="resumo">
        {r.obra && matriz && <>
          <dt>Obra</dt><dd>{r.obra.nome}{r.obra.contrato && ` (CT ${r.obra.contrato})`}</dd>
          <dt>Período</dt><dd>{matriz.dias.length ? `${dataLonga(matriz.dias[0])} a ${dataLonga(matriz.dias.at(-1)!)}` : 'sem datas'}</dd>
          <dt>Efetivo no maior dia</dt><dd>{plural(Math.max(0, ...matriz.totalPrevisto), 'pessoa', 'pessoas')}</dd>
          <dt>De-para</dt><dd>{comDePara ? `${plural(comDePara, 'função Plamont ligada', 'funções Plamont ligadas')}${ehPreco ? ' automaticamente' : ''}` : 'ainda vazio'}</dd>
        </>}
        {!ehPreco && r.obra && <><dt>Escala</dt><dd>{r.obra.escala.length ? plural(r.obra.escala.length, 'matrícula lançada', 'matrículas lançadas') : 'nenhuma matrícula lançada'}</dd></>}
        {!ehPreco && <><dt>Efetivo</dt><dd>{r.efetivo.length ? plural(r.efetivo.length, 'pessoa', 'pessoas') : 'não veio nesta planilha'}</dd></>}
      </dl>

      {r.obra && base.obras.length > 0 && (
        <fieldset className="opcoes"><legend>Onde entra</legend>
          <label className="em-linha">Obra
            <select className="campo" value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value="nova">Criar obra nova</option>
              {base.obras.map((o) => <option key={o.id} value={o.id}>Atualizar {o.nome}</option>)}
            </select>
          </label>
          {alvo && (ehPreco
            ? <p className="suave">A escala ({plural(alvo.escala.length, 'linha', 'linhas')}) e o de-para desta obra são mantidos. Só a precificação muda.</p>
            : <label><input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} />Manter a escala já lançada no sistema ({plural(alvo.escala.length, 'linha', 'linhas')})</label>)}
        </fieldset>
      )}

      {dif && (
        <div className="mudancas"><h3>O que muda nesta obra</h3>
          {semMudanca ? <p>Nada: a precificação é igual à que já está no sistema.</p> : <ul className="observacoes">
            {dif.etapasNovas.length > 0 && <li>Etapas que entram: {dif.etapasNovas.join('; ')}.</li>}
            {dif.etapasRemovidas.length > 0 && <li>Etapas que saem: {dif.etapasRemovidas.join('; ')}.</li>}
            {dif.datas.length > 0 && <li>Datas alteradas: {dif.datas.join('; ')}.</li>}
            {dif.quantidades.slice(0, 8).map((q) => <li key={q.funcao + q.etapa}>{q.funcao} em {q.etapa}: de {q.antes} para {q.depois}.</li>)}
            {dif.quantidades.length > 8 && <li>E mais {plural(dif.quantidades.length - 8, 'quantidade alterada', 'quantidades alteradas')}.</li>}
          </ul>}
        </div>
      )}

      {r.obra && (
        <details className="detalhe" open={!dif}><summary>{plural(r.obra.etapas.length, 'etapa', 'etapas')} com efetivo e {plural(r.obra.funcoes.length, 'função', 'funções')}</summary>
          <div className="rolagem"><table><thead><tr><th>Etapa</th><th>Início</th><th>Término</th><th className="n">Pessoas</th></tr></thead>
            <tbody>{r.obra.etapas.map((e) => <tr key={e.id}><td>{e.nome}</td><td>{dataLonga(e.inicio)}</td><td>{dataLonga(e.fim)}</td><td className="n">{numero(Object.values(r.obra!.quantidades[e.id]).reduce((s, n) => s + n, 0))}</td></tr>)}</tbody></table></div>
        </details>
      )}
      {r.avisos.length > 0 && <><h3>Observações da leitura</h3><ul className="observacoes">{r.avisos.map((a) => <li key={a}>{a}</li>)}</ul></>}
      <footer><button type="button" className="botao" onClick={aoFechar}>Cancelar</button><button type="button" className="botao principal" onClick={confirmar}>{!r.obra ? 'Importar efetivo' : alvo ? 'Atualizar obra' : 'Criar obra'}</button></footer>
    </Janela>
  )
}
