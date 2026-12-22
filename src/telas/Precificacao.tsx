import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Busca, Cabecalho, Campo, Filtros, Vazio } from '../componentes/base'
import { Importador } from '../componentes/Importador'
import { novoId } from '../dados/id'
import { chave, somarDias, totalEtapa } from '../dominio/calculo'
import { numero } from '../dominio/formato'
import { useLoja, useObra } from '../estado/loja'

export function Precificacao() {
  const { avisar } = useLoja()
  const { obra, alterarObra } = useObra()
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'uso' | 'todas'>(obra.etapas.length ? 'uso' : 'todas')
  const usada = (id: string) => obra.etapas.some((e) => obra.quantidades[e.id]?.[id])
  const [recentes, setRecentes] = useState<string[]>([])
  const funcoes = obra.funcoes.filter((f) => (filtro === 'todas' || usada(f.id) || recentes.includes(f.id)) && chave(f.nome).includes(chave(busca)))
  const novaEtapa = () => alterarObra((o) => {
    const ultima = o.etapas.map((e) => e.fim).filter(Boolean).sort().at(-1)
    const inicio = ultima ? somarDias(ultima, 1) : new Date().toLocaleDateString('sv-SE')
    const id = novoId()
    o.etapas.push({ id, nome: `Etapa ${o.etapas.length + 1}`, inicio, fim: somarDias(inicio, 6) })
    o.quantidades[id] = {}
  }, 'Etapa criada no fim da tabela.')
  const novaFuncao = () => {
    const nome = busca.trim()
    if (!nome) return avisar('Digite o nome da função no campo de busca e clique em Criar função.', true)
    if (obra.funcoes.some((f) => chave(f.nome) === chave(nome))) return avisar('Essa função já existe. Veja no filtro Todas.', true)
    const id = novoId()
    alterarObra((o) => { o.funcoes.push({ id, nome }) }, `Função ${nome} criada.`)
    setRecentes((r) => [...r, id]); setBusca('')
  }
  return (
    <>
      <Cabecalho titulo="Precificação" apoio="Quantas pessoas de cada função foram vendidas em cada etapa. Etapas que se cruzam no calendário são somadas no dia.">
        <button type="button" className="botao" onClick={novaFuncao}><Plus size={17} />Criar função</button>
        <button type="button" className="botao" onClick={novaEtapa}><Plus size={17} />Criar etapa</button>
        <Importador botao="precificacao" />
      </Cabecalho>
      <section className="folha">
        <div className="barra">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar ou nomear nova função" />
          <Filtros rotulo="Filtrar funções" valor={filtro} aoMudar={setFiltro} opcoes={[{ id: 'uso', nome: 'Com quantidade', n: obra.funcoes.filter((f) => usada(f.id)).length }, { id: 'todas', nome: 'Todas', n: obra.funcoes.length }]} />
        </div>
        {!obra.etapas.length && !obra.funcoes.length ? <Vazio titulo="Nenhuma etapa nem função."><p>Importe o arquivo de precificação (.xlsb) que o sistema preenche funções, etapas, datas e quantidades. Ou crie a primeira etapa à mão.</p></Vazio> : (
          <div className="rolagem alta"><table className="edicao preco">
            <thead>
              <tr><th className="fixa">Função QQP</th>{obra.etapas.map((e) => (
                <th key={e.id}><div className="etapa">
                  <Campo aria-label="Nome da etapa" title={e.nome} valor={e.nome} aoMudar={(v) => v && alterarObra((o) => { o.etapas.find((x) => x.id === e.id)!.nome = v })} />
                  <button type="button" className="icone" aria-label={`Excluir etapa ${e.nome}`} onClick={() => alterarObra((o) => { o.etapas = o.etapas.filter((x) => x.id !== e.id); delete o.quantidades[e.id] }, `Etapa ${e.nome} excluída.`)}><Trash2 size={14} /></button>
                  <Campo type="date" aria-label={`Início de ${e.nome}`} valor={e.inicio} aoMudar={(v) => v && alterarObra((o) => { o.etapas.find((x) => x.id === e.id)!.inicio = v })} />
                  <Campo type="date" aria-label={`Término de ${e.nome}`} aria-invalid={e.fim < e.inicio} valor={e.fim} aoMudar={(v) => v && alterarObra((o) => { o.etapas.find((x) => x.id === e.id)!.fim = v })} />
                  {e.fim < e.inicio && <small className="erro-texto">Termina antes de começar</small>}
                </div></th>
              ))}</tr>
            </thead>
            <tbody>{funcoes.map((f) => (
              <tr key={f.id}><th scope="row" className="fixa" title={f.nome}>{f.nome}</th>{obra.etapas.map((e) => {
                const v = obra.quantidades[e.id]?.[f.id] ?? 0
                return <td key={e.id}><Campo inputMode="numeric" className={v ? 'qtd' : 'qtd zero'} aria-label={`${f.nome} em ${e.nome}`} valor={v ? String(v) : ''} aoMudar={(t) => {
                  const n = t === '' ? 0 : Number(t)
                  if (!Number.isInteger(n) || n < 0) { avisar('Use um número inteiro, zero ou maior.', true); return false }
                  alterarObra((o) => { const q = (o.quantidades[e.id] ??= {}); if (n) q[f.id] = n; else delete q[f.id] })
                }} /></td>
              })}</tr>
            ))}</tbody>
            <tfoot><tr><th className="fixa">Total da etapa</th>{obra.etapas.map((e) => <td key={e.id}>{numero(totalEtapa(obra, e.id))}</td>)}</tr></tfoot>
          </table></div>
        )}
      </section>
    </>
  )
}
