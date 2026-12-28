import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Stamp the shell and the public release descriptor together. Only Vite's
// generated assets and the explicit shell files are eligible for offline use.
export async function stamp(dir, build = Date.now()) {
  const path = (name) => resolve(dir, name)
  const html = await readFile(path('index.html'), 'utf8')
  if (html.includes('name="refresh-build"')) throw Error('Build the site before stamping it.')
  const assets = await readdir(path('assets'))
  if (!assets.some(name => name.endsWith('.js')) ||
      !assets.every(name => /^[\w-][\w.-]*\.(js|css|woff2|svg)$/.test(name))) {
    throw Error('Check the app asset list before publishing this release.')
  }
  const marker = `<meta name="refresh-build" content="${build}">\n    <script defer src="./updates.js?build=${build}"></script>`
  await writeFile(path('index.html'),html.replace('</head>',`  ${marker}\n  </head>`))
  const files = {}
  for (const name of [
    'index.html', 'updates.js', 'manifest.webmanifest', 'spark.svg', 'touch-icon.png',
    ...assets.map(name => 'assets/'+name),
  ]) {
    let bytes = await readFile(path(name))
    if (/\.(js|html|css|svg|webmanifest)$/.test(name)) {
      bytes = Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n'))
      await writeFile(path(name),bytes)
    }
    files[name] = createHash('sha256').update(bytes).digest('hex')
  }
  await writeFile(path('release.json'),JSON.stringify({build,files},null,2)+'\n')
  console.log('Stamped release',build)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await stamp('dist')
