"""Package only reviewed game files. No uploads or credential discovery."""
from html import escape
import base64
import hashlib
import json
import re
import stat
import sys
import zipfile
from pathlib import Path, PurePosixPath
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'release'
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

WORLDS = {
    'savanna': ('非洲大迁徙', '角马带着幼崽和斑马群跑过夕照下的草原'),
    'tundra': ('冰雪远征', '驯鹿在北极熊的伏击下横穿薄冰'),
    'ocean': ('深蓝洄游', '座头鲸与伙伴在珊瑚礁之间穿越洋流'),
    'sky': ('天空之路', '鸟阵在云海和山峰间穿过上升气流'),
    'ancient': ('生命纪元', '三角龙带领队伍前往热泉中的冷水带'),
}
VERSION = json.loads((ROOT / 'package.json').read_text('utf-8'))['version']
FILE = '野渡.html'
WIN = 'Wildbound-Windows-x64.zip'
STEAM = 'Wildbound-Steam-Preview.zip'
MINIS = {'douyin': 'Wildbound-Douyin.zip', 'wechat': 'Wildbound-WeChat.zip'}
WEB, PRESS, SOURCE, COMPLETE = ['Wildbound-' + n + '.zip' for n in ('Web', 'Press', 'Source', 'Complete')]
KIT = {
    WIN: ('Windows x64', '完整解压，启动 Wildbound.exe'),
    WEB: ('Web / PWA', '可部署到静态站点，支持离线缓存'),
    MINIS['douyin']: ('抖音小游戏', '五章迁徙 · 竖屏工程'),
    MINIS['wechat']: ('微信小游戏', '五章迁徙 · 竖屏工程'),
    STEAM: ('SteamPipe 预览', '含 Windows 内容和预览配置'),
    PRESS: ('宣传素材', '有声实机、五章截图、预告与封面'),
    SOURCE: ('开发源码', '完整工程、测试、扩展与发行说明'),
    FILE: ('单文件离线版', '在支持 WebGL 2 的浏览器中打开'),
}

def require(cond, message):
    if not cond:
        raise ValueError(message)

def regular(path):
    path = Path(path)
    parts = path.relative_to(ROOT).parts
    curr = ROOT
    for part in parts:
        require(part not in ('', '.', '..'), 'Invalid path')
        curr = curr / part
        if not curr.exists():
            raise FileNotFoundError(curr)
        attrs = getattr(curr.lstat(), 'st_file_attributes', 0)
        require(not curr.is_symlink() and not (attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT), 'Linked path')
    require(path.is_file(), 'Missing source ' + str(path))
    return path

def read(path):
    return regular(path).read_bytes()

def put(path, data):
    if path.exists():
        regular(path)
    temp = path.with_name('.build-' + uuid4().hex)
    with temp.open('xb') as fh:
        fh.write(data)
    temp.replace(path)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def checksum(mapping):
    return ''.join(digest(data) + '  ' + rel + '\n' for rel, data in sorted(mapping.items())).encode()

def safe_name(rel):
    bits = PurePosixPath(rel).parts
    return (bool(bits) and not rel.startswith('/') and '..' not in bits and ':' not in rel
            and chr(92) not in rel and PurePosixPath(rel).as_posix() == rel)

def verify(path, expected):
    with zipfile.ZipFile(path) as z:
        members = [f.filename for f in z.infolist() if not f.is_dir()]
        require(all(safe_name(s) for s in z.namelist() if not s.endswith('/')), 'Archive path')
        require(sorted(members) == sorted(expected), 'Archive file list mismatch ' + path.name)
        require(z.testzip() is None, 'CRC error ' + path.name)
        for item, data in expected.items():
            require(z.read(item) == data, 'Archive content mismatch ' + item)
    print('Verified', path.name, len(members), 'files,', round(path.stat().st_size/1048576, 2), 'MiB')

