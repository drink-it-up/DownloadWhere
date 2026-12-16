import json, statistics, struct, subprocess, time
from pathlib import Path

config=Path.home()/'Library/Application Support/Google/Chrome/NativeMessagingHosts/local.imagefolders.json'
data=b'{"action":"ping"}'
packet=struct.pack('I',len(data))+data
def ping(start):
    proc.stdin.write(packet)
    size=struct.unpack('I',proc.stdout.read(4))[0]
    assert json.loads(proc.stdout.read(size))['ok']
    return (time.monotonic()-start)*1000

start=time.monotonic()
with subprocess.Popen([json.loads(config.read_text())['path']],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=0) as proc:
    print('startup ms',ping(start))
    print('median ms',statistics.median(ping(time.monotonic()) for _ in range(50)))
