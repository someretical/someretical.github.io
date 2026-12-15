#!/usr/bin/env node

import { codeToHtml } from 'shiki';

function escapeHtmlAttribute(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// Pandoc AST helpers

function getLanguage(attr) {
  const [, classes] = attr;

  // Ignore Pandoc's structural classes.
  const ignored = new Set([
    'sourceCode',
    'numberLines',
    'lineAnchors',
  ]);

  return classes.find(c => !ignored.has(c)) ?? null;
}

function transform(node) {
  if (Array.isArray(node)) {
    return node.map(transform);
  }

  if (!node || typeof node !== 'object') {
    return node;
  }

  if (node.t === 'CodeBlock') {
    return node;
  }

  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => [
      key,
      transform(value),
    ])
  );
}

async function highlight(node) {
  if (Array.isArray(node)) {
    return Promise.all(node.map(highlight));
  }

  if (!node || typeof node !== 'object') {
    return node;
  }

  if (node.t === 'CodeBlock') {
    const [attr, code] = node.c;

    const lang = getLanguage(attr);

    // Leave unlabelled code blocks to Pandoc.
    if (!lang || attr[1].includes('no-shiki')) return node;

    const blockClasses = attr[1]
      .filter(c => !['sourceCode', 'numberLines', 'lineAnchors'].includes(c))
      .join(' ');
    const prompt = attr[2].find(([key]) => key === 'data-prompt')?.[1];
    const promptAttribute = prompt === undefined
      ? ''
      : ` data-prompt="${escapeHtmlAttribute(prompt)}"`;
    const commandLinePrompts = attr[1].includes('command-line')
      ? `<span class="command-line-prompt">${code
        .split('\n')
        .map(() => `<span data-prompt="${escapeHtmlAttribute(prompt ?? '$')}"></span>`)
        .join('')}</span>`
      : '';

    try {
      const shikiHtml = await codeToHtml(code, {
        lang,
        themes: {
          light: 'github-light',
          dark: 'github-dark',
        },
        defaultColor: false,
      });

      const styleMatch = shikiHtml.match(/<pre\b[^>]*\sstyle="([^"]*)"/);
      if (!styleMatch) {
        throw new Error('Shiki output is missing theme styles');
      }

      const shikiStyle = styleMatch[1];
      const html = shikiHtml
        .replace(
          '<pre class="shiki',
          `<pre${promptAttribute} class="sourceCode ${blockClasses} code-with-copy shiki`
        )
        .replace(
          '<code>',
          `<code class="sourceCode ${lang}">${commandLinePrompts}`
        );

      const wrapper = `
<div class="sourceCode shiki-code-wrapper"${attr[0] ? ` id="${attr[0]}"` : ''} style="${shikiStyle}">
  ${html}
</div>`;

      return {
        t: 'RawBlock',
        c: ['html', wrapper],
      };
    } catch (error) {
      // Unknown or unsupported language: retain original block.
      console.error(
        `Shiki: couldn't highlight "${lang}": ${error.message}`
      );

      return node;
    }
  }

  const result = {};

  for (const [key, value] of Object.entries(node)) {
    result[key] = await highlight(value);
  }

  return result;
}

async function main() {
  let input = '';

  for await (const chunk of process.stdin) {
    input += chunk;
  }

  const document = JSON.parse(input);
  const output = await highlight(document);

  process.stdout.write(JSON.stringify(output));
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
