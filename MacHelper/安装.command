#!/bin/zsh
set -eu
cd "${0:A:h}"
/usr/bin/clang -fobjc-arc -O2 -framework Cocoa picker.m -o picker
/usr/bin/python3 - <<'PY'
from pathlib import Path
import hashlib,json,shutil
ext=(Path.cwd().parent/'ImageFolders').resolve()
assert (ext/'manifest.json').is_file()
eid=hashlib.sha256(str(ext).encode()).hexdigest()[:32].translate(str.maketrans('0123456789abcdef','abcdefghijklmnop'))
base=Path.home()/'Library/Application Support'
for suffix,file in [('', 'helper.py'),('_picker','picker')]:
    name='local.imagefolders'+suffix
    host=base/'ImageFolders'/file
    config=base/'Google/Chrome/NativeMessagingHosts'/(name+'.json')
    for path in (host,config): path.parent.mkdir(parents=True,exist_ok=True)
    temp=host.with_suffix('.new')
    shutil.copyfile(file,temp)
    temp.chmod(0o700)
    temp.replace(host)
    config.write_text(json.dumps(dict(name=name,description='ImageFolders',path=str(host),
        type='stdio',allowed_origins=['chrome-extension://'+eid+'/'])))
print('已安装。请在 Chrome 加载或刷新以下目录的扩展',ext,eid)
PY
