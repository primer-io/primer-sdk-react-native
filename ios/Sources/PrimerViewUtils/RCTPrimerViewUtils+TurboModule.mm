#import "RCTPrimerViewUtils.h"

#ifdef RCT_NEW_ARCH_ENABLED
#import <NativePrimerSpec/NativePrimerSpec.h>

@interface RCTPrimerViewUtils (TurboModule) <RCTTurboModule>
@end

@implementation RCTPrimerViewUtils (TurboModule)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativePrimerViewUtilsSpecJSI>(params);
}

@end
#endif
