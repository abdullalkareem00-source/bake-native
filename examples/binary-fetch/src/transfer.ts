const fixture = Uint8Array.of(17, 0, 255, 128, 10, 195, 40, 0, 99);
const sample = fixture.subarray(1, 8);

function readFile(file: File) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

export async function transfer(address: string) {
  const server =
    address.trim() || (import.meta.env.BAKE_TARGET === 'android' ? 'http://10.0.2.2:8792' : 'http://127.0.0.1:8792');
  const file = new File([sample], 'sample.bin', { type: 'application/octet-stream' });
  const form = new FormData();
  form.append('label', '파일');
  form.append('images', file);
  form.append('images', new Blob(['hello'], { type: 'text/plain' }), 'note.txt');
  const upload = await fetch(server + '/upload', { method: 'POST', body: form });
  if (!upload.ok || (await upload.text()) !== '2 files') throw new Error('Invalid upload');

  const buffer = await readFile(file);
  for (const body of [sample, buffer, new Blob([buffer], { type: file.type })]) {
    const response = await fetch(server + '/echo', { method: 'POST', body });
    const blob = await response.blob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (
      !response.ok ||
      blob.type !== file.type ||
      bytes.length !== sample.length ||
      !sample.every((v, i) => bytes[i] === v)
    ) {
      throw new Error('Echo mismatch');
    }
  }
  return '2 files uploaded · 3 exact echoes';
}
