import { styledArticleHtml } from './articleFormat';
import { loadSavedArticleStyle, type CustomArticleStyleRecord } from './articleStyles';

type DraftBlock = { type: 'html' | 'image'; value: string };
export type WechatDraftInput = { blocks: DraftBlock[]; cover: string };

type NodePart = { type: 'html'; node: Node } | { type: 'image'; src: string };

function splitNode(node: Node): NodePart[] {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ? [{ type: 'html', node: node.cloneNode(true) }] : [];
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const element = node as HTMLElement;
  if (element.tagName.toLowerCase() === 'img') {
    const src = element.getAttribute('src') || '';
    return src ? [{ type: 'image', src }] : [];
  }
  const parts: NodePart[] = [];
  let current = element.cloneNode(false);
  for (const child of Array.from(element.childNodes)) {
    for (const part of splitNode(child)) {
      if (part.type === 'image') {
        if (current.childNodes.length) parts.push({ type: 'html', node: current });
        parts.push(part);
        current = element.cloneNode(false);
      } else {
        current.appendChild(part.node);
      }
    }
  }
  if (current.childNodes.length || !parts.length) parts.push({ type: 'html', node: current });
  return parts;
}

export function wechatDraftInput(body: string, cover: string, styleId = loadSavedArticleStyle(), customStyles: CustomArticleStyleRecord[] = []): WechatDraftInput {
  const document = new DOMParser().parseFromString(styledArticleHtml('', body, styleId, undefined, customStyles), 'text/html');
  if (document.querySelector('video')) throw new Error('公众号草稿暂不支持视频，请先移除视频后重试');
  const blocks: DraftBlock[] = [];
  for (const child of Array.from(document.body.childNodes)) {
    for (const part of splitNode(child)) {
      if (part.type === 'image') blocks.push({ type: 'image', value: new URL(part.src, window.location.href).protocol === 'file:' ? decodeURIComponent(new URL(part.src, window.location.href).pathname).replace(/^\/(\w:)/, '$1') : part.src });
      else {
        const wrapper = document.createElement('div');
        wrapper.appendChild(part.node);
        const html = wrapper.innerHTML.trim();
        if (html) blocks.push({ type: 'html', value: html });
      }
    }
  }
  if (!blocks.length) blocks.push({ type: 'html', value: '<p></p>' });
  return { blocks, cover };
}
