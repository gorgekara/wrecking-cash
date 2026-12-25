import http from 'node:http'
import fs from 'node:fs'
const port = Number(process.env.PORT || 41739)
http
  .createServer((req, res) => {
    if (req.url.split('?')[0] !== '/') {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    fs.createReadStream(new URL('./Wrecking%20Cash.html', import.meta.url)).pipe(res)
  })
  .listen(port, '127.0.0.1', () => console.log('Wrecking Cash on http://127.0.0.1:' + port + '/'))
