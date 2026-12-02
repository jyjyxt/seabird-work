export type NativeHtmlClipboardWriter = (html: string, plainText: string) => Promise<boolean>;

export async function copyFormattedArticle(html: string, nativeWriter?: NativeHtmlClipboardWriter): Promise<void> {
  const content = document.createElement('div');
  content.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;pointer-events:none';
  content.innerHTML = html;
  document.body.appendChild(content);
  let plainText: string;
  try {
    plainText = content.innerText;
    if (nativeWriter) {
      try {
        if (await nativeWriter(html, plainText)) return;
      } catch {
        // Fall back to web clipboard APIs if native clipboard write fails.
      }
    }
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      try {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
        })]);
        return;
      } catch {
        // Fall back to execCommand when Clipboard API write is blocked.
      }
    }
    const selection = typeof window !== 'undefined' ? window.getSelection?.() : null;
    if (selection && typeof document.createRange === 'function') {
      const range = document.createRange();
      range.selectNodeContents(content);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    let copied = false;
    const onCopy = (event: ClipboardEvent) => {
      event.preventDefault();
      event.clipboardData?.setData('text/html', html);
      event.clipboardData?.setData('text/plain', plainText);
      copied = true;
    };
    document.addEventListener?.('copy', onCopy);
    try {
      const result = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      if (!copied && !result) throw new Error('Clipboard copy failed');
    } finally {
      document.removeEventListener?.('copy', onCopy);
      selection?.removeAllRanges();
    }
  } finally {
    content.remove();
  }
}
