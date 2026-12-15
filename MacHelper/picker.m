#import <Cocoa/Cocoa.h>

static void reply(NSDictionary *msg) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:msg options:0 error:nil];
    uint32_t size = (uint32_t)data.length;
    fwrite(&size, sizeof size, 1, stdout);
    fwrite(data.bytes, 1, size, stdout);
    fflush(stdout);
}

static void listenForRequests(NSOpenPanel *panel) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0), ^{
        uint32_t n;
        while (fread(&n, sizeof n, 1, stdin)==1 && n && n<=4096) {
            @autoreleasepool {
                NSMutableData *data = [NSMutableData dataWithLength:n];
                if (fread(data.mutableBytes,1,n,stdin)!=n) break;
                id msg = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
                if (![msg isKindOfClass:NSDictionary.class]) break;
                if ([msg[@"action"] isEqual:@"ping"]) {
                    reply(@{@"ok":@YES});
                } else if ([msg[@"action"] isEqual:@"choose"]) {
                    dispatch_async(dispatch_get_main_queue(), ^{
                        [NSApp unhide:nil];
                        [NSApp activateIgnoringOtherApps:YES];
                        NSModalResponse result = [panel runModal];
                        NSString *path = result==NSModalResponseOK ? panel.URL.path : nil;
                        reply(path ? @{@"folder":path} : @{@"cancel":@YES});
                        [NSApp hide:nil];
                    });
                } else break;
            }
        }
        _exit(0);
    });
}
int main(void) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        NSOpenPanel *panel = [NSOpenPanel openPanel];
        panel.canChooseDirectories = YES;
        panel.canChooseFiles = NO;
        panel.canCreateDirectories = YES;
        panel.prompt = @"选择";
        panel.message = @"选择素材归档文件夹";
        listenForRequests(panel);
        [NSApp run];
    }
    return 0;
}
