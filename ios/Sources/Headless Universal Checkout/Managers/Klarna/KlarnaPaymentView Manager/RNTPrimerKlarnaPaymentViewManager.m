//
//  RNTPrimerKlarnaPaymentViewManager.m
//  primer-io-react-native
//
//  Created by Stefan Vrancianu on 08.04.2024.
//

#import <React/RCTViewManager.h>
#import "RNTPrimerKlarnaPaymentViewManager.h"
#import "PrimerSwiftInterop.h"

@implementation RNTPrimerKlarnaPaymentViewManager

RCT_EXPORT_MODULE(PrimerKlarnaPaymentView)

- (UIView *)view {
    return RNTPrimerHeadlessUniversalCheckoutKlarnaComponent.paymentView;
}

@end
