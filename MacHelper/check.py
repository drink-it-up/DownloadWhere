import time,struct,subprocess,json,statistics
from pathlib import Path
cfg=json.loads((Path.home()/'Library/Application Support/Google/Chrome/NativeMessagingHosts/local.imagefolders_picker.json').read_text())
t=time.monotonic()
p=subprocess.Popen([cfg['path']],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
def ping():
 data=b'{"action":"ping"}'
 p.stdin.write(struct.pack('I',len(data))+data)
 p.stdin.flush()
 size=struct.unpack('I',p.stdout.read(4))[0]
 assert json.loads(p.stdout.read(size))['ok']
ping()
print('startup ms',1000*(time.monotonic()-t))
time.sleep(1)
times=[]
for _ in range(50):
 t=time.monotonic()
 ping()
 times.append(1000*(time.monotonic()-t))
print('median ms',statistics.median(times))
p.stdin.close()
print('exit',p.wait(timeout=3))
