"""Exercise all chapters and modes through the normal browser entry points."""
from pathlib import Path
import subprocess,sys
Path('checks').mkdir(exist_ok=True)
targets=[
  ['savanna','1280','800','quick'],
  ['tundra','390','844','quick'],
  ['ocean','1280','800','journey'],
  ['sky','1366','768','wild'],
  ['ancient','1280','800','quick'],
]
with Path('checks/journeys.log').open('w',encoding='utf-8') as log:
    for spec in targets:
        result=subprocess.run([sys.executable,'scripts/playthrough.py',*spec],text=True,encoding='utf8',capture_output=True)
        log.write(result.stdout+'\n'+result.stderr+'\n')
        log.flush()
        print(' '.join(spec),'PASS' if not result.returncode else 'FAIL',result.stdout.strip().splitlines()[-1:],flush=True)
        if result.returncode:
            print(result.stderr[-1400:])
            raise SystemExit(result.returncode)
