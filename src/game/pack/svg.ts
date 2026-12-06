// SVG without a DOM (ADR-0002, Decision 8): a small strict XML tokenizer and an
// allowlist of elements and attributes. Anything not on the list is an error:
// no <script>, no <foreignObject>, no on* attribute, no external reference, no
// DOCTYPE and no custom entity (design/gdd/pack-format.md, rule 1.5).

/** A problem in an SVG file. */
export interface SvgProblem {
  path: string;
  code: 'svg_syntax' | 'svg_element' | 'svg_attribute' | 'svg_reference' | 'svg_doctype' | 'json_encoding';
  params: Record<string, string | number>;
}

const ELEMENTS = new Set([
  'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'lineargradient',
  'radialgradient', 'stop', 'title', 'desc', 'clippath', 'mask', 'use', 'symbol', 'text', 'tspan',
]);

const ATTRIBUTES = new Set([
  'id', 'class', 'viewbox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd',
  'points', 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'opacity', 'transform',
  'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'spreadmethod', 'fx', 'fy',
  'clip-path', 'clip-rule', 'mask', 'clippathunits', 'maskunits', 'preserveaspectratio', 'font-family',
  'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'letter-spacing', 'version', 'xml:space',
  'href', 'xlink:href', 'xmlns', 'xmlns:xlink', 'aria-hidden', 'role', 'vector-effect', 'paint-order',
]);

const NAMESPACES: Readonly<Record<string, string>> = {
  xmlns: 'http://www.w3.org/2000/svg',
  'xmlns:xlink': 'http://www.w3.org/1999/xlink',
};

const ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

/** Every problem in an SVG file's bytes. */
export function checkSvg(bytes: Uint8Array): SvgProblem[] {
  let s: string;
  try {
    s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return [{ path: '', code: 'json_encoding', params: {} }];
  }
  const problems: SvgProblem[] = [];
  const stack: string[] = [];
  let i = 0;
  const syntax = (what: string): SvgProblem[] => [...problems, { path: stack.join('/'), code: 'svg_syntax', params: { what } }];
  let sawRoot = false;

  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const text = s.slice(i, lt === -1 ? s.length : lt);
    for (const m of text.matchAll(/&(#?\w+);?/g)) {
      const name = m[1];
      if (!m[0].endsWith(';') || (!name.startsWith('#') && !ENTITIES.has(name))) problems.push({ path: stack.join('/'), code: 'svg_reference', params: { what: `&${name}` } });
    }
    if (lt === -1) break;
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end === -1) return syntax('unterminated comment');
      i = end + 3;
    } else if (s.startsWith('<![CDATA[', lt)) {
      const end = s.indexOf(']]>', lt + 9);
      if (end === -1) return syntax('unterminated CDATA');
      i = end + 3;
    } else if (s.startsWith('<!', lt)) {
      problems.push({ path: stack.join('/'), code: 'svg_doctype', params: {} });
      const end = s.indexOf('>', lt);
      if (end === -1) return syntax('unterminated declaration');
      i = end + 1;
    } else if (s.startsWith('<?', lt)) {
      const end = s.indexOf('?>', lt);
      if (end === -1 || !/^<\?xml[\s?]/.test(s.slice(lt, lt + 6)) || sawRoot) return syntax('processing instruction');
      i = end + 2;
    } else if (s[lt + 1] === '/') {
      const m = /^<\/([A-Za-z_][\w:.-]*)\s*>/.exec(s.slice(lt));
      if (!m) return syntax('bad closing tag');
      if (stack.pop() !== m[1].toLowerCase()) return syntax(`unexpected </${m[1]}>`);
      i = lt + m[0].length;
    } else {
      const m = /^<([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/.exec(s.slice(lt));
      if (!m) return syntax('bad tag');
      const name = m[1].toLowerCase();
      sawRoot = true;
      const at = [...stack, name].join('/');
      if (!ELEMENTS.has(name)) problems.push({ path: at, code: 'svg_element', params: { name: m[1] } });
      for (const a of m[2].matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) checkAttribute(a[1], a[2] ?? a[3], at, problems);
      if (m[3] !== '/') stack.push(name);
      i = lt + m[0].length;
    }
  }
  if (stack.length > 0) return syntax(`unclosed <${stack[stack.length - 1]}>`);
  if (!sawRoot) return syntax('no root element');
  return problems;
}

function checkAttribute(rawName: string, value: string, at: string, problems: SvgProblem[]): void {
  const name = rawName.toLowerCase();
  if (!ATTRIBUTES.has(name)) {
    problems.push({ path: at, code: 'svg_attribute', params: { name: rawName } });
    return;
  }
  if (Object.hasOwn(NAMESPACES, name)) {
    if (value !== NAMESPACES[name]) problems.push({ path: at, code: 'svg_reference', params: { what: value } });
    return;
  }
  const v = value.replace(/&#x?[0-9a-f]+;|\s/gi, '').toLowerCase();
  if (v.includes('javascript:') || v.includes('data:')) problems.push({ path: at, code: 'svg_reference', params: { what: value } });
  else if ((name === 'href' || name === 'xlink:href') && !value.startsWith('#')) problems.push({ path: at, code: 'svg_reference', params: { what: value } });
  else for (const u of value.matchAll(/url\(\s*['"]?([^'")]*)/gi)) if (!u[1].startsWith('#')) problems.push({ path: at, code: 'svg_reference', params: { what: u[1] } });
}
