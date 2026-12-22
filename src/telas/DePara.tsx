import { useMemo, useState } from 'react'
import { Busca, Cabecalho, Filtros, Vazio } from '../componentes/base'
import { chave } from '../dominio/calculo'
import { useLoja, useObra } from '../estado/loja'

type Filtro = 'todas' | 'sem' | 'validar'

export function DePara({ parametro }: { parametro: string }) {
  const { dados } = useLoja()
  const { obra, alterarObra } = useObra()
  const [busca, setBusca] = useState('')
  const filtro: Filtro = parametro === 'sem' || parametro === 'validar' ? parametro : 'todas'
  /** Junta as funções do de-para com as que só existem no efetivo, para nenhuma ficar esquecida. */
  const linhas = useMemo(() => {
    const pessoas = new Map<string, number>()
    const nomes = new Map<string, string>()
    for (const p of dados.efetivo) { const k = chave(p.funcao); pessoas.set(k, (pessoas.get(k) ?? 0) + 1); nomes.set(k, p.funcao) }
    const base = obra.depara.map((d) => ({ ...d, k: chave(d.funcao) }))
    const tem = new Set(base.map((d) => d.k))
    for (const [k, funcao] of nomes) if (k && !tem.has(k)) base.push({ funcao, qqpId: null, validar: false, k })
    return base.map((d) => ({ ...d, pessoas: pessoas.get(d.k) ?? 0 })).sort((a, b) => a.funcao.localeCompare(b.funcao, 'pt-BR'))
  }, [obra.depara, dados.efetivo])
  const visiveis = linhas.filter((l) => (filtro === 'todas' || (filtro === 'sem' ? !l.qqpId : l.validar && l.qqpId)) && l.k.includes(chave(busca)))
  const mudar = (funcao: string, qqpId: string | null) => alterarObra((o) => {
    const d = o.depara.find((x) => chave(x.funcao) === chave(funcao))
    if (d) { d.qqpId = qqpId; d.validar = false } else o.depara.push({ funcao, qqpId, validar: false })
  })
  return (
    <>
      <Cabecalho titulo="De-para de funções" apoio="Liga a função do cadastro Plamont à função precificada. É o que decide onde cada pessoa conta." />
      <section className="folha">
        <div className="barra">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar função Plamont" />
          <Filtros<Filtro> rotulo="Filtrar de-para" valor={filtro} aoMudar={(f) => { location.hash = f === 'todas' ? 'depara' : 'depara/' + f }} opcoes={[
            { id: 'todas', nome: 'Todas', n: linhas.length }, { id: 'sem', nome: 'Sem função QQP', n: linhas.filter((l) => !l.qqpId).length }, { id: 'validar', nome: 'A validar', n: linhas.filter((l) => l.validar && l.qqpId).length },
          ]} />
        </div>
        {visiveis.length ? (
          <div className="rolagem alta"><table className="edicao">
            <thead><tr><th>Função Plamont</th><th className="n">Pessoas</th><th>Função QQP</th><th>Situação</th></tr></thead>
            <tbody>{visiveis.map((l) => (
              <tr key={l.k}><td className="forte">{l.funcao}</td><td className="n">{l.pessoas || ''}</td>
                <td><select className="largo" aria-label={`Função QQP de ${l.funcao}`} value={l.qqpId ?? ''} onChange={(e) => mudar(l.funcao, e.target.value || null)}>
                  <option value="">Escolher…</option>{obra.funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></td>
                <td>{!l.qqpId ? <span className="selo falta">Não conta no histograma</span> : l.validar ? <button type="button" className="botao pequeno" onClick={() => mudar(l.funcao, l.qqpId)}>Validar sugestão</button> : <span className="suave">Definida</span>}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <Vazio titulo={busca ? 'Nenhuma função encontrada.' : 'Nada pendente aqui.'} />}
      </section>
    </>
  )
}
