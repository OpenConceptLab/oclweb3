import escape from 'lodash/escape.js';
import mapValues from 'lodash/mapValues.js';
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

// What run makes of the text, or the text as it was written when it's nested too deeply to format
const format = (run, text) => {
  try {
    return run(text || '');
  } catch {
    return `<p>${escape(text)}</p>`;
  }
};

export const markdownToHtml = markdown => format(text => processor.processSync(text).toString(), markdown);

// The About editor gets stored text as HTML, and what it's given is what it saves. So it also keeps what the display leaves out:
// the editor's own classes (alignment, indents, fonts), checklists, and the colors that come with pasted text.
const editorProcessor = unified()
  .use(rehypeRaw)
  .use(rehypeNormalizeSchemes)
  .use(rehypeSanitize, {
    ...SANITIZE_SCHEMA,
    attributes: {
      // The default schema's own class rules, on headings and lists among others, would win over this one
      ...mapValues(SANITIZE_SCHEMA.attributes, rules => rules.filter(([name]) => name !== 'className')),
      '*': [
        ...SANITIZE_SCHEMA.attributes['*'],
        // Only the classes that format text: Quill turns others into embeds
        ['className', /^ql-(align|direction|font|indent|size)-|^ql-syntax$/],
        ['style', /^(\s*(background-)?color:[\w\s#%.,()/-]+(;|$))+\s*$/],
        'dataChecked',
      ],
    },
  })
  .use(rehypeStringify);

export const sanitizeForEditor = html => format(
  value => editorProcessor.stringify(editorProcessor.runSync({ type: 'root', children: [{ type: 'raw', value }] })), html
);

export const renderInlineMarkdown = markdown => {
  const html = markdownToHtml(markdown);
  const match = /^<p>([\s\S]*)<\/p>\s*$/.exec(html);
  return match ? match[1] : html;
};
