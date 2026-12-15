#!/usr/bin/python3
import ctypes, errno, json, struct, subprocess, sys, re, os
from pathlib import Path

rename=ctypes.CDLL(None,use_errno=True).renamex_np

def handle(msg):
    if msg['action']=='ping':
        return {'ok':True}
    if msg['action']=='choose':
        p=subprocess.run(['/usr/bin/osascript','-e','activate','-e','POSIX path of (choose folder with prompt "选择素材归档文件夹")'],capture_output=True,text=True)
        if p.returncode:
            return {'cancel':True} if '-128' in p.stderr else {'error':'无法打开文件夹选择器'}
        return {'folder':str(Path(p.stdout.rstrip('\n')))}
    if msg['action']!='move':
        raise ValueError()
    src=Path(msg['file'])
    folder=Path(msg['folder'])
    if not src.is_absolute() or not folder.is_absolute() or src.is_symlink() or not src.is_file() or not re.fullmatch('素材暂存-[0-9a-f-]{36}',src.parent.name) or src.parent.is_symlink():
        return {'error':'暂存路径不符，文件保留在原位置'}
    if not folder.is_dir():
        return {'error':'目标文件夹不可用，请检查硬盘或权限'}
    for i in range(10000):
        dest=folder/(src.name if not i else f'{src.stem} ({i}){src.suffix}')
        if rename(os.fsencode(src),os.fsencode(dest),4):  # RENAME_EXCL
            if ctypes.get_errno()==errno.EEXIST: continue
            if os.path.lexists(dest): continue
            if subprocess.call(['/bin/mv','-n',src,dest],stderr=subprocess.DEVNULL): break
        if not src.exists():
            try: src.parent.rmdir()
            except OSError: pass
            return {'ok':True,'path':str(dest)}
    return {'error':'移动失败，请检查文件夹权限和剩余空间'}

while True:
    header=sys.stdin.buffer.read(4)
    if not header: break
    n=struct.unpack('=I',header)[0]
    if n>65536: break
    try:
        result=handle(json.loads(sys.stdin.buffer.read(n)))
    except Exception:
        result={'error':'请检查文件访问权限或暂存文件'}
    data=json.dumps(result).encode()
    sys.stdout.buffer.write(struct.pack('=I',len(data))+data)
    sys.stdout.buffer.flush()
