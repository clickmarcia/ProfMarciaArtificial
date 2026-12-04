#!/usr/bin/env node
/*
 * Últimas NotícIAs — gerador do jornal diário em PDF.
 *
 * Uso:
 *   node UltimasNoticIAs/gerar_jornal.js UltimasNoticIAs/edicoes/AAAA-MM-DD.json
 *
 * Lê a edição (JSON), monta um HTML diagramado como jornal e imprime o PDF
 * com o Chromium (Playwright) em UltimasNoticIAs/Noticia-DD-MM-AAAA.pdf.
 * Se o PDF passar de 5 páginas (laudas), o corpo do texto é reduzido
 * automaticamente; se ainda assim passar, o script falha com erro.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const MAX_PAGINAS = 5;
const PASTA = __dirname;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
  'quinta-feira', 'sexta-feira', 'sábado'];

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Permite **negrito** e *itálico* simples no texto das matérias.
const fmt = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\*(.+?)\*/g, '<em>$1</em>');

function dataPorExtenso(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return `${DIAS[dt.getUTCDay()]}, ${d} de ${MESES[m - 1]} de ${a}`;
}

function nomeArquivo(iso) {
  const [a, m, d] = iso.split('-');
  return `Noticia-${d}-${m}-${a}.pdf`;
}

function fontes(lista) {
  if (!lista || !lista.length) return '';
  const itens = lista.map((f) => f.url
    ? `<a href="${esc(f.url)}">${esc(f.nome)}</a>`
    : esc(f.nome)).join(' · ');
  return `<p class="fonte">Fonte: ${itens}</p>`;
}

function materia(m, classe = '') {
  const paragrafos = (m.texto || []).map((p) => `<p>${fmt(p)}</p>`).join('');
  return `
  <article class="materia ${classe}">
    ${m.chapeu ? `<div class="chapeu">${esc(m.chapeu)}</div>` : ''}
    <h3>${esc(m.titulo)}</h3>
    ${m.linha_fina ? `<p class="linha-fina">${fmt(m.linha_fina)}</p>` : ''}
    <div class="corpo">${paragrafos}</div>
    ${fontes(m.fontes)}
  </article>`;
}

