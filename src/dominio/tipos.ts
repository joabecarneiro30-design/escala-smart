/** Data no formato ISO curto: AAAA-MM-DD. Comparar como texto já ordena certo. */
export type Dia = string

export interface Pessoa {
  mat: string
  nome: string
  funcao: string
  /** Outras funções encontradas para a mesma matrícula na importação. */
  divergentes?: string[]
}

export interface Etapa { id: string; nome: string; inicio: Dia; fim: Dia }
export interface FuncaoQQP { id: string; nome: string }
export interface DePara { funcao: string; qqpId: string | null; validar: boolean }

export interface LinhaEscala {
  id: string
  mat: string
  letra: string
  entrada: string
  saida: string
  /** Primeiro e último dia na obra. Vazio = desde o início / até o fim do contrato. */
  de: Dia | ''
  ate: Dia | ''
  os: string
  obs: string
}

/** Textos do topo da escala impressa. */
export interface CabecalhoEscala { os: string; titulo: string; planejamento: string }

export interface Obra {
  id: string
  nome: string
  contrato: string
  etapas: Etapa[]
  funcoes: FuncaoQQP[]
  /** quantidades[etapaId][funcaoId] = efetivo precificado */
  quantidades: Record<string, Record<string, number>>
  depara: DePara[]
  escala: LinhaEscala[]
  cabecalho?: CabecalhoEscala
}

export interface Turno { letra: string; entrada: string; saida: string }

export interface Dados {
  versao: 1
  obras: Obra[]
  obraAtualId: string
  efetivo: Pessoa[]
  turnos: Turno[]
  ultimoBackup: string | null
  demonstracao: boolean
  /** Imagem do topo da escala, copiada do modelo importado. Fica só no navegador. */
  logo?: string
}

export type Situacao = 'OK' | 'NÃO CADASTRADO' | 'DUPLICADO' | 'SEM CORRESPONDÊNCIA'

export interface LinhaResolvida {
  linha: LinhaEscala
  pessoa: Pessoa | undefined
  qqpId: string | null
  situacao: Situacao
}

/** O que está sendo comparado: o pico do contrato, uma ou mais etapas, ou um dia. */
export type Referencia =
  | { tipo: 'pico' }
  | { tipo: 'etapas'; etapaIds: string[] }
  | { tipo: 'dia'; dia: Dia }

export type StatusFuncao = 'FALTA' | 'EXCEDE' | 'COMPLETO' | 'NÃO PREVISTO' | 'SEM USO'

export interface Comparacao {
  funcao: FuncaoQQP
  previsto: number
  real: number
  saldo: number
  status: StatusFuncao
  porLetra: Record<string, number>
}
