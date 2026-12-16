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

static NSDictionary *handle(NSDictionary *msg) {
    NSString *action=msg[@"action"];
    if ([action isEqual:@"ping"]) return @{@"ok":@YES};
    NSString *base=[NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/Google/Chrome"];
    NSString *root=downloadRoot(base);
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
    if (![root isEqual:downloadRoot(base)]) return @{@"error":@"下载位置已更改，请重新选择"};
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
