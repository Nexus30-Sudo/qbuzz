/**
 * Writes the OpenAPI document, or with --check fails when the committed file is stale.
 * Usage: node dist/scripts/generate-openapi.js <output.json> [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildOpenApiDocument } from '../openapi.js';

const [, , target, flag] = process.argv;
if (target === undefined) {
  console.error('Usage: generate-openapi <output.json> [--check]');
  process.exit(2);
}

const packageJson = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { version: string };
const document = `${JSON.stringify(buildOpenApiDocument({ version: packageJson.version }), null, 2)}\n`;
const outputPath = resolve(process.cwd(), target);

if (flag === '--check') {
  let current = '';
  try {
    current = readFileSync(outputPath, 'utf8');
  } catch {
    // Missing file counts as stale.
  }
  if (current !== document) {
    console.error(
      `${outputPath} is out of date. Run "pnpm openapi:generate" and commit the result.`,
    );
    process.exit(1);
  }
  console.log('OpenAPI document is up to date.');
} else {
  writeFileSync(outputPath, document);
  console.log(`Wrote ${outputPath}`);
}
