import { FileSpreadsheet } from 'lucide-react'
import { useRef, useState } from 'react'
import { ErroPlanilha, lerPlanilha, type ResultadoImportacao } from '../dados/importarPlanilha'
import { chave } from '../dominio/calculo'
import { atualizarObra, dadosVazios, mesclarEfetivo } from '../dominio/obra'
import { numero, plural } from '../dominio/formato'
import { useLoja } from '../estado/loja'
import { Janela } from './base'

export function Importador() {
  const { dados, substituir, definirRef } = useLoja()
  const entrada = useRef<HTMLInputElement>(null)
  const [lendo, setLendo] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const [erro, setErro] = useState('')
  const [r, setR] = useState<ResultadoImportacao | null>(null)
  const atual = dados.demonstracao ? undefined : dados.obras.find((o) => o.id === dados.obraAtualId)
  const [destino, setDestino] = useState<'nova' | 'atualizar'>('nova')
  const [manter, setManter] = useState(true)

  const ler = async (arquivo: File | undefined) => {
    if (!arquivo) return
    setErro(''); setLendo(true)
    await new Promise((ok) => setTimeout(ok, 30)) // deixa a tela mostrar "Lendo"
    try {
      const x = lerPlanilha(await arquivo.arrayBuffer())
      const mesma = atual && x.obra && (chave(atual.nome) === chave(x.obra.nome))
      setDestino(mesma ? 'atualizar' : 'nova'); setManter(true); setR(x)
    } catch (e) {
      setErro(e instanceof ErroPlanilha ? e.message : 'Não consegui ler esta planilha. Confira se é o arquivo certo.')
    }
    setLendo(false)
    if (entrada.current) entrada.current.value = ''
  }
  const confirmar = () => {
    // Dados de exemplo saem de cena quando entra dado real.
    const base = dados.demonstracao ? dadosVazios() : dados
    const efetivo = r!.efetivo.length ? mesclarEfetivo(base.efetivo, r!.efetivo) : base.efetivo
    let { obras, obraAtualId } = base
    if (r!.obra) {
      if (destino === 'atualizar' && atual) obras = obras.map((o) => (o.id === atual.id ? atualizarObra(o, r!.obra!, manter) : o))
      else { obras = [...obras, r!.obra]; obraAtualId = r!.obra.id }
    }
    substituir({ ...base, efetivo, obras, obraAtualId }, 'Planilha importada.')
    definirRef({ tipo: 'pico' })
    setR(null)
    location.hash = r!.obra ? 'painel' : 'efetivo'
  }
  return (
    <>
      <div className={arrastando ? 'soltar ativo' : 'soltar'} onDragOver={(e) => { e.preventDefault(); setArrastando(true) }} onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); void ler(e.dataTransfer.files[0]) }}>
        <FileSpreadsheet size={30} aria-hidden />
        <p><b>Arraste a planilha ESCALA_HISTOGRAMA_QQP para cá</b><br />ou uma lista simples com matrícula, nome e função.</p>
        <button type="button" className="botao principal" disabled={lendo} onClick={() => entrada.current?.click()}>{lendo ? 'Lendo planilha…' : 'Escolher arquivo'}</button>
        <input ref={entrada} type="file" accept=".xlsx" hidden onChange={(e) => void ler(e.target.files?.[0])} />
      </div>
      {erro && <p className="alerta" role="alert">{erro}</p>}
      {r && (
        <Janela titulo="Conferir antes de importar" aoFechar={() => setR(null)}>
          <dl className="resumo">
            {r.obra && <><dt>Obra</dt><dd>{r.obra.nome}{r.obra.contrato && ` (CT ${r.obra.contrato})`}</dd>
              <dt>Precificação</dt><dd>{plural(r.obra.funcoes.length, 'função', 'funções')} em {plural(r.obra.etapas.length, 'etapa', 'etapas')}</dd>
              <dt>De-para</dt><dd>{plural(r.obra.depara.length, 'função', 'funções')} Plamont</dd>
              <dt>Escala</dt><dd>{r.obra.escala.length ? plural(r.obra.escala.length, 'matrícula lançada', 'matrículas lançadas') : 'nenhuma matrícula lançada'}</dd></>}
            <dt>Efetivo</dt><dd>{r.efetivo.length ? plural(r.efetivo.length, 'pessoa', 'pessoas') : 'não veio nesta planilha'}</dd>
          </dl>
          {r.avisos.length > 0 && <><h3>Observações da leitura</h3><ul className="observacoes">{r.avisos.map((a) => <li key={a}>{a}</li>)}</ul></>}
          {r.obra && atual && (
            <fieldset className="opcoes"><legend>O que fazer com a obra</legend>
              <label><input type="radio" name="destino" checked={destino === 'nova'} onChange={() => setDestino('nova')} />Criar como obra nova</label>
              <label><input type="radio" name="destino" checked={destino === 'atualizar'} onChange={() => setDestino('atualizar')} />Atualizar “{atual.nome}” com esta revisão</label>
              {destino === 'atualizar' && <label className="recuo"><input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} />Manter a escala já lançada no sistema ({numero(atual.escala.length)} linhas)</label>}
            </fieldset>
          )}
          <footer><button type="button" className="botao principal" onClick={confirmar}>Importar</button></footer>
        </Janela>
      )}
    </>
  )
}