function montarHtml(ed, escala) {
  const man = ed.manchete;
  const secoes = (ed.secoes || []).map((s) => `
    <section class="secao">
      <h2 class="secao-titulo"><span>${esc(s.nome)}</span></h2>
      <div class="colunas">
        ${s.materias.map((m) => materia(m)).join('')}
      </div>
    </section>`).join('');

  const radar = ed.radar && ed.radar.length ? `
    <section class="secao radar">
      <h2 class="secao-titulo"><span>Radar IA — em poucas linhas</span></h2>
      <ul class="colunas">
        ${ed.radar.map((r) => `<li>${fmt(r.texto)}${r.fonte ? ` <span class="fonte-inline">(${r.url ? `<a href="${esc(r.url)}">${esc(r.fonte)}</a>` : esc(r.fonte)})</span>` : ''}</li>`).join('')}
      </ul>
    </section>` : '';

  const editorial = ed.editorial ? `
    <section class="secao editorial">
      <h2 class="secao-titulo"><span>${esc(ed.editorial.rotulo || 'Para refletir')}</span></h2>
      <div class="editorial-box">
        <h3>${esc(ed.editorial.titulo)}</h3>
        ${(ed.editorial.texto || []).map((p) => `<p>${fmt(p)}</p>`).join('')}
        ${ed.editorial.perguntas ? `<ol class="perguntas">${ed.editorial.perguntas.map((q) => `<li>${fmt(q)}</li>`).join('')}</ol>` : ''}
      </div>
    </section>` : '';

  const destaques = (ed.destaques || []).map((d) =>
    `<li><span class="num">${esc(d.numero)}</span><span>${fmt(d.texto)}</span></li>`).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>Últimas NotícIAs — ${esc(dataPorExtenso(ed.data))}</title>
<style>
  @page { size: A4; margin: 14mm 13mm 16mm 13mm; }
  :root {
    --tinta: #16181d; --cinza: #5b616e; --fio: #c9ccd3;
    --destaque: #b3261e; --papel: #ffffff; --tom: #f4f1ea;
    --corpo: ${(9.4 * escala).toFixed(2)}pt;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--papel); color: var(--tinta); }
  body { font-family: 'Caladea', 'Liberation Serif', serif; font-size: var(--corpo);
         line-height: 1.38; hyphens: auto; -webkit-hyphens: auto; }
  a { color: inherit; text-decoration: none; }

  /* ---------- Cabeçalho (masthead) ---------- */
  .topo { display: flex; justify-content: space-between; align-items: flex-end;
          font: 600 7.5pt 'Inter', sans-serif; letter-spacing: .06em;
          text-transform: uppercase; color: var(--cinza);
          border-bottom: .6pt solid var(--tinta); padding-bottom: 2mm; }
  .masthead { text-align: center; padding: 3mm 0 2mm; }
  .masthead h1 { margin: 0; font-family: 'Bitstream Charter', 'Liberation Serif', serif;
                 font-weight: 700; font-size: 54pt; line-height: 1; letter-spacing: -.01em; }
  .masthead h1 .ia { color: var(--destaque); }
  .masthead .lema { margin-top: 1.5mm; font: italic 10pt 'Caladea', serif; color: var(--cinza); }
  .faixa { display: flex; justify-content: space-between;
           border-top: 2.2pt solid var(--tinta); border-bottom: .6pt solid var(--tinta);
           padding: 1.4mm 0; margin-top: 1mm; margin-bottom: 4mm;
           font: 600 8pt 'Inter', sans-serif; letter-spacing: .04em; text-transform: uppercase; }

  /* ---------- Manchete ---------- */
  .manchete { display: grid; grid-template-columns: 1fr 52mm; gap: 6mm;
              border-bottom: .6pt solid var(--tinta); padding-bottom: 4mm; margin-bottom: 4mm; }
  .manchete .chapeu { font-size: 8pt; }
  .manchete h2 { font-family: 'Bitstream Charter', 'Liberation Serif', serif; font-weight: 700;
                 font-size: 25pt; line-height: 1.06; margin: 1mm 0 2.5mm; letter-spacing: -.01em; }
  .manchete .linha-fina { font-size: 11.5pt; margin-bottom: 3mm; }
  .manchete .corpo { column-count: 2; column-gap: 5mm; column-rule: .4pt solid var(--fio); }
  .destaques { background: var(--tom); padding: 3.5mm; align-self: start;
               border-top: 2.2pt solid var(--destaque); }
  .destaques h4 { margin: 0 0 2.5mm; font: 700 8pt 'Inter', sans-serif;
                  letter-spacing: .08em; text-transform: uppercase; }
  .destaques ul { list-style: none; margin: 0; padding: 0; }
  .destaques li { display: block;
                  padding: 2mm 0; border-top: .4pt solid var(--fio);
                  font: 400 8pt/1.3 'Inter', sans-serif; }
  .destaques .num { font: 700 15pt/1 'Bitstream Charter', serif; color: var(--destaque);
                    display: block; margin-bottom: .8mm; }

  /* ---------- Matérias e seções ---------- */
  .chapeu { font: 700 7.2pt 'Inter', sans-serif; letter-spacing: .1em;
            text-transform: uppercase; color: var(--destaque); }
  .secao { margin-bottom: 3mm; }
  .secao-titulo { margin: 0 0 3mm; border-top: 2.2pt solid var(--tinta);
                  border-bottom: .6pt solid var(--tinta); padding: 1.2mm 0;
                  font: 800 10pt 'Inter', sans-serif; letter-spacing: .14em;
                  text-transform: uppercase; break-after: avoid; }
  .secao-titulo span::before { content: '■ '; color: var(--destaque); }
  .colunas { column-count: 3; column-gap: 5mm; column-rule: .4pt solid var(--fio); }
  .materia { break-inside: auto; margin-bottom: 4mm; padding-bottom: 3mm;
             border-bottom: .4pt solid var(--fio); }
  .materia h3 { font-family: 'Bitstream Charter', 'Liberation Serif', serif; font-weight: 700;
                font-size: 13.5pt; line-height: 1.12; margin: .8mm 0 1.6mm; break-after: avoid; }
  .materia .linha-fina { font-style: italic; color: var(--cinza); margin: 0 0 1.6mm; break-after: avoid; }
  p { margin: 0 0 1.6mm; text-align: justify; orphans: 2; widows: 2; }
  .corpo p + p { text-indent: 3.5mm; }
  .corpo > p:first-child::first-letter { font-weight: 700; }
  .fonte { font: 400 6.8pt/1.3 'Inter', sans-serif; color: var(--cinza);
           text-align: left; margin-top: 1.5mm; }
  .fonte a { text-decoration: underline; text-decoration-color: var(--fio); }

  .radar ul { margin: 0; padding: 0; list-style: none; }
  .radar li { break-inside: avoid; padding: 0 0 2mm 4mm; margin-bottom: 2mm; position: relative;
              border-bottom: .4pt dotted var(--fio); text-align: justify; }
  .radar li::before { content: '›'; position: absolute; left: 0; color: var(--destaque); font-weight: 700; }
  .fonte-inline { font: 400 6.8pt 'Inter', sans-serif; color: var(--cinza); }

  .editorial { break-inside: avoid; }
  .editorial-box { background: var(--tom); padding: 4mm 5mm; border-left: 2.5pt solid var(--destaque); }
  .editorial-box h3 { font: 700 15pt/1.15 'Bitstream Charter', serif; margin: 0 0 2mm; }
  .editorial-box p { margin-bottom: 1.8mm; }
  .perguntas { margin: 2mm 0 0; padding-left: 5mm; font-style: italic; }
  .perguntas li { margin-bottom: 1mm; }

  .expediente { margin-top: 4mm; border-top: .6pt solid var(--tinta); padding-top: 2mm;
                font: 400 6.8pt/1.4 'Inter', sans-serif; color: var(--cinza); text-align: center; }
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
      <span>Leitura: ${esc(ed.tempo_leitura || '15 min')}</span>
    </div>
  </header>

  <section class="manchete">
    <div>
      ${man.chapeu ? `<div class="chapeu">${esc(man.chapeu)}</div>` : ''}
      <h2>${esc(man.titulo)}</h2>
      ${man.linha_fina ? `<p class="linha-fina">${fmt(man.linha_fina)}</p>` : ''}
      <div class="corpo">${(man.texto || []).map((p) => `<p>${fmt(p)}</p>`).join('')}</div>
      ${fontes(man.fontes)}
    </div>
    ${destaques ? `<aside class="destaques"><h4>O dia em números</h4><ul>${destaques}</ul></aside>` : ''}
  </section>

  ${secoes}
  ${radar}
  ${editorial}

  <footer class="expediente">
    <strong>Últimas NotícIAs</strong> · Resumo jornalístico produzido por agente de IA a partir de fontes públicas
    e revisado para a Profa. Márcia. Confira os links das fontes antes de citar.
    ${ed.observacao ? `<br>${esc(ed.observacao)}` : ''}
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ed.data || '')) throw new Error('Campo "data" deve ser AAAA-MM-DD');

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
      console.warn(`Escala ${escala}: ${paginas} páginas; reduzindo o corpo do texto...`);
    }
  } finally {
    await browser.close();
  }
  if (paginas > MAX_PAGINAS) {
    console.error(`ERRO: ${paginas} páginas (máximo ${MAX_PAGINAS}). Encurte o conteúdo da edição.`);
    process.exit(2);
  }
  console.log(`OK: ${saida} (${paginas} página(s))`);
}

main().catch((e) => { console.error(e); process.exit(1); });
