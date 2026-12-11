#!/usr/bin/env bash
# Últimas NotícIAs — limpeza da pasta de jornais.
# Se a pasta UltimasNoticIAs passar de 500 MB, apaga todos os jornais gerados
# (as páginas Noticia-*.html e os PDFs antigos Noticia-*.pdf). Os arquivos de edição (edicoes/*.json), que ocupam
# poucos KB, são mantidos para preservar a numeração e evitar notícias repetidas.
#
# Uso: bash UltimasNoticIAs/limpar_jornais.sh
set -euo pipefail

PASTA="$(cd "$(dirname "$0")" && pwd)"
LIMITE=$((500 * 1024 * 1024))   # 500 MB em bytes

TAMANHO=$(du -sb "$PASTA" | cut -f1)
echo "Tamanho atual de UltimasNoticIAs: $((TAMANHO / 1024 / 1024)) MB (limite: 500 MB)"

if [ "$TAMANHO" -gt "$LIMITE" ]; then
  echo "Limite excedido: apagando todos os jornais gerados (Noticia-*.html e Noticia-*.pdf)..."
  find "$PASTA" -maxdepth 1 \( -name 'Noticia-*.html' -o -name 'Noticia-*.pdf' \) -print -delete
  rm -f "$PASTA/index.html"
  echo "LIMPEZA_REALIZADA"
else
  echo "Dentro do limite; nada a apagar."
fi
