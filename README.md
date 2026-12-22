# Escala Smart

Escala de equipe e histograma de efetivo: compara o **precificado (QQP)** com o **real escalado**, por função, etapa e dia.

Substitui a planilha `ESCALA_HISTOGRAMA_QQP.xlsx`, que continua servindo de entrada e pode ser gerada de volta pelo sistema.

## Privacidade: leia antes de publicar

- Este repositório contém **só o código**. Não há nomes, matrículas nem dados de contrato nele.
- O que você importa fica gravado **no navegador do seu computador** (IndexedDB). Nada é enviado para servidor.
- Nunca envie planilhas ou backups para o GitHub. O `.gitignore` bloqueia esses arquivos no Git, mas **não** bloqueia o envio manual pelo site.

## Publicar no GitHub Pages

1. Entre em <https://github.com/new>. Em **Repository name** escreva `escala-smart`, marque **Public** e clique em **Create repository**.
2. Abra **Settings** (do repositório) > **Pages**. Em **Build and deployment** > **Source**, escolha **GitHub Actions**.
3. Instale o [GitHub Desktop](https://desktop.github.com) e entre com a sua conta.
4. No GitHub Desktop: **File** > **Clone repository** > escolha `escala-smart` > **Clone**.
5. Clique em **Show in Explorer**. Copie para essa pasta **todo o conteúdo** da pasta do projeto, inclusive `.github` e `.gitignore`.
6. Volte ao GitHub Desktop. Em **Summary** escreva `Primeira versão`, clique em **Commit to main** e depois em **Push origin** (ou **Publish branch**).
7. No site do GitHub, abra a aba **Actions** e espere "Publicar no GitHub Pages" ficar verde.
8. O endereço será `https://SEU-USUARIO.github.io/escala-smart/`.

A cada novo **Push**, os testes rodam e o site é atualizado sozinho. Se um teste falhar, a versão anterior continua no ar.

## Rodar no computador

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes das regras de cálculo
npm run build    # gera a pasta dist
```

## Importar a precificação

Na tela **Precificação**, clique em **Importar precificação** e escolha o arquivo do orçamento (`.xlsb`, `.xlsx` ou `.xlsm`). O sistema lê a aba `PRECIFICAÇÃO` (blocos com `INICIO`, `TERMINO` e `QUANT` por etapa) e o título em `RESUMO`. Valores em reais não são lidos nem guardados.

- Obra ainda não cadastrada: cria a obra e aproveita o de-para já existente.
- Revisão de obra cadastrada (mesmo número): mostra o que muda e mantém escala e de-para.

## Importar e exportar a escala semanal

Na tela **Escala**:

- **Importar escala** lê a aba `ESCALA` do modelo semanal (matrícula, observação, letra e horário) e a data do título. Antes de gravar, mostra quem entra, quem sai e quem muda. Quem entra ganha primeiro dia e quem sai ganha último dia, então o real dos dias anteriores não muda.
- **Exportar escala** gera a escala de um dia no mesmo modelo. O logotipo é copiado do arquivo que você importou e fica só no navegador.

## Exportar Excel (Painel)

Abas visíveis: `ESCALA` (do dia comparado, ou de hoje), `HISTOGRAMA QQP` e `FARE` (lista para formulários). `HISTÓRICO ESCALA`, `HISTOGRAMA DIÁRIO`, `BASE PRECIFICAÇÃO` e `DE-PARA FUNÇÕES` vão ocultas; no Excel, clique com o botão direito em uma aba e escolha **Reexibir**.

## Regras de cálculo

| Item | Regra |
| --- | --- |
| Previsto no dia | Soma das etapas ativas naquele dia |
| Pico do contrato | Maior dia de **cada função**, somados (por isso pode passar do maior dia total) |
| Real | Pessoas válidas na escala, dentro do período de cada uma. Sem datas, vale o contrato inteiro |
| Situação da linha | Não cadastrado > Duplicado > Sem correspondência > função QQP, nesta ordem |
| Duplicado | Mesma matrícula com períodos que se cruzam. Quem saiu e voltou não é duplicado |
| Vagas | Soma só do que falta. Excesso em uma função não esconde a falta em outra |

## Organização do código

```
src/dominio/      regras de cálculo, sem tela (com testes)
src/dados/        leitura e geração de Excel, dados de exemplo
src/estado/       dados, gravação no navegador e desfazer
src/componentes/  peças reutilizadas (linha do tempo, janela, campos)
src/telas/        uma tela por arquivo
```

Feito com React, TypeScript e Vite.
