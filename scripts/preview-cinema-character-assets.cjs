const fs = require('node:fs/promises')
const path = require('node:path')
const http = require('node:http')

async function main() {
  const { chromium } = require(process.env.CINEMIND_PLAYWRIGHT_PATH || 'playwright')
  const output = path.resolve('.impeccable/review/characters')
  await fs.mkdir(output, { recursive: true })
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#20252e;color:white;font:16px sans-serif}#grid{display:grid;grid-template-columns:repeat(4,1fr)}section{text-align:center}canvas{display:block;width:100%}h2{font-size:16px}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script></head><body><div id="grid"></div><script type="module">
  import * as THREE from 'three'; import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
  const names=['male','female','male_vip','female_vip']; window.results=[];
  for(const angle of [0,Math.PI/2]) for(const name of names){
    const section=document.createElement('section');section.innerHTML='<h2>'+name+' / '+(angle?'side':'front')+'</h2>';document.querySelector('#grid').append(section);
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(350,410);renderer.setPixelRatio(1);renderer.toneMapping=THREE.ACESFilmicToneMapping; section.append(renderer.domElement);
    const scene=new THREE.Scene();scene.background=new THREE.Color('#20252e');scene.add(new THREE.HemisphereLight('#ffffff','#657080',3));const light=new THREE.DirectionalLight('#fff1db',3);light.position.set(3,5,5);scene.add(light);
    const gltf=await new GLTFLoader().loadAsync('/public/3d/'+name+'_3d.optimized.glb'); const box=new THREE.Box3().setFromObject(gltf.scene);const size=box.getSize(new THREE.Vector3());const center=box.getCenter(new THREE.Vector3());gltf.scene.position.sub(center); const group=new THREE.Group();group.add(gltf.scene);group.rotation.y=angle;scene.add(group);
    const camera=new THREE.PerspectiveCamera(32,350/410,.01,100);camera.position.set(0,size.y*.02,size.y*2.0);camera.lookAt(0,0,0);renderer.render(scene,camera); window.results.push({name,size:size.toArray(),min:box.min.toArray(),max:box.max.toArray()});
  } window.done=true;
  </script></body></html>`
  const root = path.resolve('.')
  const server = http.createServer(async (req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html'); res.end(html); return }
    const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]))
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return }
    try { const data = await fs.readFile(file); res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : 'application/octet-stream'); res.end(data) } catch { res.writeHead(404).end() }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  let browser
  try {
    browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader'],...(process.env.CINEMIND_CHROMIUM_PATH ? {executablePath:process.env.CINEMIND_CHROMIUM_PATH} : {})})
    const page=await browser.newPage({viewport:{width:1400,height:940},deviceScaleFactor:1});page.on('pageerror',console.error)
    await page.goto('http://127.0.0.1:'+server.address().port)
    await page.waitForFunction(()=>window.done,{},{timeout:60000})
    const sharp = require('sharp')
    await fs.mkdir(path.resolve('public/3d/portraits'), { recursive: true })
    for (const [index, name] of ['male','female','male_vip','female_vip'].entries()) {
      const png = await page.locator('canvas').nth(index).screenshot()
      await sharp(png).resize(175,205).webp({quality:85}).toFile(path.resolve('public/3d/portraits',name+'.webp'))
    }
    await page.screenshot({path:path.join(output,'assets.png'),fullPage:true});console.log(await page.evaluate(()=>window.results));console.log(output)
  } finally {await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
