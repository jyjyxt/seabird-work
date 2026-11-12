export async function copyFormattedArticle(html: string): Promise<void> {
  const content = document.createElement('div');
  content.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;pointer-events:none';
  content.innerHTML = html;
  document.body.appendChild(content);
  let plainText: string;
  try {
    plainText = content.innerText;
  } finally {
    content.remove();
  }
  await navigator.clipboard.write([new ClipboardItem({
    'text/html': new Blob([html], { type: 'text/html' }),
    'text/plain': new Blob([plainText], { type: 'text/plain' }),
  })]);
}