def pack(name, mapping):
    final = OUT / name
    if final.exists():
        regular(final)
    temp = final.with_name('.build-' + uuid4().hex)
    with zipfile.ZipFile(temp, 'x') as z:
        for rel, data in sorted(mapping.items()):
            require(safe_name(rel), 'Invalid archive path')
            item = zipfile.ZipInfo(rel, date_time=(2026,12,27,0,0,0))
            item.external_attr = 0o100644 << 16
            item.compress_type = (zipfile.ZIP_STORED if rel.endswith(('.zip','.mp4','.webp','.mp3','.jpg','.png','.woff2'))
                                  else zipfile.ZIP_DEFLATED)
            z.writestr(item, data)
    temp.replace(final)
    verify(final, mapping)

def paths(directory, names):
    return {s: read(directory / s) for s in names}

def prefix(directory, mapping):
    return {directory + '/' + rel: val for rel, val in mapping.items()}

def checked_tree(folder, allowed):
    require(folder.is_dir() and not folder.is_symlink(), str(folder))
    names = {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}
    require(names == set(allowed), 'Unexpected or missing files in ' + str(folder))
    return paths(folder, allowed)

SOUND_FILES = ['audio/'+k+'.mp3' for k in [
    *WORLDS, *('walk-'+key for key in WORLDS), 'starlight', 'theme', 'hooves',
    'stalk','ford','nest','return','fieldcalls','narrator']]

def public_files():
    files = ['art/app-192.png','art/app-512.png','art/mark.svg','manifest.webmanifest','third-party.txt']
    files += ['art/'+k+'.webp' for k in WORLDS]
    files += [*SOUND_FILES,'audio/crossing.mp3','audio/shallows.mp3']
    files += ['fonts/'+s for s in ('brush.woff2','cinzel.woff2','display.woff2','cinzel.txt','ma-shan-zheng.txt','noto-serif-sc.txt')]
    return checked_tree(ROOT / 'public', files)

def source():
    names = ['package.json','package-lock.json','index.html','tsconfig.json','vite.config.ts',
             'requirements.txt','.prettierrc.json','.gitignore','README.md','design/README.md',
             'episodes/Wildbound/film.js','episodes/Wildbound/README.md']
    names += ['design/'+k+'.txt' for k in WORLDS]
    names += ['docs/'+s+'.md' for s in ('商店文案','游玩指南','发行手册','扩展说明','验证记录')]
    names += ['platforms/windows/'+s for s in ('wildbound.ico','App.cs','app.manifest')]
    names += ['scripts/'+s for s in (
        'delivery.html','guide.html','delivery-test.py','crossing-test.py','atlas-test.py','package.py','balance.ts','artreview.py','benchmark.py','browser.py',
        'fonts.py','icons.py','mini-test.py','mini.mjs','offline.mjs','playthrough.py','realtime.py','family-demo.py','action-demo.py','free-play.py','free-check.py','pride-play.py','spoken.py',
        'reproduce.ps1','scene.py','service.mjs','showcase.py','steam.mjs','suite.py','touch.py','trailer.py','windows.ps1')]
    names += ['scripts/web-release.mjs','scripts/web-check.py','scripts/web-zip.py']
    names += ['site/'+s for s in ('client/index.html','client/field.css','client/field.js','play-worker.js','legacy-sw.js',
             'server.mjs','db.mjs','feedback.mjs','notes.json','README.md','Dockerfile','compose.yaml','.env.example','.dockerignore','Caddyfile','start.cmd')]
    for sub in ('src', 'tests', 'platforms/mini'):
        for f in (ROOT/sub).rglob('*'):
            if f.is_file():
                rel = f.relative_to(ROOT).as_posix()
                require(re.fullmatch(r'[a-zA-Z0-9_./-]+\.(ts|css)',rel) and
                        not any(s.startswith('.') for s in PurePosixPath(rel).parts), 'Review source tree')
                names.append(rel)
    return {**paths(ROOT, names), **prefix('public', public_files())}

