import { Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { baixar, Cabecalho, Campo, Janela } from '../componentes/base'
import { Importador } from '../componentes/Importador'
import { criarObra, dadosVazios, validarBackup } from '../dominio/obra'
import { numero, plural } from '../dominio/formato'
import { useLoja, useObra } from '../estado/loja'

export function DadosTela({ parametro }: { parametro: string }) {
  const { dados, alterar, substituir, avisar } = useLoja()
  const { obra } = useObra()
  const arquivo = useRef<HTMLInputElement>(null)
  const [apagar, setApagar] = useState(false)
  const restaurar = async (f: File | undefined) => {
    if (!f) return
    try { substituir(validarBackup(JSON.parse(await f.text())), 'Backup restaurado.') }
    catch { avisar('Este arquivo não é um backup do Escala Smart.', true) }
    if (arquivo.current) arquivo.current.value = ''
  }
  const backup = () => {
    const agora = new Date()
    baixar(JSON.stringify({ ...dados, ultimoBackup: agora.toISOString() }), `backup-escala-smart-${agora.toLocaleDateString('sv-SE')}.json`, 'application/json')
    alterar((d) => { d.ultimoBackup = agora.toISOString() })
    avisar('Backup baixado. Guarde em uma pasta da empresa: ele tem nomes e matrículas.')
  }
  return (
    <>
      <Cabecalho titulo="Dados" apoio="Tudo fica gravado só neste navegador. Nada é enviado para a internet nem para o GitHub." />
      <section className="folha bloco"><h2>Importar planilha</h2><Importador /></section>

      <section className="folha bloco"><h2>Backup</h2>
        <p>Use para guardar uma cópia, trocar de computador ou passar o trabalho para um colega. {dados.ultimoBackup ? `Último backup em ${new Date(dados.ultimoBackup).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.` : 'Você ainda não fez nenhum.'}</p>
        <div className="acoes">
          <button type="button" className="botao principal" onClick={backup}>Baixar backup</button>
          <button type="button" className="botao" onClick={() => arquivo.current?.click()}>Restaurar backup</button>
          <input ref={arquivo} type="file" accept=".json,application/json" hidden onChange={(e) => void restaurar(e.target.files?.[0])} />
        </div>
      </section>

      <section className="folha bloco"><div className="barra sem-margem"><h2>Obras</h2><a className="botao" href="#dados/nova-obra">Criar obra</a></div>
        <div className="rolagem"><table className="edicao"><thead><tr><th>Nome</th><th>Contrato</th><th className="n">Etapas</th><th className="n">Na escala</th><th><span className="oculto">Ações</span></th></tr></thead>
          <tbody>{dados.obras.map((o) => (
            <tr key={o.id}>
              <td><Campo className="largo" aria-label="Nome da obra" valor={o.nome} aoMudar={(v) => v && alterar((d) => { d.obras.find((x) => x.id === o.id)!.nome = v })} /></td>
              <td><Campo aria-label={`Contrato de ${o.nome}`} valor={o.contrato} aoMudar={(v) => alterar((d) => { d.obras.find((x) => x.id === o.id)!.contrato = v })} /></td>
              <td className="n">{o.etapas.length}</td><td className="n">{numero(o.escala.length)}</td>
              <td><button type="button" className="icone" aria-label={`Excluir obra ${o.nome}`} onClick={() => alterar((d) => { d.obras = d.obras.filter((x) => x.id !== o.id); if (d.obraAtualId === o.id) d.obraAtualId = d.obras[0]?.id ?? '' }, `Obra ${o.nome} excluída.`)}><Trash2 size={16} /></button></td>
            </tr>))}</tbody></table></div>
      </section>

      <section className="folha bloco"><h2>Letras e horários</h2>
        <p>Ao escolher a letra na escala, o horário daqui é preenchido sozinho. Mudar aqui não altera quem já está escalado.</p>
        <div className="rolagem"><table className="edicao estreita"><thead><tr><th>Letra</th><th>Entrada</th><th>Saída</th></tr></thead>
          <tbody>{dados.turnos.map((t, i) => <tr key={t.letra}><td className="forte">{t.letra}</td>
            <td><Campo type="time" aria-label={`Entrada da letra ${t.letra}`} valor={t.entrada} aoMudar={(v) => alterar((d) => { d.turnos[i].entrada = v })} /></td>
            <td><Campo type="time" aria-label={`Saída da letra ${t.letra}`} valor={t.saida} aoMudar={(v) => alterar((d) => { d.turnos[i].saida = v })} /></td></tr>)}</tbody></table></div>
      </section>

      <section className="folha bloco"><h2>Apagar tudo deste navegador</h2>
        <p>Remove {plural(dados.obras.length, 'obra', 'obras')} e {plural(dados.efetivo.length, 'pessoa', 'pessoas')}. Faça antes de deixar um computador compartilhado.</p>
        <button type="button" className="botao perigo" onClick={() => setApagar(true)}>Apagar tudo</button>
      </section>
      {apagar && <Janela titulo="Apagar tudo?" aoFechar={() => setApagar(false)}><p>Obras, escalas e efetivo saem deste navegador. Sem um backup, não dá para recuperar depois de fechar a página.</p>
        <footer><button type="button" className="botao" onClick={() => setApagar(false)}>Cancelar</button><button type="button" className="botao perigo" onClick={() => { substituir(dadosVazios(), 'Dados apagados.'); location.hash = '' }}>Apagar tudo</button></footer></Janela>}
      {parametro === 'nova-obra' && <NovaObra aoFechar={() => { location.hash = 'dados' }} aoCriar={(nome, contrato, copiar) => {
        const nova = criarObra(nome, contrato, copiar ? obra : undefined)
        substituir({ ...dados, obras: [...dados.obras, nova], obraAtualId: nova.id }, `Obra ${nome} criada.`)
        location.hash = 'precificacao'
      }} nomeAtual={obra.nome} />}
    </>
  )
}

export function NovaObra({ aoFechar, aoCriar, nomeAtual }: { aoFechar: () => void; aoCriar: (nome: string, contrato: string, copiar: boolean) => void; nomeAtual?: string }) {
  return (
    <Janela titulo="Criar obra" aoFechar={aoFechar}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); aoCriar(String(f.get('nome')).trim(), String(f.get('contrato')).trim(), f.has('copiar')) }}>
        <label>Nome da obra<input name="nome" className="campo" required pattern=".*\S.*" /></label>
        <label>Contrato<input name="contrato" className="campo" /></label>
        {nomeAtual && <label className="marcador"><input type="checkbox" name="copiar" defaultChecked />Copiar funções e de-para de “{nomeAtual}”</label>}
        <footer><button className="botao principal">Criar obra</button></footer>
      </form>
    </Janela>
  )
}
