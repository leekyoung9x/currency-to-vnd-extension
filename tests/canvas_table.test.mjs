/**
 * tests/canvas_table.test.mjs — Canvas-rendered tables (OpenRouter /logs).
 * OpenRouter renders its Generations logs table body onto a `<canvas>` while
 * mirroring the text and column geometry inside `[data-canvas-shadow-search]`
 * (`--row-h`, `--pad-x`, `--c-x-<idx>`, `--c-w-<idx>`). Standard DOM text-node
 * scanning cannot rewrite `<canvas>` pixels; pass 3 overlays VND values
 * inside `[data-canvas-table-body="true"]`.
 * Exports `canvasTableTests()` -> array of { test, expected, actual, pass }.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));

function loadClassic(rel) {
  vm.runInThisContext(readFileSync(path.join(here, '..', rel), 'utf-8'), { filename: rel });
}
loadClassic('shared/currency.js');
loadClassic('shared/rates.js');
loadClassic('content/content.js');

const DEFAULT_RATES = globalThis.CurrencyUtils.DEFAULT_RATES;
const { scanAndConvert, restoreConverted } = globalThis.CurrencyContent;
const OPTS = (mode) => ({ rates: { ...DEFAULT_RATES }, mode, enabled: true });

function row(test, expected, actual, pass = String(expected) === String(actual)) {
  return { test, expected: String(expected), actual: String(actual), pass: !!pass };
}

function makeCanvasDoc({ withCssVars = true } = {}) {
  const mirrorStyle = withCssVars
    ? 'style="--row-h: 53px; --pad-x: 16px; --grid-w: 2174px; --c-x-4: 817px; --c-w-4: 155px;"'
    : '';
  const html = `<!doctype html>
<html class="light">
<body>
  <div class="or-table-wrapper">
    <table class="or-table">
      <thead class="or-table__header--sticky">
        <tr class="or-table__row">
          <th class="or-table__header-cell">Date</th>
          <th class="or-table__header-cell">Model</th>
          <th class="or-table__header-cell">Provider</th>
          <th class="or-table__header-cell">App</th>
          <th class="or-table__header-cell">Cost</th>
        </tr>
      </thead>
      <tbody class="or-table__body">
        <tr>
          <td colspan="5">
            <div data-canvas-table-body="true" data-row-height="53" data-row-count="3" style="position: relative; width: 2174px; height: 159px;">
              <div class="sticky left-0 overflow-hidden">
                <canvas aria-hidden="true" width="1631" height="159"></canvas>
              </div>
              <div aria-hidden="true" data-canvas-shadow-search="true" class="pointer-events-none text-transparent" ${mirrorStyle}>
                <div data-canvas-search-chunk="0-3" hidden="until-found">
                  <div data-canvas-search-row="0">
                    <span data-canvas-search-cell="date" data-col-idx="0">2026-12-21 16:00</span>
                    <span data-canvas-search-cell="model" data-col-idx="1">claude-3.5-sonnet</span>
                    <span data-canvas-search-cell="cost" data-col-idx="4">$ 0.000325</span>
                  </div>
                  <div data-canvas-search-row="1">
                    <span data-canvas-search-cell="date" data-col-idx="0">2026-12-21 16:01</span>
                    <span data-canvas-search-cell="model" data-col-idx="1">gpt-4o</span>
                    <span data-canvas-search-cell="cost" data-col-idx="4">$ 0.0000132</span>
                  </div>
                  <div data-canvas-search-row="2">
                    <span data-canvas-search-cell="date" data-col-idx="0">2026-12-21 16:02</span>
                    <span data-canvas-search-cell="model" data-col-idx="1">gemini-flash</span>
                    <span data-canvas-search-cell="cost" data-col-idx="4">$ 0.00001</span>
                  </div>
                </div>
              </div>
              <div role="cell" aria-colindex="5" tabindex="-1" aria-label="$ 0.000325" data-canvas-col-key="cost" class="opacity-0"></div>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;
  return new JSDOM(html).window.document;
}

export async function canvasTableTests() {
  const rows = [];

  // ---- append mode ----
  {
    const doc = makeCanvasDoc();
    const before = doc.body.innerHTML;
    const r = scanAndConvert(doc, OPTS('append'));
    const overlay = doc.querySelector('[data-canvas-table-body="true"] > .vnd-canvas-overlay');
    const cells = overlay ? [...overlay.querySelectorAll('.vnd-canvas-cell')] : [];

    rows.push(row('canvas append: converts all 3 cost rows', 3, r.count));
    rows.push(row('canvas append: overlay marked data-vnd-converted=canvas', 'canvas', overlay?.getAttribute('data-vnd-converted') ?? '(missing)'));
    rows.push(row('canvas append: row 0 VND text ($ 0.000325)', '≈ 8,45 ₫', cells[0]?.querySelector('.vnd-subline')?.textContent ?? '(missing)'));
    rows.push(row('canvas append: row 1 VND text ($ 0.0000132)', '≈ 0,34 ₫', cells[1]?.querySelector('.vnd-subline')?.textContent ?? '(missing)'));
    rows.push(row('canvas append: row 2 VND text ($ 0.00001)', '≈ 0,26 ₫', cells[2]?.querySelector('.vnd-subline')?.textContent ?? '(missing)'));
    rows.push(row('canvas append: row 0 left from --c-x-4', '817px', cells[0]?.style.left ?? '(missing)'));
    rows.push(row('canvas append: row 0 width from --c-w-4', '155px', cells[0]?.style.width ?? '(missing)'));
    rows.push(row('canvas append: row 1 top = 1 * 53px', '53px', cells[1]?.style.top ?? '(missing)'));
    rows.push(row('canvas append: row 2 top = 2 * 53px', '106px', cells[2]?.style.top ?? '(missing)'));
    rows.push(row('canvas append: mirror text untouched', '$ 0.000325', doc.querySelector('[data-canvas-search-cell="cost"]').textContent));
    rows.push(row('canvas append: no conversion inside mirror', 0, doc.querySelectorAll('[data-canvas-shadow-search] [data-vnd-converted]').length));

    // Idempotent rescan
    const again = scanAndConvert(doc, OPTS('append'));
    rows.push(row('canvas append: rescan is idempotent (0 new)', 0, again.count));
    rows.push(row('canvas append: still exactly 1 overlay', 1, doc.querySelectorAll('.vnd-canvas-overlay').length));

    // Restore returns original DOM byte-for-byte
    const res = restoreConverted(doc);
    rows.push(row('canvas append: restore removes overlay', 1, res.restored));
    rows.push(row('canvas append: DOM identical after restore', 'identical', doc.body.innerHTML === before ? 'identical' : 'DIFFERS'));

    // Dynamic update (e.g. pagination / filter replaces row text)
    scanAndConvert(doc, OPTS('append'));
    doc.querySelector('[data-canvas-search-row="0"] [data-canvas-search-cell="cost"]').textContent = '$ 1.00';
    const updated = scanAndConvert(doc, OPTS('append'));
    rows.push(row('canvas append: dynamic update rebuilds overlay', 3, updated.count));
    rows.push(row(
      'canvas append: updated row 0 shows 26.000 ₫',
      '≈ 26.000 ₫',
      doc.querySelector('.vnd-canvas-overlay .vnd-canvas-cell[data-vnd-row="0"] .vnd-subline')?.textContent ?? '(missing)',
    ));
  }

  // ---- replace mode ----
  {
    const doc = makeCanvasDoc();
    scanAndConvert(doc, OPTS('replace'));
    const rep = doc.querySelector('.vnd-canvas-cell--replace .vnd-replace');
    rows.push(row('canvas replace: renders .vnd-replace', '8,45 ₫', rep?.textContent ?? '(missing)'));
    rows.push(row('canvas replace: keeps original in title', 'Gốc: $ 0.000325', rep?.getAttribute('title') ?? '(missing)'));
    restoreConverted(doc);
    rows.push(row('canvas replace: overlay removed on restore', 0, doc.querySelectorAll('.vnd-canvas-overlay').length));
  }

  // ---- hover mode ----
  {
    const doc = makeCanvasDoc();
    scanAndConvert(doc, OPTS('hover'));
    const hov = doc.querySelector('.vnd-canvas-cell--hover .vnd-hover');
    rows.push(row(
      'canvas hover: tooltip contains VND',
      true,
      !!hov && /8,45 ₫/.test(hov.getAttribute('data-vnd-tooltip') || ''),
    ));
    restoreConverted(doc);
    rows.push(row('canvas hover: overlay removed on restore', 0, doc.querySelectorAll('.vnd-canvas-overlay').length));
  }

  // ---- th bounding-rect fallback when CSS vars missing ----
  {
    const doc = makeCanvasDoc({ withCssVars: false });
    const body = doc.querySelector('[data-canvas-table-body="true"]');
    const th4 = doc.querySelectorAll('thead th')[4];
    body.getBoundingClientRect = () => ({ left: 249, width: 2174, top: 466, height: 159 });
    th4.getBoundingClientRect = () => ({ left: 1066, width: 155, top: 420, height: 46 });
    const r = scanAndConvert(doc, OPTS('append'));
    const cell0 = doc.querySelector('.vnd-canvas-cell[data-vnd-row="0"]');
    rows.push(row('canvas fallback: converts via th rect', 3, r.count));
    rows.push(row('canvas fallback: left = th.left - body.left', '817px', cell0?.style.left ?? '(missing)'));
    rows.push(row('canvas fallback: width = th.width', '155px', cell0?.style.width ?? '(missing)'));
  }

  return rows;
}
