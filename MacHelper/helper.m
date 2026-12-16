#include <sys/stat.h>
#import <Cocoa/Cocoa.h>


static NSDictionary *readSettings(NSString *path) {
    NSData *data=[NSData dataWithContentsOfFile:path];
    id settings=data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL] : nil;
    return [settings isKindOfClass:NSDictionary.class] ? settings : nil;
}

// Chrome writes its download preference per profile. Re-read on every selection.
static NSString *downloadRoot(NSString *base) {
    NSString *profile=readSettings([base stringByAppendingPathComponent:@"Local State"])[@"profile"][@"last_used"] ?: @"Default";
    if (![profile isEqual:profile.lastPathComponent] || [profile hasPrefix:@"."]) return nil;
    NSString *dir=[base stringByAppendingPathComponent:profile];
    NSDictionary *prefs=readSettings([dir stringByAppendingPathComponent:@"Preferences"]);
    if (!prefs) return nil;
    NSString *path=prefs[@"download"][@"default_directory"];
    if (!path.length) return [NSFileManager.defaultManager URLsForDirectory:NSDownloadsDirectory inDomains:NSUserDomainMask].firstObject.path;
    return [path hasPrefix:@"/"] ? path.stringByStandardizingPath : nil;
}

static NSDictionary *archiveFile(NSDictionary *msg, NSString *downloads, NSString *root) {
    NSString *src=msg[@"file"], *folder=msg[@"folder"];
    NSDictionary *invalid=@{@"error":@"无法核对素材路径，请检查下载位置"};
    if (!folder.length || [folder hasPrefix:@"/"] || !src.length) return invalid;
    NSString *dir=[[downloads stringByAppendingPathComponent:@"DownloadWhere"] stringByAppendingPathComponent:folder];
    if (![src.stringByDeletingLastPathComponent isEqual:dir] ||
        ![dir.stringByResolvingSymlinksInPath isEqual:dir]) return invalid;
    struct stat source,existing;
    if (lstat(src.fileSystemRepresentation,&source) || !S_ISREG(source.st_mode)) return invalid;
    for (NSString *part in folder.pathComponents) {
        if ([part isEqual:@".."] || [part isEqual:@"."]) return invalid;
        root=[root stringByAppendingPathComponent:part];
        if ((mkdir(root.fileSystemRepresentation,0700) && errno!=EEXIST) ||
            lstat(root.fileSystemRepresentation,&existing) || !S_ISDIR(existing.st_mode))
            return @{@"error":@"无法创建分类目录，请检查文稿权限"};
    }
    NSString *base=[root stringByAppendingPathComponent:src.lastPathComponent];
    for (int i=0;i<10000;i++) {
        NSString *dest=base;
        if (i) {
            dest=[base.stringByDeletingPathExtension stringByAppendingFormat:@" (%d)",i];
            if (base.pathExtension.length) dest=[dest stringByAppendingPathExtension:base.pathExtension];
        }
        if (!link(src.fileSystemRepresentation,dest.fileSystemRepresentation)) return @{@"ok":@YES};
        if (errno!=EEXIST) return @{@"error":@"无法建立硬链接，请检查磁盘和文稿权限"};
        if (!lstat(dest.fileSystemRepresentation,&existing) && existing.st_dev==source.st_dev &&
            existing.st_ino==source.st_ino) return @{@"ok":@YES};
    }
    return @{@"error":@"同名文件过多"};
}

static NSDictionary *handle(NSDictionary *msg) {
    NSString *action=msg[@"action"];
    if ([action isEqual:@"ping"]) return @{@"ok":@YES};
    NSString *base=[NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/Google/Chrome"];
    NSString *root=downloadRoot(base);
    BOOL archive=[msg[@"archive"] boolValue] || [action isEqual:@"archive"] || [action isEqual:@"checkArchive"];
    if (archive) {
        if (!root) root=[NSHomeDirectory() stringByAppendingPathComponent:@"Downloads"];
        NSString *materials=[NSHomeDirectory() stringByAppendingPathComponent:@"Documents/素材"];
        struct stat a,b;
        if ((mkdir(materials.fileSystemRepresentation,0700) && errno!=EEXIST) ||
            lstat(materials.fileSystemRepresentation,&a) || !S_ISDIR(a.st_mode) ||
            stat(root.fileSystemRepresentation,&b) || a.st_dev!=b.st_dev || access(materials.fileSystemRepresentation,W_OK))
            return @{@"error":@"请确保文稿可写并与下载位置在同一磁盘"};
        if ([action isEqual:@"checkArchive"]) return @{@"ok":@YES};
        if ([action isEqual:@"archive"]) return archiveFile(msg,root,materials);
        root=materials;
    }
    if (!root) return @{@"error":@"无法读取 Chrome 下载位置，请直接填写子目录名"};
    BOOL directory=NO;
    if (![NSFileManager.defaultManager fileExistsAtPath:root isDirectory:&directory] || !directory)
        return @{@"error":[@"下载位置不可用，请检查磁盘或 Chrome 设置 · " stringByAppendingString:root]};
    if ([action isEqual:@"root"]) return @{@"root":root};
    BOOL choose=[action isEqual:@"choose"];
    if (!choose && ![action isEqual:@"prepare"]) return @{@"error":@"请重新加载素材归档"};
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
    static NSOpenPanel *panel;
    if (!panel) panel=[NSOpenPanel openPanel];
    if (!choose) return @{@"root":root};
    panel.canChooseFiles=NO;
    panel.canChooseDirectories=panel.canCreateDirectories=YES;
    panel.directoryURL=[NSURL fileURLWithPath:root isDirectory:YES];
    panel.message=[@"请选择此下载位置内的子文件夹 · " stringByAppendingString:root];
    panel.prompt=@"选择";
    [NSApp unhide:nil];
    [NSApp activateIgnoringOtherApps:YES];
    BOOL accepted=[panel runModal]==NSModalResponseOK;
    [NSApp hide:nil];
    if (!accepted) return @{@"cancel":@YES,@"root":root};
    if (!archive && ![root isEqual:downloadRoot(base)]) return @{@"error":@"下载位置已更改，请重新选择"};
    NSString *prefix=root.stringByResolvingSymlinksInPath;
    if (![prefix hasSuffix:@"/"]) prefix=[prefix stringByAppendingString:@"/"];
    NSString *folder=panel.URL.path.stringByResolvingSymlinksInPath;
    if (![folder hasPrefix:prefix] || folder.length<=prefix.length)
        return @{@"error":[@"请选择下载位置内的子文件夹 · " stringByAppendingString:root]};
    NSString *probe=[folder stringByAppendingPathComponent:NSUUID.UUID.UUIDString];
    NSError *error=nil;
    if (![[NSData dataWithBytes:"x" length:1] writeToFile:probe options:NSDataWritingWithoutOverwriting error:&error] ||
        ![NSFileManager.defaultManager removeItemAtPath:probe error:&error])
        return @{@"error":error.localizedDescription};
    return @{@"root":root,@"folder":[folder substringFromIndex:prefix.length]};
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
