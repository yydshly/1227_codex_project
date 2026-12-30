"""Build only the public distribution, outside the working tree by default on the release server."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile,ZipInfo,ZIP_STORED,ZIP_DEFLATED
import sys
temp, out = map(Path, sys.argv[1:3])
label, version = sys.argv[3:5]
def pack(folder, name):
    src=temp/folder
    if not src.is_dir():return
    entries=sorted(f for f in src.rglob('*') if f.is_file())
    dest=out/(name+'.zip')
    test=temp/(name+'.zip')
    with ZipFile(test,'x') as z:
        for f in entries:
            rel=f.relative_to(src).as_posix()
            if f.is_symlink() or any(p in f.parts for p in ['node_modules','data','checks','.git']) or f.suffix in ('.sqlite','.zip','.map','.ts') or f.name=='.env':
                raise RuntimeError('not publishable '+rel)
            # Windows commonly reports 0666. Set POSIX metadata for Linux deployments.
            item=ZipInfo.from_file(f,rel)
            item.create_system=3
            item.external_attr=0o100644 << 16
            z.writestr(item,f.read_bytes(),compress_type=ZIP_STORED if f.suffix in ('.mp4','.webp','.mp3','.jpg','.woff2') else ZIP_DEFLATED)
    with ZipFile(test) as z:
        if any(i.external_attr >> 16 != 0o100644 for i in z.infolist()):raise RuntimeError('unsafe file permissions')
        if z.testzip() or not all(z.read(f.relative_to(src).as_posix())==f.read_bytes() for f in entries):raise RuntimeError('CRC/content mismatch')
    test.replace(dest)
    checksum=sha256(dest.read_bytes()).hexdigest()
    dest.with_suffix('.zip.sha256').write_text(checksum+'  '+dest.name+'\n',encoding='utf8')
    print('Verified',dest.name,len(entries),dest.stat().st_size)
pack('app',label)
pack('desktop','Wildbound-Windows-Transfer-'+version)
