import escape from 'lodash/escape.js';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import { visit } from 'unist-util-visit';

const SANITIZE_SCHEMA = {
  ...defaultSchema,
  // The About editor (RTEditor) also saves underlines, phone links and pasted images.
  tagNames: [...defaultSchema.tagNames, 'u'],
  protocols: { ...defaultSchema.protocols, href: [...defaultSchema.protocols.href, 'tel'], src: [...defaultSchema.protocols.src, 'data'] },
  // The targets of in-page links: names on links, and ids like contact or names-139061, which stay apart from the app's own names.
  attributes: {
    ...defaultSchema.attributes,
    a: [...defaultSchema.attributes.a, 'name'],
    '*': [...defaultSchema.attributes['*'].filter(name => !['id', 'name'].includes(name)), ['id', /^[a-z\d]+$|-/]],
  },
  clobberPrefix: '',
};

// The schema has link and image schemes in lower case, with nothing before them; people also paste a space or type Https://
function rehypeNormalizeSchemes() {
  return tree => {
    visit(tree, 'element', ({ properties }) => {
      ['href', 'src'].forEach(name => {
        if (typeof properties?.[name] === 'string') properties[name] = properties[name].replace(/^\s*[a-z]+:/i, scheme => scheme.trim().toLowerCase());
      });
    });
  };
}

function rehypeExternalLinks() {
  return tree => {
    visit(tree, 'element', node => {
      if (node.tagName === 'a' && typeof node.properties?.href === 'string' && /^https?:\/\//i.test(node.properties.href)) {
        node.properties.target = '_blank';
        node.properties.rel = ['noopener', 'noreferrer'];
      }
    });
  };
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeNormalizeSchemes)
  .use(rehypeSanitize, SANITIZE_SCHEMA)
  .use(rehypeSlug)
  .use(rehypeExternalLinks)
  .use(rehypeStringify);

export const markdownToHtml = markdown => {
  try {
    return processor.processSync(markdown || '').toString();
  } catch {
    // Nested too deeply to format: show it as it was written
    return `<p>${escape(markdown)}</p>`;
  }
};

export const renderInlineMarkdown = markdown => {
  const html = markdownToHtml(markdown);
  const match = /^<p>([\s\S]*)<\/p>\s*$/.exec(html);
  return match ? match[1] : html;
};
