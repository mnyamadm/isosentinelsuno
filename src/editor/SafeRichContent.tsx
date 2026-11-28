import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'mark',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'span',
  'div',
]);

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseSafeInlineStyle(styleStr: string | null): React.CSSProperties | undefined {
  if (!styleStr) return undefined;
  const style: React.CSSProperties = {};
  const declarations = styleStr.split(';');
  for (const decl of declarations) {
    const [rawProp, rawVal] = decl.split(':');
    if (!rawProp || !rawVal) continue;
    const prop = rawProp.trim().toLowerCase();
    const val = rawVal.trim();
    if (!val || /url\(|expression|javascript:/i.test(val)) continue;

    if (prop === 'color' && /^(#[0-9a-fA-F]{3,8}|rgb\([\d\s,]+\)|[a-zA-Z]+)$/.test(val)) {
      style.color = val;
    } else if (prop === 'background-color' && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.]+\)|[a-zA-Z]+)$/.test(val)) {
      style.backgroundColor = val;
    } else if (prop === 'text-align' && ['left', 'center', 'right', 'justify'].includes(val)) {
      style.textAlign = val as React.CSSProperties['textAlign'];
    } else if (prop === 'font-family' && /^[a-zA-Z0-9\s,'"-]{1,80}$/.test(val)) {
      style.fontFamily = val;
    } else if (prop === 'font-size' && /^\d{1,3}(px|rem|em)$/.test(val)) {
      style.fontSize = val;
    }
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

function renderDomNode(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (!ALLOWED_TAGS.has(tag)) {
    return Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`));
  }

  const children = Array.from(el.childNodes).map((child, idx) => renderDomNode(child, `${key}-${idx}`));
  const style = parseSafeInlineStyle(el.getAttribute('style'));

  if (tag === 'br') return <br key={key} />;
  if (tag === 'hr') return <hr key={key} className="my-8 border-white/10" />;

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (!isSafeUrl(href)) {
      return (
        <span key={key} className="text-cyber-cyan underline">
          {children}
        </span>
      );
    }
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={style}
        className="text-cyber-cyan underline hover:text-white transition-colors"
      >
        {children}
      </a>
    );
  }

  if (tag === 'img') {
    const src = el.getAttribute('src') || '';
    if (!isSafeUrl(src)) return null;
    const alt = el.getAttribute('alt') || 'Lesson illustration';
    return (
      <img
        key={key}
        src={src}
        alt={alt}
        loading="lazy"
        className="max-w-full rounded-2xl border border-white/10 my-6 shadow-xl"
      />
    );
  }

  if (tag === 'table') {
    return (
      <div key={key} className="overflow-x-auto my-8 rounded-2xl border border-white/10">
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    );
  }

  if (tag === 'th') {
    return (
      <th key={key} style={style} className="bg-cyber-cyan/10 text-white font-bold p-3 border border-white/10 text-left">
        {children}
      </th>
    );
  }

  if (tag === 'td') {
    return (
      <td key={key} style={style} className="p-3 border border-white/10 text-gray-300 align-top">
        {children}
      </td>
    );
  }

  const Tag = tag as keyof React.JSX.IntrinsicElements;
  return (
    <Tag key={key} style={style}>
      {children}
    </Tag>
  );
}

interface SafeRichContentProps {
  html?: string;
  markdownFallback?: string;
  className?: string;
}

export const SafeRichContent = ({ html, markdownFallback, className = '' }: SafeRichContentProps) => {
  const isHtmlContent = Boolean(html && /<[a-z][\s\S]*>/i.test(html.trim()));

  const parsedNodes = useMemo(() => {
    if (!isHtmlContent || !html) return null;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      return Array.from(doc.body.childNodes).map((node, idx) => renderDomNode(node, `rc-${idx}`));
    } catch {
      return null;
    }
  }, [html, isHtmlContent]);

  if (parsedNodes) {
    return <div className={`prose prose-invert prose-cyber max-w-none ${className}`}>{parsedNodes}</div>;
  }

  return (
    <div className={`prose prose-invert prose-cyber max-w-none ${className}`}>
      <ReactMarkdown>{markdownFallback || html || ''}</ReactMarkdown>
    </div>
  );
};
