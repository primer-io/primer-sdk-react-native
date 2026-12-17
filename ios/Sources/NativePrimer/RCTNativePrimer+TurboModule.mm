#import "RCTNativePrimer.h"

#ifdef RCT_NEW_ARCH_ENABLED
#import <NativePrimerSpec/NativePrimerSpec.h>

@interface RCTNativePrimer (TurboModule) <RCTTurboModule>
@end

@implementation RCTNativePrimer (TurboModule)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativePrimerSpecJSI>(params);
}

@end
#endif
