#!/usr/bin/python3
import ctypes, errno, json, struct, subprocess, sys, re, os, tempfile
from contextlib import suppress
from pathlib import Path

rename=ctypes.CDLL(None,use_errno=True).renamex_np

def handle(msg):
    if msg['action']=='ping': return {'ok':True}
    folder=Path(msg['folder'])
    if not folder.is_absolute(): raise ValueError()
    if msg['action']=='check':
        with tempfile.NamedTemporaryFile(dir=folder) as probe:
            probe.write(b'1')
        return {'ok':True}
    if msg['action']!='move': raise ValueError()
    src=Path(msg['file'])
    legacy=re.fullmatch('素材暂存-[0-9a-f-]{36}',src.parent.name)
    name=src.name if legacy else re.sub(r'^DW-[0-9a-f-]{36}-','',src.name)
    if (not legacy and name==src.name) or name in ('','.','..') or not src.is_absolute() or src.is_symlink() or src.parent.is_symlink():
        return {'error':'下载路径不符'}
    if not src.exists(): return {'missing':True}
    if not src.is_file(): return {'error':'无法读取下载文件'}
    base=folder/name
    for i in range(10000):
        dest=base if not i else base.with_name(f'{base.stem} ({i}){base.suffix}')
        if rename(os.fsencode(src),os.fsencode(dest),4):  # RENAME_EXCL
            if ctypes.get_errno()==errno.EEXIST: continue
            if ctypes.get_errno()!=errno.EXDEV: break
            if subprocess.call(['/bin/mv','-n',src,dest],stderr=subprocess.DEVNULL): break
            if src.exists(): continue
        if legacy:
            with suppress(OSError): src.parent.rmdir()
        return {'ok':True,'path':str(dest)}
    return {'error':'移动失败，请检查文件夹权限和剩余空间'}

while True:
    header=sys.stdin.buffer.read(4)
    if not header: break
    n=struct.unpack('=I',header)[0]
    if n>65536: break
    try:
        result=handle(json.loads(sys.stdin.buffer.read(n)))
    except PermissionError:
        result={'error':'没有写入权限，请在系统设置中允许 Chrome 访问该文件夹'}
    except Exception:
        result={'error':'文件夹不可用，请检查路径和权限'}
    data=json.dumps(result).encode()
    sys.stdout.buffer.write(struct.pack('=I',len(data))+data)
    sys.stdout.buffer.flush()
