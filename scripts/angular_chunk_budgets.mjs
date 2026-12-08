import { parse } from 'parse5';

// Read actual script elements: modulepreload links are not entry points.
export function mainEntry(html) {
  const entries = [];
  const visit = (node) => {
    if (node.tagName === 'script') {
      const src = node.attrs.find(({ name }) => name === 'src')?.value;
      if (src && /^\/assets\/angular\/main-[^/]+\.js$/.test(src)) entries.push(src.slice(1));
    }
    for (const child of node.childNodes ?? []) visit(child);
    if (node.content) visit(node.content);
  };
  visit(parse(html));
  if (entries.length !== 1) throw new Error(`Expected one Angular main script, found ${entries.length}`);
  return entries[0];
}

export function angularChunkBudgetFailures(chunks, main, budgets) {
  if (chunks.filter(({ file }) => file === main).length !== 1) {
    throw new Error(`Angular main script is missing or duplicated in chunk inventory: ${main}`);
  }
  return chunks.flatMap(({ file, gzipBytes }) => {
    const limit = file === main ? budgets.maxAngularMainChunkGzipBytes : budgets.maxAngularChunkGzipBytes;
    return gzipBytes > limit ? [`Angular chunk gzip budget exceeded (${file}): ${gzipBytes} > ${limit}`] : [];
  });
}
