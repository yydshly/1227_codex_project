"""Record the running WebGL scene and compose the project's own sound mix in FFmpeg."""
from datetime import datetime
from pathlib import Path
import sys,subprocess,shutil,json
from playwright.sync_api import sync_playwright
root=Path('episodes/Wildbound')
render='--render' in sys.argv
tag=datetime.now().strftime('%Y%m%d-%H%M%S-%f')
run=root/('renders' if render else 'raw')/tag
run.mkdir(parents=True)
shutil.copy2(root/'film.js',run/'film.js')
print(run,flush=True)
quality=['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n']
chosen=[int(v) for v in sys.argv[1:] if v.isdigit()]
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1280,'height':720},device_scale_factor=1)
    issues=[]
    pg.on('pageerror',lambda e:issues.append(str(e)[:300]))
    pg.on('console',lambda m:issues.append(m.text[:300]) if m.type=='error' else None)
    pg.route_web_socket('**/*',lambda ws:ws.on_message(lambda _data:None))
    pg.goto('http://127.0.0.1:5192/')
    pg.wait_for_selector('.home')
    cuts=pg.evaluate("""async()=>{await import('/episodes/Wildbound/film.js');await document.fonts.ready;return window.cuts}""")
    assert abs(sum(cuts)-30)<.00001
    meta={'width':1280,'height':720,'fps':24,'shots':cuts}
    (run/'episode.json').write_text(json.dumps(meta,indent=2))
    for i in chosen or range(len(cuts)):
        frame_count=int(cuts[i]*24)
        take=run/f'cut-{i}.mp4'
        info=pg.evaluate('i=>openShot(i)',i)
        print('Shot',i,info,flush=True)
        if render:
            proc=subprocess.Popen([*quality,'-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-','-an','-c:v','libx264','-crf','16','-threads','4','-preset','fast','-pix_fmt','yuv420p',str(take)],stdin=subprocess.PIPE)
        keyframes=[0,frame_count//2,frame_count-1]
        for frame in range(frame_count) if render else keyframes:
            state=pg.evaluate('f=>renderFrame(f)',frame)
            assert state[0]=='running' and not issues,(state,issues)
            if frame==0:pg.evaluate('document.fonts.ready')
            data=pg.screenshot(type='jpeg',quality=96)
            if frame in keyframes:(run/f'{i}-{keyframes.index(frame)}.jpg').write_bytes(data)
            if render:proc.stdin.write(data)
        if render:
            proc.stdin.close()
            assert proc.wait()==0
    b.close()
if not render or chosen:sys.exit(0)
(run/'takes.txt').write_text(''.join("file 'cut-%d.mp4'\n"%i for i in range(len(cuts))))
subprocess.run([*quality,'-f','concat','-safe','0','-i',str(run/'takes.txt'),'-c','copy',str(run/'picture.mp4')],check=True)
# Original in-game music, location beds and hoof sounds. Fades match scene changes.
beds=[('theme',0,30,.89,14.3),('savanna',0,10.18,.68,0),('hooves',0,14.45,.72,0),
      ('tundra',9.85,4.8,.82,1),('ocean',14.36,5.8,.9,0),('sky',19.86,5.32,.75,1),
      ('ancient',24.87,5.13,.94,3),('hooves',25,5,.62,1)]
cmd=[*quality]
streams=[]
for idx,(src,at,duration,gain,offset) in enumerate(beds):
    cmd+=['-stream_loop','-1','-ss',str(offset),'-t',str(duration),'-i','public/audio/'+src+'.mp3']
    end=1.46 if src=='theme' else min(duration*.18,.52)
    delay=round(at*1000)
    streams.append('[%d:a]aresample=48000,volume=%f,afade=t=in:st=0:d=0.32,afade=t=out:st=%f:d=%f,adelay=%d:all=1[a%d]'%(idx,gain,duration-end,end,delay,idx))
streams.append(''.join(f'[a{i}]' for i in range(len(beds)))+'amix=inputs=%d:normalize=0,alimiter=limit=0.82,atrim=end=30[mix]'%len(beds))
subprocess.run([*cmd,'-filter_complex',';'.join(streams),'-map','[mix]','-ac','2','-c:a','pcm_s16le',str(run/'mix.wav')],check=True)
mp4=run/'Wildbound.mp4'
subprocess.run([*quality,'-i',str(run/'picture.mp4'),'-i',str(run/'mix.wav'),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-t','30','-movflags','+faststart',str(mp4)],check=True)
print('Movie',mp4,flush=True)