def landing(compact=False):
    template = read(ROOT / 'scripts/delivery.html').decode()
    icon = base64.b64encode(read(ROOT / 'public/art/mark.svg')).decode('ascii')
    gallery, links = [], []
    for index, (k, (title, alt)) in enumerate(WORLDS.items(), 1):
        gallery.append(f'<button data-title="{title}"><img src="./press/game-{k}.jpg" alt="{alt}">'
                       f'<b><em>{index:02d}</em>{title}</b></button>')
    for file, (title, subtitle) in KIT.items():
        if file == PRESS and compact:
            links.append('<a class="download" href="./press/Wildbound.mp4" download>'
                         '<div><b>实机预告</b><small>封面和截图也可在 press 目录中查看</small></div>'
                         '<span>MP4 ↓</span></a>')
            continue
        size = (OUT / file).stat().st_size / 1048576
        links.append(f'<a class="download" href="./{file}" download><div><b>{title}</b><small>'
                     f'{subtitle}</small></div><span>{size:.1f} MiB ↓</span></a>')
    values = {'VERSION': VERSION, 'ICON': icon, 'KITS': '\n'.join(links), 'GALLERY': '\n'.join(gallery),
              'COMPLETE': ('<a href="./游玩指南.html">游玩指南</a>' if compact else
                           f'<a href="./{COMPLETE}" download>整套下载 ↓</a>')}
    for key, value in values.items():
        template = template.replace('@@'+key+'@@',value)
    require('@@' not in template, 'Incomplete delivery page')
    return template.encode('utf-8')

def player_guide():
    # Render only the small set of blocks used by the human-readable guide.
    text = read(ROOT/'docs/游玩指南.md').decode('utf-8-sig').replace('\r\n', '\n')
    def inline(s):
        clean = escape(s)
        clean = re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',clean)
        return re.sub(r'`([^`]+)`',r'<code>\1</code>',clean)
    article = []
    for block in text.strip().split('\n\n'):
        if block.startswith('## '):
            article.append('<h2>'+inline(block[3:])+'</h2>')
        elif block.startswith('# '):
            article.append('<h1>'+inline(block[2:])+'</h1><a href="#controls">键盘与触控速查 ↓</a>')
        elif block.startswith('|'):
            rows = block.splitlines()[2:]
            if block.startswith('| 什么时候'):
                article.append('<ol class="story">')
                for row in rows:
                    stage, effects = [inline(s.strip()) for s in row.strip('|').split('|')]
                    article.append(f'<li><strong>{stage}</strong>　{effects}</li>')
                article.append('</ol><a href="./press/share.jpg"><img src="./press/share.jpg" alt="长牙落后时的抉择"></a>')
                continue
            require(len(rows)==len(WORLDS), 'Review chapter table')
            for key, row in zip(WORLDS, rows):
                title, elder, home, advice = [inline(s.strip()) for s in row.strip('|').split('|')]
                require(title==WORLDS[key][0], 'Review guide chapter order')
                src = './press/game-'+key+'.jpg'
                article.append(f'<section><a href="{src}"><img src="{src}" alt="{title}实机画面"></a>'
                               f'<div><h3>{title} <span>{home}</span></h3><strong>{elder}</strong><p>{advice}</p></div></section>')
        elif block.startswith(('1. ', '- ')):
            tag = 'ol' if block.startswith('1.') else 'ul'
            items = [inline(v.split(' ',1)[1]) for v in block.splitlines()]
            article.append('<'+tag+'><li>'+'</li><li>'.join(items)+'</li></'+tag+'>')
        else:
            article.append('<p>'+inline(block)+'</p>')
    first_section = next(i for i, block in enumerate(article) if block.startswith('<h2>'))
    guide = read(ROOT/'scripts/guide.html').decode()
    guide = guide.replace('@@INTRO@@', '\n'.join(article[:first_section]))
    guide = guide.replace('@@ARTICLE@@', '\n'.join(article[first_section:]))
    require('@@' not in guide, 'Incomplete player guide')
    return guide.encode()


