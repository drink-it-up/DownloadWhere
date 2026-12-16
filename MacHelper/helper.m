#import <Cocoa/Cocoa.h>


static NSDictionary *handle(NSDictionary *msg) {
    NSString *action=msg[@"action"], *folder=msg[@"folder"];
    NSDictionary *ok=@{@"ok":@YES};
    if ([action isEqual:@"ping"]) return ok;
    NSString *root=[NSHomeDirectory() stringByAppendingPathComponent:@"Documents/素材"];
    BOOL choose=[action isEqual:@"choose"];
    if (choose || [action isEqual:@"prepare"]) {
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        static NSOpenPanel *panel;
        if (!panel) panel=[NSOpenPanel openPanel];
        panel.canChooseFiles=NO;
        panel.canChooseDirectories=panel.canCreateDirectories=YES;
        if (!choose) return ok;
        panel.directoryURL=[NSURL fileURLWithPath:root];
        panel.message=@"请选择文稿/素材中的子文件夹";
        panel.prompt=@"选择";
        [NSApp unhide:nil];
        [NSApp activateIgnoringOtherApps:YES];
        BOOL accepted=[panel runModal]==NSModalResponseOK;
        [NSApp hide:nil];
        if (!accepted) return @{@"cancel":@YES};
        folder=panel.URL.path;
    } else return @{@"error":@"请重新加载素材归档"};
    NSString *prefix=[root.stringByResolvingSymlinksInPath stringByAppendingString:@"/"];
    folder=folder.stringByResolvingSymlinksInPath;
    if (![folder hasPrefix:prefix]) return @{@"error":@"请选择文稿/素材内的子文件夹"};
    NSString *probe=[folder stringByAppendingPathComponent:NSUUID.UUID.UUIDString];
    NSError *error=nil;
    if (![[NSData dataWithBytes:"x" length:1] writeToFile:probe options:NSDataWritingWithoutOverwriting error:&error] ||
        ![NSFileManager.defaultManager removeItemAtPath:probe error:&error])
        return @{@"error":error.localizedDescription};
    return @{@"folder":[folder substringFromIndex:prefix.length]};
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
