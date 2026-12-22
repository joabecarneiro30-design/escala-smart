import { X } from 'lucide-react'
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useLoja } from '../estado/loja'
import type { Situacao, StatusFuncao } from '../dominio/tipos'

/** `aoMudar` devolvendo false ou '' recusa o valor e o campo volta ao anterior.
 * Só confirma ao sair do campo ou no Enter; Esc cancela. Evita um "desfazer" por letra digitada.
 */
export function Campo({ valor, aoMudar, ...resto }: { valor: string; aoMudar: (v: string) => unknown } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [t, setT] = useState(valor)
  const cancelou = useRef(false)
  useEffect(() => setT(valor), [valor])
  return (
    <input
      {...resto} value={t} onChange={(e) => setT(e.target.value)}
      onBlur={() => { if (cancelou.current) { cancelou.current = false; setT(valor) } else if (t !== valor) { const r = aoMudar(t.trim()); if (r === false || r === '') setT(valor) } }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { cancelou.current = true; e.currentTarget.blur() }
      }}
    />
  )
}

export function Busca({ valor, aoMudar, rotulo }: { valor: string; aoMudar: (v: string) => void; rotulo: string }) {
  return <input type="search" className="campo busca" placeholder={rotulo} aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.target.value)} />
}

export function Filtros<T extends string>({ opcoes, valor, aoMudar, rotulo }: {
  opcoes: { id: T; nome: string; n?: number }[]; valor: T; aoMudar: (v: T) => void; rotulo: string
}) {
  return (
    <div className="filtros" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" aria-pressed={valor === o.id} onClick={() => aoMudar(o.id)}>
          {o.nome}{o.n !== undefined && <b>{o.n}</b>}
        </button>
      ))}
    </div>
  )
}

const TOM: Record<StatusFuncao | Situacao, string> = {
  FALTA: 'falta', EXCEDE: 'excede', 'NÃO PREVISTO': 'excede', COMPLETO: 'completo', 'SEM USO': 'neutro',
  OK: 'completo', 'NÃO CADASTRADO': 'falta', DUPLICADO: 'falta', 'SEM CORRESPONDÊNCIA': 'excede',
}
export const Selo = ({ tipo, children }: { tipo: StatusFuncao | Situacao; children: ReactNode }) => <span className={`selo ${TOM[tipo]}`}>{children}</span>

export function Janela({ titulo, aoFechar, lateral, children }: { titulo: string; aoFechar: () => void; lateral?: boolean; children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = r.current!; if (!d.open) d.showModal() }, [])
  return (
    <dialog ref={r} className={lateral ? 'janela lateral' : 'janela'} aria-label={titulo} onClose={aoFechar}
      onMouseDown={(e) => { if (e.target === r.current) r.current?.close() }}>
      <div className="janela-corpo">
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="icone" aria-label="Fechar" onClick={() => r.current?.close()}><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function AvisoFlutuante() {
  const { aviso, fecharAviso, desfazer } = useLoja()
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(fecharAviso, aviso.erro ? 9000 : 6000)
    return () => clearTimeout(t)
  }, [aviso, fecharAviso])
  return (
    <div className="aviso-area" role="status" aria-live="polite">
      {aviso && (
        <div className={aviso.erro ? 'aviso erro' : 'aviso'}>
          <span>{aviso.texto}</span>
          {aviso.desfazer && <button type="button" onClick={desfazer}>Desfazer</button>}
          <button type="button" className="icone" aria-label="Fechar aviso" onClick={fecharAviso}><X size={16} /></button>
        </div>
      )}
    </div>
  )
}

export const Vazio = ({ titulo, children }: { titulo: string; children?: ReactNode }) => (
  <div className="vazio"><p className="vazio-titulo">{titulo}</p>{children}</div>
)

export const Cabecalho = ({ titulo, children, apoio }: { titulo: string; apoio?: ReactNode; children?: ReactNode }) => (
  <header className="cabecalho">
    <div><h1>{titulo}</h1>{apoio && <p>{apoio}</p>}</div>
    <div className="acoes">{children}</div>
  </header>
)

export function baixar(conteudo: BlobPart, nome: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
