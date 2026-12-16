#import <Cocoa/Cocoa.h>
#include <sys/stat.h>

static NSDictionary *handle(NSDictionary *msg) {
    NSString *action=msg[@"action"], *folder=msg[@"folder"];
    NSDictionary *ok=@{@"ok":@YES};
    if ([action isEqual:@"ping"]) return ok;
    BOOL choose=[action isEqual:@"choose"];
    if (choose || [action isEqual:@"prepare"]) {
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        static NSOpenPanel *panel;
        if (!panel) panel=[NSOpenPanel openPanel];
        panel.canChooseFiles=NO;
        panel.canChooseDirectories=panel.canCreateDirectories=YES;
        if (!choose) return ok;
        panel.prompt=@"选择";
        [NSApp unhide:nil];
        [NSApp activateIgnoringOtherApps:YES];
        BOOL accepted=[panel runModal]==NSModalResponseOK;
        [NSApp hide:nil];
        if (!accepted) return @{@"cancel":@YES};
        folder=panel.URL.path;
    }
    if (![folder hasPrefix:@"/"]) return @{@"error":@"请选择完整路径"};
    if (choose || [action isEqual:@"check"]) {
        NSString *probe=[folder stringByAppendingPathComponent:NSUUID.UUID.UUIDString];
        const char *path=probe.fileSystemRepresentation;
        int fd=open(path,O_CREAT|O_EXCL|O_WRONLY,0600);
        if (fd<0) return @{@"error":@"无法创建文件，请检查目录和写入权限"};
        BOOL writable=write(fd,"x",1)==1;
        close(fd);
        if (unlink(path) || !writable) return @{@"error":@"试写失败，请检查权限和磁盘空间"};
        return choose ? @{@"folder":folder} : ok;
    }
    NSString *src=msg[@"file"], *parent=src.stringByDeletingLastPathComponent, *name=src.lastPathComponent;
    BOOL legacy=[parent.lastPathComponent hasPrefix:@"素材暂存-"] && [parent.lastPathComponent rangeOfString:@"^素材暂存-[0-9a-f-]{36}$" options:NSRegularExpressionSearch].location==0;
    struct stat st;
    if (![action isEqual:@"move"] || ![src hasPrefix:@"/"] ||
        (!legacy && (name.length<=40 || ![name hasPrefix:@"DW-"] || [name characterAtIndex:39]!='-' ||
        ![[NSUUID alloc] initWithUUIDString:[name substringWithRange:NSMakeRange(3,36)]])) ||
        lstat(parent.fileSystemRepresentation,&st) || !S_ISDIR(st.st_mode))
        return @{@"error":@"下载路径不符"};
    if (!legacy) name=[name substringFromIndex:40];
    if (lstat(src.fileSystemRepresentation,&st)) return errno==ENOENT ? @{@"missing":@YES} : @{@"error":@"无法访问下载文件"};
    if (!S_ISREG(st.st_mode)) return @{@"error":@"无法读取下载文件"};
    static NSString *last;
    static NSUInteger next;
    NSString *base=[folder stringByAppendingPathComponent:name], *dest=base;
    for (NSUInteger i=0; i<10000; ) {
        BOOL moved=!renamex_np(src.fileSystemRepresentation,dest.fileSystemRepresentation,RENAME_EXCL);
        if (!moved && errno==EXDEV) {
            NSError *error=nil;
            moved=[NSFileManager.defaultManager moveItemAtPath:src toPath:dest error:&error];
            if (!moved && error.code!=NSFileWriteFileExistsError) return @{@"error":error.localizedDescription};
        } else if (!moved && errno!=EEXIST) return @{@"error":@"移动失败，请检查目标文件夹、权限和磁盘空间"};
        if (moved) {
            last=base;
            next=i+1;
            if (legacy) rmdir(parent.fileSystemRepresentation);
            return ok;
        }
        i=(!i && [base isEqual:last] && next<10000) ? next : i+1;
        dest=[base.stringByDeletingPathExtension stringByAppendingFormat:@" (%lu)",(unsigned long)i];
        if (base.pathExtension.length) dest=[dest stringByAppendingPathExtension:base.pathExtension];
    }
    return @{@"error":@"同名文件过多"};
}

int main(void) {
    uint32_t n;
    while (fread(&n,4,1,stdin)==1 && n && n<=65536) @autoreleasepool {
        NSMutableData *data=[NSMutableData dataWithLength:n];
        if (fread(data.mutableBytes,1,n,stdin)!=n) break;
        id msg=[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
        if (![msg isKindOfClass:NSDictionary.class]) break;
        NSData *reply=[NSJSONSerialization dataWithJSONObject:handle(msg) options:0 error:NULL];
        n=(uint32_t)reply.length;
        fwrite(&n,4,1,stdout);
        fwrite(reply.bytes,1,n,stdout);
        fflush(stdout);
    }
}
