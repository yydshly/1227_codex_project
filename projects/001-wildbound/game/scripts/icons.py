# Export our vector hoof mark as platform icons, using the same browser rasterizer as the UI.
from playwright.sync_api import sync_playwright
from pathlib import Path
from struct import pack
from io import BytesIO
with sync_playwright() as p:
    b=p.chromium.launch()
    page=b.new_page()
    page.set_content('<style>body{margin:0;background:#34211a}svg{width:100%;height:100%}</style>'+Path('public/art/mark.svg').read_text('utf8'))
    icons=[]
    for size in [16,32,48,64,128,192,256,512]:
        page.set_viewport_size(dict(width=size,height=size))
        png=page.screenshot()
        if size in (192,512):Path('public/art/app-'+str(size)+'.png').write_bytes(png)
        if size<=256:icons.append((size%256,png))
    b.close()
    index=pack('<HHH',0,1,len(icons));offset=6+16*len(icons)
    for n,buf in icons:
        index+=pack('<BBBBHHII',n,n,0,0,1,32,len(buf),offset);offset+=len(buf)
    Path('platforms/windows/wildbound.ico').write_bytes(index+b''.join(buf for n,buf in icons))
