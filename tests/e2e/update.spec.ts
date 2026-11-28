import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

test('更新を通知し、新しいキャッシュを有効化して冒険状態を維持する',async({page})=>{
  test.skip(Boolean(process.env.FUJITETSU_TEST_URL),'2つの配信バージョンを切り替えるローカルテストです。')
  const base=resolve('dist')
  const files=await readdir(base,{recursive:true,withFileTypes:true})
  const bodies=new Map<string,Buffer>()
  for (const file of files) {
    if (!file.isFile()) continue
    const path=resolve(file.parentPath,file.name)
    bodies.set(path.slice(base.length),await readFile(path))
  }
  let release=0
  const types:Record<string,string> = {html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',
    svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}
  const sw=bodies.get('/sw.js')!.toString()
  const version=sw.match(/const key = prefix \+ '([a-f0-9]+)'/)![1]
  const nextVersion='d0000000000d5555'
  const server=createServer((req,res)=>{
    const url=new URL(req.url??'/','http://127.0.0.1')
    const path=url.pathname==='/'?'/index.html':url.pathname
    const body=bodies.get(path)
    if (!body) {res.statusCode=404;res.end();return}
    res.setHeader('content-type',types[path.split('.').at(-1)!]??'application/octet-stream')
    res.setHeader('cache-control','no-store')
    res.setHeader('vary','Origin')
    res.end(path==='/sw.js'&&release ? sw.replace(version,nextVersion) : body)
  })
  await new Promise<void>((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',()=>resolve())
  })
  try {
    const bound=server.address()
    if (!bound||typeof bound==='string') throw new Error('Test server failed to bind.')
    await page.goto(`http://127.0.0.1:${bound.port}/`)
    await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),{timeout:20_000}).toBe(true)
    await page.getByRole('button',{name:'相鉄線で しゅっぱつ！',exact:true}).click()
    await page.getByRole('button',{name:'サイコロを ふる',exact:true}).click()
    const dice=page.locator('.roll-result strong')
    const recorded=await dice.innerText()
    expect(await page.evaluate(()=>caches.keys())).toContain(`fujitetsu-shell-${version}`)
    release=1
    await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration?.update()})
    await expect(page.getByText('新しいバージョンが使えます。')).toBeVisible()
    await Promise.all([
      page.waitForEvent('framenavigated',{predicate:frame=>frame===page.mainFrame()}),
      page.getByRole('button',{name:'更新する',exact:true}).click(),
    ])
    await expect(dice).toHaveText(recorded)
    await expect.poll(()=>page.evaluate(async()=>(await caches.keys()).filter(key=>key.startsWith('fujitetsu-shell-'))))
      .toEqual([`fujitetsu-shell-${nextVersion}`])
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
