#import "JSIInstaller.h"
#import "Database.h"
#import <objc/message.h>
#import <objc/runtime.h>

extern "C" void installWatermelonJSI(id bridge) {
    SEL runtimeSelector = NSSelectorFromString(@"runtime");
    // RCTBridgeProxy is an NSProxy, so -respondsToSelector: would return NO
    if (bridge == nil || !class_respondsToSelector(object_getClass(bridge), runtimeSelector)) {
        NSLog(@"[🍉] WatermelonDB: bridge (%@) does not expose -runtime, can't install JSI",
              bridge ? NSStringFromClass(object_getClass(bridge)) : @"nil");
        return;
    }

    void *runtimePtr = ((void *(*)(id, SEL))objc_msgSend)(bridge, runtimeSelector);
    if (runtimePtr == nullptr) {
        NSLog(@"[🍉] WatermelonDB: bridge.runtime is null, can't install JSI");
        return;
    }

    jsi::Runtime *runtime = (jsi::Runtime *) runtimePtr;
    watermelondb::Database::install(runtime);
}