def make():
    require(OUT.is_dir() and not OUT.is_symlink(), 'No release output')
    offline = read(OUT / FILE)
    require(b'WILD_ASSETS=' in offline and len(offline)>5000000, 'Rebuild the single file')
    web = ROOT / 'dist'
    bundles = [p.relative_to(web).as_posix() for p in (web/'assets').glob('index-*')]
    require(len(bundles)==2 and {Path(v).suffix for v in bundles}=={'.js','.css'}, 'Unexpected bundle list')
    shared = public_files()
    built = checked_tree(web, [*shared, *bundles, 'index.html','sw.js'])
    require(all(built[k]==data for k,data in shared.items()), 'Rebuild the web files')
    require(all(k.encode() in built['index.html'] for k in bundles), 'Stale bundle references')
    win_folder = OUT / 'windows'
    win_only = ['Wildbound.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll',
                'WebView2Loader.dll','WebView2-LICENSE.txt']
    win = checked_tree(win_folder,win_only + ['content/'+s for s in built])
    require(all(win['content/'+k] == v for k,v in built.items()), 'Rebuild the Windows content')
    verify(regular(OUT/WIN), prefix('windows',win))
    steam = checked_tree(OUT/'steam',['app_build_preview.vdf','depot-files.txt'])
    require(sorted(steam['depot-files.txt'].decode().splitlines()) == sorted(win),'Depot out of date')
    require(b'"Preview" "1"' in steam['app_build_preview.vdf'], 'Steam preview flag missing')
    pack(STEAM, {**prefix('windows',win), **prefix('steam',steam)})
    pack(WEB, built)
    for sub, out in MINIS.items():
        mini = checked_tree(OUT/sub,['brush.ttf','game.js','game.json','project.config.json',
                            'font-license.txt','engine-license.txt',*SOUND_FILES,
                            *['art/'+k+'.jpg' for k in WORLDS]])
        require(json.loads(mini['project.config.json'])['compileType']=='game', 'Invalid mini game')
        require(json.loads(mini['game.json'])['deviceOrientation']=='portrait', 'Mini layout')
        pack(out, mini)
    press = checked_tree(OUT/'press',['main.png','header.png','small.png','vertical.png',
                          'flock.jpg','moss.jpg','newden.jpg',
                          'nurse.jpg','solo.jpg','return.jpg','echo.jpg','storm.jpg','stampede.jpg',
                          'atlas-world.jpg','atlas-flank.jpg','atlas-river.jpg',
                          'cross-croc.jpg','cross-bank.jpg','cross-calf.jpg','Crossing.mp4',
                          'delta-crest.jpg','delta-guard.jpg','delta-gorge.jpg','feather-watch.jpg','feather-returned.jpg','feather-eight-family.jpg','road-calf.jpg','road-voice.jpg','road-hunt.jpg','lineage.jpg','drive.jpg','escort.jpg','calf.jpg','ford.jpg','fireline.jpg','Pride.mp4','lion.jpg','stalk.jpg','meal.jpg','trial.jpg','Savanna.mp4','opening.jpg','water.jpg','portrait.jpg','second.jpg','Wildbound.mp4','Family.mp4','Action.mp4','attack.jpg','gather.jpg','jump.jpg','defend.jpg','arrival.jpg','share.jpg','danger.jpg','memory.jpg', *['game-'+k+'.jpg' for k in WORLDS]])
    for movie in ('Crossing.mp4','Pride.mp4','Savanna.mp4','Wildbound.mp4','Family.mp4','Action.mp4'):
        require(b'ftyp' in press[movie][:16], 'Missing press video ' + movie)
    media = prefix('press',press)
    copy = read(ROOT/'docs/商店文案.md')
    pack(PRESS, {**media, '商店文案.md':copy})
    pack(SOURCE, source())
    put(OUT/'index.html', landing())
    # The aggregate contains raw press files once. Its own landing page links to them directly.
    aggregate = paths(OUT, [name for name in KIT if name!=PRESS])
    guide = player_guide()
    put(OUT/'游玩指南.html',guide)
    aggregate.update({**media, '商店文案.md':copy,'游玩指南.html':guide, 'index.html':landing(True)})
    aggregate['SHA256SUMS.txt'] = checksum(aggregate)
    pack(COMPLETE, aggregate)
    listing = {**paths(OUT,[*KIT,COMPLETE,'index.html','游玩指南.html']),**media}
    put(OUT/'SHA256SUMS.txt', checksum(listing))
    print('Checksums ready for',len(listing),'release files')

if __name__ == '__main__':
    make()
