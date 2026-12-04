#!/usr/bin/env node
/*
 * Últimas NotícIAs — gerador do jornal diário em PDF.
 *
 * Uso:
 *   node UltimasNoticIAs/gerar_jornal.js UltimasNoticIAs/edicoes/AAAA-MM-DD.json
 *
 * Lê a edição (JSON), monta um HTML diagramado como jornal e imprime o PDF
 * com o Chromium (Playwright) em UltimasNoticIAs/Noticia-DD-MM-AAAA.pdf.
 * Cada notícia tem manchete, resumo (máx. 150 palavras) e link.
 * Se o PDF passar de 2 páginas (laudas), o texto é reduzido automaticamente;
 * se ainda assim passar, o script falha com erro.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const MAX_PAGINAS = 2;
const MAX_PALAVRAS = 150;
const PASTA = __dirname;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
  'quinta-feira', 'sexta-feira', 'sábado'];

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Permite **negrito** e *itálico* simples no resumo.
const fmt = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\*(.+?)\*/g, '<em>$1</em>');

const palavras = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

function dataPorExtenso(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return `${DIAS[dt.getUTCDay()]}, ${d} de ${MESES[m - 1]} de ${a}`;
}

function nomeArquivo(iso) {
  const [a, m, d] = iso.split('-');
  return `Noticia-${d}-${m}-${a}.pdf`;
}

function dominio(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

function link(n) {
  return `<p class="link">Leia a notícia completa: <a href="${esc(n.url)}">${esc(n.fonte || dominio(n.url))}</a>
    <span class="url">${esc(n.url)}</span></p>`;
}

function noticia(n) {
  return `
  <article class="noticia">
    ${n.chapeu ? `<div class="chapeu">${esc(n.chapeu)}</div>` : ''}
    <h3><a href="${esc(n.url)}">${esc(n.titulo)}</a></h3>
    <p class="resumo">${fmt(n.resumo)}</p>
    ${link(n)}
  </article>`;
}

function validar(ed) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ed.data || '')) throw new Error('Campo "data" deve ser AAAA-MM-DD');
  const todas = [ed.manchete, ...(ed.secoes || []).flatMap((s) => s.noticias || [])];
  const erros = [];
  for (const n of todas) {
    if (!n || !n.titulo || !n.resumo || !n.url) erros.push(`Notícia incompleta (titulo/resumo/url): ${JSON.stringify(n).slice(0, 80)}`);
    else if (palavras(n.resumo) > MAX_PALAVRAS) erros.push(`Resumo com ${palavras(n.resumo)} palavras (máx. ${MAX_PALAVRAS}): "${n.titulo}"`);
  }
  if (erros.length) throw new Error(erros.join('\n'));
}

