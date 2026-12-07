/* XMd: renders the Discord flavour of markdown that dashboard posts use, so a
   prompt written for a Discord webhook looks the same on the Dashboard.
   All DOM is built with textContent; links must be http(s). CSP-safe. */
(function () {
  'use strict';

  function el(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (const k of kids) e.append(k);
    return e;
  }

  function safeUrl(u) {
    try {
      const url = new URL(u);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch (e) { return null; }
  }

  function link(href, ...kids) {
    const a = el('a', null, ...kids);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    return a;
  }

  const WRAPS = [['||', 'span', 'md-spoiler'], ['**', 'strong'], ['__', 'u'], ['~~', 's'], ['*', 'em'], ['_', 'em']];
  const ESCAPABLE = /[\\*_~`|[\]()<>#\->.!]/;
  const MASKED = /^\[([^\]\n]+)\]\(<?(https?:\/\/[^\s)>]+)>?\)/;
  const ANGLE = /^<(https?:\/\/[^\s>]+)>/;
  const BARE = /^https?:\/\/[^\s<]*[^\s<.,:;"')\]!?*_~|]/;
  const isWord = (c) => !!c && /[\p{L}\p{N}]/u.test(c);

  // Closing delimiter for a wrap opened at `from`, or -1.
  function closer(s, d, from) {
    let i = from;
    while ((i = s.indexOf(d, i)) !== -1) {
      if (s[i - 1] === '\\') { i++; continue; }
      if (i === from) { i++; continue; } // empty content
      // `***x***`: take the last of a run so the inner `*` stays inside.
      if ((d === '**' || d === '__') && s[i + 2] === d[0]) i++;
      if (d === '_' && isWord(s[i + 1])) { i++; continue; }
      if (d === '*' && s[i - 1] === ' ') { i++; continue; }
      return i;
    }
    return -1;
  }

  function inline(s) {
    const out = [];
    let text = '';
    const flush = () => { if (text) { out.push(document.createTextNode(text)); text = ''; } };
    let i = 0;
    outer: while (i < s.length) {
      const c = s[i];
      if (c === '\\' && ESCAPABLE.test(s[i + 1] || '')) { text += s[i + 1]; i += 2; continue; }
      if (c === '\n') { flush(); out.push(el('br')); i++; continue; }
      if (c === '`') {
        let n = 1;
        while (s[i + n] === '`') n++;
        const end = s.indexOf('`'.repeat(n), i + n);
        if (end > i + n - 1 && end !== -1) {
          flush();
          const code = el('code', 'md-code');
          code.textContent = s.slice(i + n, end).replace(/^ (.*) $/s, '$1');
          out.push(code);
          i = end + n;
          continue;
        }
        text += s.slice(i, i + n); i += n; continue;
      }
      if (c === '[' || c === '<' || c === 'h') {
        const rest = s.slice(i);
        let m;
        if (c === '[' && (m = MASKED.exec(rest)) && safeUrl(m[2])) {
          flush(); out.push(link(safeUrl(m[2]), ...inline(m[1]))); i += m[0].length; continue;
        }
        if (c === '<' && (m = ANGLE.exec(rest)) && safeUrl(m[1])) {
          flush(); out.push(link(safeUrl(m[1]), m[1])); i += m[0].length; continue;
        }
        if (c === 'h' && !isWord(s[i - 1]) && (m = BARE.exec(rest)) && safeUrl(m[0])) {
          flush(); out.push(link(safeUrl(m[0]), m[0])); i += m[0].length; continue;
        }
      }
      for (const [d, tag, cls] of WRAPS) {
        if (!s.startsWith(d, i)) continue;
        if (d === '_' && isWord(s[i - 1])) continue;
        if (d === '*' && s[i + 1] === ' ') continue;
        const end = closer(s, d, i + d.length);
        if (end === -1) continue;
        flush();
        const e = el(tag, cls || null, ...inline(s.slice(i + d.length, end)));
        if (cls === 'md-spoiler') {
          e.tabIndex = 0;
          e.title = 'Spoiler: click to show';
          const show = (ev) => { ev.stopPropagation(); e.classList.add('shown'); e.removeAttribute('title'); };
          e.addEventListener('click', show);
          e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') show(ev); });
        }
        out.push(e);
        i = end + d.length;
        continue outer;
      }
      text += c; i++;
    }
    flush();
    return out;
  }

  const LIST = /^(\s*)([-*]|\d{1,9}[.)])\s+(.*)$/;

  function list(lines) {
    const root = document.createDocumentFragment();
    const stack = []; // {indent, el}
    for (const line of lines) {
      const m = LIST.exec(line);
      const indent = m[1].replace(/\t/g, '  ').length;
      const ordered = /\d/.test(m[2]);
      while (stack.length && indent < stack[stack.length - 1].indent) stack.pop();
      let top = stack[stack.length - 1];
      if (top && indent === top.indent && top.ordered !== ordered) { stack.pop(); top = stack[stack.length - 1]; }
      if (!top || indent > top.indent) {
        const l = el(ordered ? 'ol' : 'ul', 'md-list');
        if (ordered) l.start = parseInt(m[2], 10) || 1;
        ((top && top.el.lastElementChild) || root).append(l);
        top = { indent, el: l, ordered };
        stack.push(top);
      }
      top.el.append(el('li', null, ...inline(m[3])));
    }
    return root;
  }

  function blocks(src) {
    const frag = document.createDocumentFragment();
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    let para = [];
    const endPara = () => {
      if (!para.length) return;
      frag.append(el('p', 'md-p', ...inline(para.join('\n'))));
      para = [];
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fence = /^\s*```(.*)$/.exec(line);
      if (fence) {
        // ```lang on its own line, else the text after ``` is code too.
        const head = fence[1];
        const closeSame = head.indexOf('```');
        endPara();
        const pre = el('pre', 'md-pre');
        if (closeSame !== -1) {
          pre.textContent = head.slice(0, closeSame);
          frag.append(pre);
          continue;
        }
        const body = /^[A-Za-z0-9_+.-]*$/.test(head.trim()) ? [] : [head];
        let j = i + 1;
        for (; j < lines.length; j++) {
          const k = lines[j].indexOf('```');
          if (k !== -1) { if (lines[j].slice(0, k)) body.push(lines[j].slice(0, k)); break; }
          body.push(lines[j]);
        }
        pre.textContent = body.join('\n');
        frag.append(pre);
        i = j;
        continue;
      }
      if (!line.trim()) { endPara(); continue; }
      let m;
      if ((m = /^(#{1,3}) +(.*)$/.exec(line))) {
        endPara();
        frag.append(el('div', `md-h md-h${m[1].length}`, ...inline(m[2])));
        continue;
      }
      if ((m = /^-# +(.*)$/.exec(line))) {
        endPara();
        frag.append(el('div', 'md-sub', ...inline(m[1])));
        continue;
      }
      if (/^>>> ?/.test(line)) {
        endPara();
        const rest = [line.replace(/^>>> ?/, ''), ...lines.slice(i + 1)].join('\n');
        frag.append(el('blockquote', 'md-quote', blocks(rest)));
        break;
      }
      if (/^> ?/.test(line) && !/^>\S*>/.test(line)) {
        endPara();
        const q = [];
        while (i < lines.length && /^> ?/.test(lines[i])) q.push(lines[i++].replace(/^> ?/, ''));
        i--;
        frag.append(el('blockquote', 'md-quote', blocks(q.join('\n'))));
        continue;
      }
      if (LIST.test(line)) {
        endPara();
        const items = [];
        while (i < lines.length && LIST.test(lines[i])) items.push(lines[i++]);
        i--;
        frag.append(list(items));
        continue;
      }
      para.push(line);
    }
    endPara();
    return frag;
  }

  window.XMd = {
    /** A `div.md` with `text` rendered as Discord-style markdown. */
    render(text) { return el('div', 'md', blocks(String(text || ''))); },
  };
})();
