# Últimas NotícIAs

Jornal diário com as principais notícias de inteligência artificial no Brasil e no mundo,
produzido pelo agente de IA **NoticIAs** e diagramado como página HTML (no máximo 2 laudas). Cada notícia traz manchete, resumo de até
150 palavras e o link da matéria original.

| Arquivo | Para que serve |
|---|---|
| `Noticia-DD-MM-AAAA.html` | O jornal de cada dia (página publicada no GitHub Pages) |
| `index.html` | Lista de todas as edições |
| `Noticia-DD-MM-AAAA.pdf` | Edições antigas, de antes da mudança para HTML |
| `edicoes/AAAA-MM-DD.json` | Conteúdo (texto e fontes) de cada edição |
| `gerar_jornal.js` | Diagrama o JSON e gera a página HTML |
| `AGENTE.md` | Instruções que o agente NoticIAs segue para montar a edição |
| `limpar_jornais.sh` | Apaga os jornais (HTML e PDF) se a pasta passar de 500 MB |

## Como gerar uma edição

- **No Claude Code:** peça "use o agente NoticIAs (noticias) para fazer o jornal de hoje".
- **Manualmente, a partir de um JSON pronto:**

  ```bash
  npm install playwright && npx playwright install chromium   # só na primeira vez
  node UltimasNoticIAs/gerar_jornal.js UltimasNoticIAs/edicoes/2026-12-04.json
  ```

Leia online: https://clickmarcia.github.io/ProfMarciaArtificial/UltimasNoticIAs/
