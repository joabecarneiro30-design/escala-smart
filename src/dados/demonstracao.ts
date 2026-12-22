import { dadosVazios } from '../dominio/obra'
import type { Dados, Obra } from '../dominio/tipos'

/** Obra e pessoas inventadas, só para conhecer o sistema. */
export function dadosDeDemonstracao(): Dados {
  const funcoes = [
    'Supervisor de Montagem', 'Encarregado', 'Técnico de Planejamento', 'Técnico de Segurança', 'Mecânico Montador',
    'Montador', 'Montador de Andaimes', 'Caldeireiro', 'Soldador de Chaparia', 'Soldador Qualificado',
    'Eletricista Montador', 'Pintor', 'Operador Munck', 'Motorista',
  ].map((nome, i) => ({ id: 'f' + i, nome }))
  const etapas = [
    { id: 'e0', nome: 'Planejamento', inicio: '2027-03-01', fim: '2027-03-07', q: [0, 0, 1, 1] },
    { id: 'e1', nome: 'Preparação', inicio: '2027-03-08', fim: '2027-03-14', q: [1, 1, 1, 1, 4, 2, 6, 0, 1, 1, 1, 0, 1, 1] },
    { id: 'e2', nome: 'Integração', inicio: '2027-03-15', fim: '2027-03-17', q: [2, 4, 2, 2, 18, 12, 16, 6, 8, 5, 4, 3, 2, 3] },
    { id: 'e3', nome: 'Vigas e quadro', inicio: '2027-03-18', fim: '2027-03-28', q: [1, 2, 0, 1, 10, 6, 8, 4, 4, 3, 0, 1, 1, 1] },
    { id: 'e4', nome: 'Colunas e plataformas', inicio: '2027-03-21', fim: '2027-04-01', q: [1, 2, 2, 1, 8, 6, 8, 2, 4, 2, 4, 2, 1, 2] },
    { id: 'e5', nome: 'Desmobilização', inicio: '2027-04-02', fim: '2027-04-09', q: [1, 1, 1, 1, 4, 0, 6, 0, 1, 0, 0, 0, 1, 1] },
    { id: 'e6', nome: 'Data book', inicio: '2027-04-10', fim: '2027-04-14', q: [0, 0, 1] },
  ]
  const plamont = [
    'SUPERVISOR DE MONTAGEM', 'ENCARREGADO DE MONTAGEM', 'TECNICO DE PLANEJAMENTO', 'TECNICO DE SEGURANCA', 'MECANICO MONTADOR',
    'MONTADOR', 'MONTADOR DE ANDAIME', 'CALDEIREIRO', 'SOLDADOR CHAPARIA', 'SOLDADOR RX', 'ELETRICISTA MONTADOR', 'PINTOR INDUSTRIAL',
    'OPERADOR DE MUNCK', 'MOTORISTA',
  ]
  const nomes = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gilda', 'Heitor', 'Iara', 'João', 'Kátia', 'Leandro', 'Marta', 'Nilo']
  const sobrenomes = ['Exemplo', 'Modelo', 'Teste', 'Amostra', 'Fictício', 'Ensaio', 'Padrão', 'Rascunho', 'Protótipo']
  const vagas = [2, 4, 3, 3, 24, 14, 22, 8, 9, 7, 5, 4, 3, 5]
  const efetivo = vagas.flatMap((n, f) => Array.from({ length: n }, () => plamont[f])).map((funcao, i) => ({
    mat: String(90001 + i), nome: `${nomes[i % 14]} ${sobrenomes[i % 9]} ${sobrenomes[(i * 5 + 3) % 9]}`.toUpperCase(), funcao,
  }))
  efetivo.push({ mat: '90900', nome: 'OTÁVIO EXEMPLO', funcao: 'OPERADOR DE GUINDASTE' })
  const obra: Obra = {
    id: 'demo', nome: 'Parada de exemplo', contrato: '',
    funcoes, etapas: etapas.map(({ q: _, ...e }) => e),
    quantidades: Object.fromEntries(etapas.map((e) => [e.id, Object.fromEntries(e.q.map((n, i) => ['f' + i, n]).filter((x) => x[1]))])),
    depara: [...plamont.map((funcao, i) => ({ funcao, qqpId: 'f' + i, validar: i === 1 })), { funcao: 'OPERADOR DE GUINDASTE', qqpId: null, validar: false }],
    escala: efetivo.filter((_, i) => i % 5 !== 2 || i < 6).map((p, i) => {
      const noite = i % 4 === 3
      return {
        id: 'l' + i, mat: p.mat, letra: noite ? 'B' : 'ADM', entrada: noite ? '18:30' : '06:30', saida: noite ? '06:30' : '16:00',
        de: i < 6 ? '' : i % 3 ? '2027-03-15' : '2027-03-08', ate: i % 6 === 0 && i ? '2027-03-28' : '', os: '100.01', obs: '',
      }
    }),
  }
  obra.escala.push({ ...obra.escala[8], id: 'dup' }, { ...obra.escala[8], id: 'nc', mat: '99999' })
  return { ...dadosVazios(), obras: [obra], obraAtualId: 'demo', efetivo, demonstracao: true }
}
