import { build } from 'esbuild'
import fs from 'node:fs'
const web = process.argv.includes('--web')
const script = await build({
  entryPoints: ['src/game.js'],
  bundle: true,
  define: { ONLINE: String(web) },
  minify: true,
  write: false,
  target: 'es2021',
  legalComments: 'inline',
})
const text = (file) => fs.readFileSync(file, 'utf-8')
function font(name, dir, file) {
  const data = fs
    .readFileSync('node_modules/@fontsource/' + dir + '/files/' + dir + '-latin-' + file + '.woff2')
    .toString('base64')
  return `@font-face{font-family:${name};src:url(data:font/woff2;base64,${data}) format("woff2");font-display:block}`
}
let styles =
  font('Anton', 'anton', '400-normal') +
  font('Barlow', 'barlow-condensed', '700-normal') +
  text('src/style.css')
let licenses = ['three', '@fontsource/anton', '@fontsource/barlow-condensed']
  .map((pkg) => {
    let folder = 'node_modules/' + pkg + '/'
    return text(folder + fs.readdirSync(folder).find((f) => /^licen[cs]e/i.test(f)))
  })
  .join('\n')
let page = text('src/index.html')
if (web) {
  fs.rmSync('dist', { recursive: true, force: true })
  fs.mkdirSync('dist')
  for (const f of ['cover.jpg', 'cash.svg', '_headers']) fs.copyFileSync('online/' + f, 'dist/' + f)
  for (const [f, target] of [
    ['anton/files/anton-latin-400-normal', 'display'],
    ['barlow-condensed/files/barlow-condensed-latin-700-normal', 'labels'],
  ])
    fs.copyFileSync('node_modules/@fontsource/' + f + '.woff2', 'dist/' + target + '.woff2')
  styles += text('online/choice.css')
  page = page
    .replace('</head>', text('online/head.html') + '</head>')
    .replace('<nav hidden>', '<nav hidden>' + text('online/choice.html'))
}
fs.writeFileSync(
  web ? 'dist/index.html' : 'Wrecking Cash.html',
  page
    .replace('/*CSS*/', () => styles)
    .replace('/*JS*/', () => script.outputFiles[0].text.replaceAll('</script', '<\\/script')) +
    '\n<!--\n' +
    licenses.replaceAll('--', '- -') +
    '-->',
)
