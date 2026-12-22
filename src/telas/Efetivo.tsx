import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Busca, Cabecalho, Campo, Filtros, Janela, Vazio } from '../componentes/base'
import { chave } from '../dominio/calculo'
import { numero, plural } from '../dominio/formato'
import { useLoja, useObra } from '../estado/loja'

const PAGINA = 100

export function Efetivo({ parametro }: { parametro: string }) {
  const { dados, alterar } = useLoja()
  const { obra, efetivo } = useObra()
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'conferir'>('todos')
  const [limite, setLimite] = useState(PAGINA)
  const novaMat = parametro.startsWith('novo') ? parametro.slice(5) : null
  const conferir = dados.efetivo.filter((p) => p.divergentes?.length).length
  const naEscala = useMemo(() => new Set(obra.escala.map((l) => l.mat)), [obra.escala])
  const funcoes = useMemo(() => [...new Set([...dados.efetivo.map((p) => p.funcao), ...obra.depara.map((d) => d.funcao)])].sort(), [dados.efetivo, obra.depara])
  const lista = useMemo(() => {
    const b = chave(busca)
    return dados.efetivo.filter((p) => (filtro === 'todos' || p.divergentes?.length) && (!b || chave(`${p.mat} ${p.nome} ${p.funcao}`).includes(b)))
  }, [dados.efetivo, busca, filtro])
  useEffect(() => setLimite(PAGINA), [busca, filtro])
  const mudar = (mat: string, campo: 'nome' | 'funcao', v: string, mensagem?: string) => v && alterar((d) => {
    const p = d.efetivo.find((x) => x.mat === mat)!
    p[campo] = v
    if (campo === 'funcao') delete p.divergentes
  }, mensagem)
  return (
    <>
      <Cabecalho titulo="Efetivo" apoio={`${plural(dados.efetivo.length, 'pessoa cadastrada', 'pessoas cadastradas')}. O cadastro vale para todas as obras.`}>
        <a className="botao" href="#dados">Importar planilha</a>
        <a className="botao principal" href="#efetivo/novo"><Plus size={17} />Cadastrar pessoa</a>
      </Cabecalho>
      <section className="folha">
        <div className="barra">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar matrícula, nome ou função" />
          <Filtros rotulo="Filtrar efetivo" valor={filtro} aoMudar={setFiltro} opcoes={[{ id: 'todos', nome: 'Todos', n: dados.efetivo.length }, { id: 'conferir', nome: 'Função a conferir', n: conferir }]} />
        </div>
        {filtro === 'conferir' && conferir > 0 && <p className="explica">Estas matrículas vieram na planilha com mais de uma função. Escolha a certa.</p>}
        {lista.length ? (
          <div className="rolagem alta">
            <datalist id="funcoes-plamont">{funcoes.map((f) => <option key={f} value={f} />)}</datalist>
            <table className="edicao">
              <thead><tr><th className="n">Matrícula</th><th>Nome</th><th>Função Plamont</th><th>Escala desta obra</th><th><span className="oculto">Excluir</span></th></tr></thead>
              <tbody>{lista.slice(0, limite).map((p) => (
                <tr key={p.mat}>
                  <td className="n">{p.mat}</td>
                  <td><Campo className="largo" aria-label={`Nome de ${p.mat}`} valor={p.nome} aoMudar={(v) => mudar(p.mat, 'nome', v)} /></td>
                  <td>{p.divergentes?.length ? (
                    <div className="escolhas" role="group" aria-label={`Função de ${p.nome}`}>{[p.funcao, ...p.divergentes].map((f) => (
                      <button type="button" key={f} className="botao pequeno" onClick={() => mudar(p.mat, 'funcao', f, `${p.nome}: ${f}.`)}>{f}</button>
                    ))}</div>
                  ) : <Campo className="largo" list="funcoes-plamont" aria-label={`Função de ${p.nome}`} valor={p.funcao} aoMudar={(v) => mudar(p.mat, 'funcao', v)} />}</td>
                  <td className="suave">{naEscala.has(p.mat) ? 'Sim' : ''}</td>
                  <td><button type="button" className="icone" aria-label={`Excluir ${p.nome}`} onClick={() => alterar((d) => { d.efetivo = d.efetivo.filter((x) => x.mat !== p.mat) }, `${p.nome} saiu do cadastro.`)}><Trash2 size={16} /></button></td>
                </tr>
              ))}</tbody>
            </table>
            {lista.length > limite && <p className="mais"><button type="button" className="botao" onClick={() => setLimite(limite + PAGINA)}>Mostrar mais ({numero(lista.length - limite)} restantes)</button></p>}
          </div>
        ) : <Vazio titulo={dados.efetivo.length ? (filtro === 'conferir' && !busca ? 'Todas as funções conferidas.' : 'Ninguém encontrado.') : 'Nenhuma pessoa cadastrada.'}>{!dados.efetivo.length && <p>Importe a planilha com matrícula, nome e função ou cadastre uma a uma.</p>}</Vazio>}
      </section>
      {novaMat !== null && (
        <Janela titulo="Cadastrar pessoa" aoFechar={() => { location.hash = 'efetivo' }}>
          <form className="formulario" onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const mat = String(Number(f.get('mat')))
            alterar((d) => { d.efetivo.push({ mat, nome: String(f.get('nome')).trim().toUpperCase(), funcao: String(f.get('funcao')).trim().toUpperCase() }) }, 'Pessoa cadastrada.')
            location.hash = 'efetivo'
          }}>
            <label>Matrícula<input name="mat" className="campo" inputMode="numeric" pattern="\d{1,10}" title="Só números" required defaultValue={novaMat} onInput={(e) => {
              const c = e.currentTarget
              c.setCustomValidity(efetivo.has(String(Number(c.value))) ? 'Esta matrícula já está cadastrada.' : '')
            }} /></label>
            <label>Nome<input name="nome" className="campo" required /></label>
            <label>Função Plamont<input name="funcao" className="campo" list="funcoes-novo" required /></label>
            <datalist id="funcoes-novo">{funcoes.map((f) => <option key={f} value={f} />)}</datalist>
            <footer><button className="botao principal">Cadastrar pessoa</button></footer>
          </form>
        </Janela>
      )}
    </>
  )
}
