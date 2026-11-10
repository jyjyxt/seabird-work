export function clipboardImage(data: Pick<DataTransfer, 'items' | 'files'>): File | null {
  for (const item of Array.from(data.items)) {
    if (item.kind === 'file' && item.type.toLowerCase().startsWith('image/')) {
      const file = item.getAsFile();
      if (file) return file;
    }
  }
  return Array.from(data.files).find(file => file.type.toLowerCase().startsWith('image/')) || null;
}

export function imageBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('无法读取粘贴的图片'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string' || !result.includes(',')) { reject(new Error('无法读取粘贴的图片')); return; }
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
}
