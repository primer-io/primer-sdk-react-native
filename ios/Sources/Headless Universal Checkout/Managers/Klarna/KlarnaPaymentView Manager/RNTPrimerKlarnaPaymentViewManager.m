//
//  RNTPrimerKlarnaPaymentViewManager.m
//  primer-io-react-native
//
//  Created by Stefan Vrancianu on 08.04.2024.
//

#import <React/RCTViewManager.h>
#import "RNTPrimerKlarnaPaymentViewManager.h"
#import "RNTPrimerKlarnaPaymentContainerView.h"
#import "PrimerSwiftInterop.h"

@implementation RNTPrimerKlarnaPaymentViewManager

RCT_EXPORT_MODULE(PrimerKlarnaPaymentView)

RCT_EXPORT_VIEW_PROPERTY(onContentHeightChange, RCTDirectEventBlock)

- (UIView *)view {
    RNTPrimerKlarnaPaymentContainerView *container = [RNTPrimerKlarnaPaymentContainerView new];
    UIView *view = RNTPrimerHeadlessUniversalCheckoutKlarnaComponent.paymentView;
    if (view != nil) {
        [container hostPaymentView:view];
    }
    return container;
}

@end
