// Stops a deploy while the public pages still lack a contact address.
import { readdirSync, readFileSync } from 'node:fs';

const unfinished = readdirSync('web').filter((f) => readFileSync(`web/${f}`, 'utf8').includes('CONTACT_EMAIL'));
if (unfinished.length) {
  console.error(`Replace CONTACT_EMAIL with your support address in: ${unfinished.map((f) => `web/${f}`).join(', ')}`);
  process.exit(1);
}