function montarHtml(ed, escala) {
  const man = ed.manchete;
  const secoes = (ed.secoes || []).map((s) => `
    <section class="secao">
      <h2 class="secao-titulo"><span>${esc(s.nome)}</span></h2>
      <div class="colunas">${s.noticias.map(noticia).join('')}</div>
    </section>`).join('');

  const destaques = (ed.destaques || []).map((d) =>
    `<li><span class="num">${esc(d.numero)}</span>${fmt(d.texto)}</li>`).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>Últimas NotícIAs — ${esc(dataPorExtenso(ed.data))}</title>
<style>
  @page { size: A4; margin: 12mm 13mm 14mm 13mm; }
  :root { --tinta: #16181d; --cinza: #5b616e; --fio: #c9ccd3;
          --destaque: #b3261e; --tom: #f4f1ea; --corpo: ${(9.6 * escala).toFixed(2)}pt; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #fff; color: var(--tinta); }
  body { font-family: 'Caladea', 'Liberation Serif', serif; font-size: var(--corpo);
         line-height: 1.36; hyphens: auto; -webkit-hyphens: auto; }
  a { color: inherit; text-decoration: none; }

  .topo { display: flex; justify-content: space-between;
          font: 600 7.5pt 'Inter', sans-serif; letter-spacing: .06em; text-transform: uppercase;
          color: var(--cinza); border-bottom: .6pt solid var(--tinta); padding-bottom: 1.6mm; }
  .masthead { text-align: center; padding: 2.5mm 0 1.5mm; }
  .masthead h1 { margin: 0; font: 700 48pt/1 'Bitstream Charter', 'Liberation Serif', serif;
                 letter-spacing: -.01em; }
  .masthead h1 .ia { color: var(--destaque); }
  .masthead .lema { margin-top: 1.2mm; font: italic 9.5pt 'Caladea', serif; color: var(--cinza); }
  .faixa { display: flex; justify-content: space-between;
           border-top: 2.2pt solid var(--tinta); border-bottom: .6pt solid var(--tinta);
           padding: 1.3mm 0; margin: 1mm 0 4mm;
           font: 600 7.8pt 'Inter', sans-serif; letter-spacing: .04em; text-transform: uppercase; }

  .manchete { display: grid; grid-template-columns: 1fr 50mm; gap: 6mm;
              border-bottom: .6pt solid var(--tinta); padding-bottom: 4mm; margin-bottom: 4mm; }
  .manchete h2 { font: 700 23pt/1.07 'Bitstream Charter', 'Liberation Serif', serif;
                 margin: 1mm 0 2.5mm; letter-spacing: -.01em; }
  .manchete .resumo { font-size: calc(var(--corpo) * 1.12); }
  .destaques { background: var(--tom); padding: 3mm 3.5mm; align-self: start;
               border-top: 2.2pt solid var(--destaque); }
  .destaques h4 { margin: 0 0 1.5mm; font: 700 7.6pt 'Inter', sans-serif;
                  letter-spacing: .08em; text-transform: uppercase; }
  .destaques ul { list-style: none; margin: 0; padding: 0; }
  .destaques li { padding: 1.6mm 0; border-top: .4pt solid var(--fio);
                  font: 400 7.6pt/1.3 'Inter', sans-serif; }
  .destaques .num { display: block; font: 700 13.5pt/1.05 'Bitstream Charter', serif;
                    color: var(--destaque); }

  .chapeu { font: 700 7pt 'Inter', sans-serif; letter-spacing: .1em;
            text-transform: uppercase; color: var(--destaque); }
  .secao { margin-bottom: 2mm; }
  .secao-titulo { margin: 0 0 3mm; border-top: 2.2pt solid var(--tinta);
                  border-bottom: .6pt solid var(--tinta); padding: 1.1mm 0;
                  font: 800 9.5pt 'Inter', sans-serif; letter-spacing: .14em;
                  text-transform: uppercase; break-after: avoid; }
  .secao-titulo span::before { content: '■ '; color: var(--destaque); }
  .colunas { column-count: 2; column-gap: 6mm; column-rule: .4pt solid var(--fio); }
  .noticia { break-inside: avoid; margin-bottom: 3.5mm; padding-bottom: 3mm;
             border-bottom: .4pt solid var(--fio); }
  .noticia h3 { font: 700 12.5pt/1.13 'Bitstream Charter', 'Liberation Serif', serif;
                margin: .7mm 0 1.4mm; }
  p { margin: 0 0 1.4mm; text-align: justify; }
  .link { font: 400 6.9pt/1.35 'Inter', sans-serif; color: var(--cinza); text-align: left; margin: 0; }
  .link a { color: var(--destaque); font-weight: 600; }
  .link .url { display: block; word-break: break-all; opacity: .85; }

  .expediente { margin-top: 3mm; border-top: .6pt solid var(--tinta); padding-top: 1.8mm;
                font: 400 6.6pt/1.4 'Inter', sans-serif; color: var(--cinza); text-align: center; }
</style></head>
<body>
  <header>
    <div class="topo">
      <span>${esc(ed.local || 'Brasil')}</span>
      <span>Inteligência artificial no Brasil e no mundo</span>
      <span>Edição nº ${esc(ed.edicao)}</span>
    </div>
    <div class="masthead">
      <h1>Últimas Notíc<span class="ia">IA</span>s</h1>
      <div class="lema">${esc(ed.lema || 'O jornal diário da inteligência artificial')}</div>
    </div>
    <div class="faixa">
      <span>${esc(dataPorExtenso(ed.data))}</span>
      <span>${esc(ed.editora || 'Edição da Profa. Márcia')}</span>
      <span>Leitura: ${esc(ed.tempo_leitura || '5 min')}</span>
    </div>
  </header>

  <section class="manchete">
    <div>
      ${man.chapeu ? `<div class="chapeu">${esc(man.chapeu)}</div>` : ''}
      <h2><a href="${esc(man.url)}">${esc(man.titulo)}</a></h2>
      <p class="resumo">${fmt(man.resumo)}</p>
      ${link(man)}
    </div>
    ${destaques ? `<aside class="destaques"><h4>O dia em números</h4><ul>${destaques}</ul></aside>` : ''}
  </section>

  ${secoes}

  <footer class="expediente">
    <strong>Últimas NotícIAs</strong> · Resumos produzidos por agente de IA a partir de fontes públicas.
    Leia a notícia original antes de citar.${ed.observacao ? ` · ${esc(ed.observacao)}` : ''}
  </footer>
</body></html>`;
}

async function main() {
  const entrada = process.argv[2];
  if (!entrada) {
    console.error('Uso: node gerar_jornal.js <edicao.json>');
    process.exit(1);
  }
  const ed = JSON.parse(fs.readFileSync(entrada, 'utf8'));
  validar(ed);

  const saida = path.join(PASTA, nomeArquivo(ed.data));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let paginas = 0;
  try {
    for (const escala of [1, 0.95, 0.9, 0.86]) {
      await page.setContent(montarHtml(ed, escala), { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4', printBackground: true, preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="width:100%;font:7pt Inter,sans-serif;color:#5b616e;
          display:flex;justify-content:space-between;padding:0 13mm;">
          <span>Últimas NotícIAs · ${esc(dataPorExtenso(ed.data))}</span>
          <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`,
      });
      paginas = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
      fs.writeFileSync(saida, pdf);
      if (paginas <= MAX_PAGINAS) break;
      console.warn(`Escala ${escala}: ${paginas} páginas; reduzindo o texto...`);
    }
  } finally {
    await browser.close();
  }
  if (paginas > MAX_PAGINAS) {
    console.error(`ERRO: ${paginas} páginas (máximo ${MAX_PAGINAS}). Encurte ou retire notícias.`);
    process.exit(2);
  }
  console.log(`OK: ${saida} (${paginas} página(s))`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
