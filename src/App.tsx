import { ArrowLeftRight, CalendarDays, ClipboardList, Database, LayoutDashboard, Moon, Sun, Table2, Undo2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AvisoFlutuante } from './componentes/base'
import { Importador } from './componentes/Importador'
import { dadosDeDemonstracao } from './dados/demonstracao'
import { criarObra } from './dominio/obra'
import { ProvedorObra, useLoja } from './estado/loja'
import { DadosTela, NovaObra } from './telas/DadosTela'
import { DePara } from './telas/DePara'
import { DiaADia } from './telas/DiaADia'
import { Efetivo } from './telas/Efetivo'
import { Escala } from './telas/Escala'
import { Painel } from './telas/Painel'
import { Precificacao } from './telas/Precificacao'

const TELAS = [
  { id: 'painel', nome: 'Painel', Icone: LayoutDashboard, Tela: Painel },
  { id: 'dia-a-dia', nome: 'Dia a dia', Icone: CalendarDays, Tela: DiaADia },
  { id: 'escala', nome: 'Escala', Icone: ClipboardList, Tela: Escala },
  { id: 'efetivo', nome: 'Efetivo', Icone: Users, Tela: Efetivo },
  { id: 'depara', nome: 'De-para', Icone: ArrowLeftRight, Tela: DePara },
  { id: 'precificacao', nome: 'Precificação', Icone: Table2, Tela: Precificacao },
  { id: 'dados', nome: 'Dados', Icone: Database, Tela: DadosTela },
] as const

function useRota(): [string, string] {
  const ler = () => decodeURIComponent(location.hash.slice(1))
  const [h, setH] = useState(ler)
  useEffect(() => {
    const f = () => setH(ler())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const [tela, ...resto] = h.split('/')
  return [tela, resto.join('/')]
}

function useTema() {
  const [escuro, setEscuro] = useState(() => {
    let salvo: string | null = null
    try { salvo = localStorage.getItem('tema') } catch { /* sem armazenamento */ }
    return salvo ? salvo === 'escuro' : matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => { document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro' }, [escuro])
  return [escuro, () => { try { localStorage.setItem('tema', escuro ? 'claro' : 'escuro') } catch { /* idem */ } setEscuro(!escuro) }] as const
}

const Marca = () => (
  <span className="marca"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden><path d="M2 22V14h5v8zM9.5 22V3h5v19zM17 22V9h5v13z" fill="currentColor" /><path d="M0 11.5h24" stroke="var(--sinal)" strokeWidth="2.4" /></svg>Escala Smart</span>
)

export function App() {
  const { dados, alterar, substituir, gravacao, desfazer, podeDesfazer } = useLoja()
  const [rota, parametro] = useRota()
  const [escuro, trocarTema] = useTema()
  const obra = dados.obras.find((o) => o.id === dados.obraAtualId) ?? dados.obras[0]
  const { id, Tela, nome } = TELAS.find((t) => t.id === rota) ?? TELAS[0]
  useEffect(() => { document.title = `${nome} | Escala Smart`; window.scrollTo(0, 0) }, [nome])

  if (!obra) return <><Entrada /><AvisoFlutuante /></>
  return (
    <div className="moldura">
      <aside className="lateral-nav nao-imprimir">
        <Marca />
        <label className="troca-obra">Obra
          <select value={obra.id} onChange={(e) => { if (e.target.value === '+') location.hash = 'dados/nova-obra'; else alterar((d) => { d.obraAtualId = e.target.value }) }}>
            {dados.obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            <option value="+">Criar obra…</option>
          </select>
        </label>
        <nav aria-label="Principal">{TELAS.map((t) => <a key={t.id} href={'#' + t.id} aria-current={t.id === id ? 'page' : undefined}><t.Icone size={19} aria-hidden /><span>{t.nome}</span></a>)}</nav>
        <div className="rodape-nav">
          <span className={gravacao === 'indisponivel' ? 'grava ruim' : 'grava'}>{{ salvo: 'Salvo neste navegador', salvando: 'Salvando…', indisponivel: 'Navegador não deixa salvar. Baixe um backup.' }[gravacao]}</span>
          <button type="button" className="icone" onClick={desfazer} disabled={!podeDesfazer} aria-label="Desfazer última alteração" title="Desfazer (Ctrl+Z)"><Undo2 size={18} /></button>
          <button type="button" className="icone" onClick={trocarTema} aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'}>{escuro ? <Sun size={18} /> : <Moon size={18} />}</button>
        </div>
      </aside>
      <main>
        {dados.demonstracao && <p className="alerta demo nao-imprimir">Você está vendo dados inventados. <a href="#dados">Importar minha planilha</a> <button type="button" className="ligacao" onClick={() => substituir({ ...dados, obras: [], obraAtualId: '', efetivo: [], demonstracao: false }, 'Exemplo encerrado.')}>Sair do exemplo</button></p>}
        <ProvedorObra key={obra.id} obra={obra}><Tela key={id} parametro={parametro} /></ProvedorObra>
      </main>
      <AvisoFlutuante />
    </div>
  )
}

function Entrada() {
  const { dados, substituir } = useLoja()
  const [nova, setNova] = useState(false)
  return (
    <div className="entrada">
      <div className="entrada-marca"><Marca /></div>
      <div className="entrada-corpo">
        <h1>Quem foi vendido, quem está escalado e quem falta.</h1>
        <p>Importe a precificação ou a planilha de escala e histograma. O sistema lê funções, etapas, datas e quantidades e monta o comparativo dia a dia.</p>
        <Importador />
        <p className="entrada-outras">
          <button type="button" className="ligacao" onClick={() => { substituir(dadosDeDemonstracao()); location.hash = 'painel' }}>Conhecer com dados de exemplo</button>
          <button type="button" className="ligacao" onClick={() => setNova(true)}>Começar do zero</button>
        </p>
        <p className="suave">Os dados ficam só neste navegador. Nomes e matrículas não vão para a internet.</p>
      </div>
      {nova && <NovaObra aoFechar={() => setNova(false)} aoCriar={(nome, contrato) => { const o = criarObra(nome, contrato); substituir({ ...dados, obras: [o], obraAtualId: o.id }); location.hash = 'precificacao' }} />}
    </div>
  )
}
