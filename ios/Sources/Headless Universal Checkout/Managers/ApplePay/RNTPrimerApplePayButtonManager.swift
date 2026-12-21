//
//  RNTPrimerApplePayButtonManager.swift
//  primer-io-react-native
//
//  Vends RNTPrimerApplePayButtonView, registered for JS as PrimerApplePayButton in the .m file.
//

import React
import UIKit

@objc(RNTPrimerApplePayButtonManager)
public final class RNTPrimerApplePayButtonManager: RCTViewManager {

  public override class func requiresMainQueueSetup() -> Bool {
    return true
  }

  public override func view() -> UIView! {
    return RNTPrimerApplePayButtonView()
  }
}
