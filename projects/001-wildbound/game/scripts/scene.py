from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
def scenes(name, world, at, width=1280,height=720):
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=b.new_page(viewport={'width':width,'height':height})
        page.on('pageerror',lambda msg:print('error',msg))
        page.on('console',lambda msg:print(msg.text[:2000]) if msg.type in ('error','warning') else None)
        page.goto('http://127.0.0.1:5192/')
        page.evaluate("""async ({world,width,height})=>{
          const [{Panorama},{Run},{load},{WebGLRenderer},{realm},{pilot}]=await Promise.all(['/src/view/panorama.ts','/src/core/run.ts','/src/platform/save.ts','/node_modules/.vite/deps/three.js','/src/data/index.ts','/tests/driver.ts'].map(v=>import(v)))
          const r=window.r=new Run({world, mode:'journey',seed:11,starter:realm(world).animals[0].id,lineage:1})
          const canvas=document.querySelector('#world')
          document.querySelector('#screen').style.display='none';canvas.style.display='block'
          window.pano=new Panorama(new WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true}),r,load())
          pano.resize(width,height,1)
          window.draw=dest=>{
            while(r.s<dest&&r.state==='running'){
              const cmd=pilot(r)
              for(let i=0;i<8;i++)r.step(.025,cmd)
              if(r.state==='choosing')r.choose(r.choices[0])
            }
            pano.span=Math.sqrt(Math.max(0,r.group.length-4));pano.camX=r.x*.57
            pano.frame()
            return [r.s,r.group.length,pano.render.info.render.calls,pano.render.info.render.triangles]
          }
        }""",dict(world=world,width=width,height=height))
        for s in at:
            print(page.evaluate('s=>draw(s)',s))
            page.screenshot(path='checks/'+name+'-'+str(s)+'.jpg',quality=91)
        b.close()
if __name__=='__main__':scenes(sys.argv[1],sys.argv[2],[int(i) for i in sys.argv[3:]])
