import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { findSlipDetails } from '../src/finance.js';

const exec = promisify(execFile);
const options = { timeout: 8000, maxBuffer: 400000, encoding: 'utf8' };
const invalid = message => Object.assign(new Error(message), { status: 400 });

export async function readBill({ data }) {
  if (typeof data !== 'string' || data.length > 3700000 || !/^[A-Za-z0-9+/=]+$/.test(data)) throw invalid('Escolha um PDF ou foto de até 2,7 MB.');
  const blob = Buffer.from(data, 'base64');
  const pdf = blob.subarray(0, 4).toString() === '%PDF';
  const png = blob.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = blob[0] === 255 && blob[1] === 216;
  if (!pdf && !png && !jpeg) throw invalid('Formato não reconhecido. Envie um PDF, PNG ou JPG.');
  const dir = await mkdtemp(resolve(tmpdir(), 'sem-aperto-boleto-'));
  const file = resolve(dir, pdf ? 'boleto.pdf' : png ? 'boleto.png' : 'boleto.jpg');
  try {
    await writeFile(file, blob, { mode: 0o600 });
    let text;
    if (pdf) {
      text = (await exec('pdftotext', ['-f', '1', '-l', '1', '-layout', file, '-'], options)).stdout;
      if (text.trim().length < 20) {
        const page = resolve(dir, 'pagina');
        await exec('pdftoppm', ['-f', '1', '-l', '1', '-scale-to', '1800', '-singlefile', '-png', file, page], options);
        text = (await exec('tesseract', [`${page}.png`, 'stdout', '--psm', '6'], options)).stdout;
      }
    } else text = (await exec('tesseract', [file, 'stdout', '--psm', '6'], options)).stdout;
    return findSlipDetails(text);
  } catch { throw invalid('Não foi possível ler o boleto. Cole a linha digitável ou preencha os dados.'); }
  finally { await rm(dir, { force: true, recursive: true }); }
}
