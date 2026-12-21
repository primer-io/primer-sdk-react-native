//
//  PrimerRNHeadlessUniversalCheckoutKlarnaComponent.k.swift
//  primer-io-react-native
//
//  Created by Stefan Vrancianu on 01.04.2024.
//

import Foundation
import PrimerSDK
import UIKit
import React

@objc public protocol RNTPrimerKlarnaContentHeightObserver {
  func contentHeightDidChange(_ height: CGFloat)
}

// swiftlint:disable type_name
@objc(RNTPrimerHeadlessUniversalCheckoutKlarnaComponent)
public class RNTPrimerHeadlessUniversalCheckoutKlarnaComponent: RCTEventEmitter {
  // swiftlint:enable type_name

  @objc public static weak var paymentView: UIView?
  @objc public static var paymentViewContentHeight: CGFloat = 0

  #if canImport(PrimerKlarnaSDK)
    private var klarnaManager: PrimerHeadlessUniversalCheckout.KlarnaManager =
      PrimerHeadlessUniversalCheckout.KlarnaManager()
  #endif
  var klarnaComponent: (any KlarnaComponent)?
  var clientToken: String?

  public override class func requiresMainQueueSetup() -> Bool {
    return true
  }

  override init() {
    super.init()
  }

  public override func supportedEvents() -> [String] {
    return PrimerHeadlessUniversalCheckoutComponentEvent.allCases.compactMap({ $0.stringValue })
  }

  // MARK: - API

  @objc
  public func configure(
    _ primerSessionIntent: String,
    resolver: @escaping RCTPromiseResolveBlock,
    rejecter: @escaping RCTPromiseRejectBlock
  ) {
    do {
      guard
        let sessionIntent: PrimerSessionIntent = PrimerSessionIntent(rawValue: primerSessionIntent)
      else {
        let err = RNTNativeError(
          errorId: "native-ios",
          errorDescription: "Invalid value for 'intent'.",
          recoverySuggestion: "'intent' can be 'CHECKOUT' or 'VAULT'.")
        throw err
      }
      #if canImport(PrimerKlarnaSDK)
        klarnaComponent = try klarnaManager.provideKlarnaComponent(with: sessionIntent)
        klarnaComponent?.stepDelegate = self
        klarnaComponent?.errorDelegate = self
        klarnaComponent?.validationDelegate = self
      #else
        let err = RNTNativeError(
          errorId: "native-ios",
          errorDescription: "PrimerKlarnaSDK missing",
          recoverySuggestion: "Check if PrimerKlarnaSDK is included in your Podfile")

        throw err
      #endif

      resolver(nil)
    } catch {
      rejecter(error.rnError["errorId"]!, error.rnError["description"], error)
    }
  }

  @objc
  public func cleanUp(
    _ resolver: RCTPromiseResolveBlock,
    rejecter: RCTPromiseRejectBlock
  ) {
    klarnaComponent = nil
    resolver(nil)
  }

  @objc
  public func start(
    _ resolver: RCTPromiseResolveBlock,
    rejecter: RCTPromiseRejectBlock
  ) {
    print("Start Klarna process")

    guard let klarnaComponent = self.klarnaComponent else {
      rejecter("UNINITIALIZED_ERROR", "Klarna component is uninitialized", nil)
      return
    }

    klarnaComponent.start()
    resolver(nil)
  }

  @objc
  public func submit(
    _ resolver: RCTPromiseResolveBlock,
    rejecter: RCTPromiseRejectBlock
  ) {
    guard self.klarnaComponent != nil else {
      rejecter("UNINITIALIZED_ERROR", "Klarna component is uninitialized", nil)
      return
    }

    // Re-deref at execution time so a cleanUp() racing the main-queue hop no-ops.
    DispatchQueue.main.async {
      self.klarnaComponent?.submit()
    }
    resolver(nil)
  }

  @objc
  public func onSetPaymentOptions(
    _ paymentOptions: NSDictionary,
    resolver: RCTPromiseResolveBlock,
    rejecter: RCTPromiseRejectBlock
  ) {
    guard let paymentCategoryDict = paymentOptions["paymentCategory"] as? NSDictionary else {
      rejecter("error", "paymentCategory is missing or not a dictionary", nil)
      return
    }

    guard let klarnaPaymentCategory = getDecodedKlarnaPaymentCategory(paymentCategoryDict) else {
      rejecter("error", "Failed to parse paymentCategory", nil)
      return
    }

    guard self.klarnaComponent != nil else {
      rejecter("UNINITIALIZED_ERROR", "Klarna component is uninitialized", nil)
      return
    }

    DispatchQueue.main.async {
      self.klarnaComponent?.updateCollectedData(
        collectableData: KlarnaCollectableData.paymentCategory(
          klarnaPaymentCategory, clientToken: self.clientToken)
      )
    }

    resolver(nil)
  }

  @objc
  public func onFinalizePayment(
    _ resolver: RCTPromiseResolveBlock,
    rejecter: RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.klarnaComponent?.updateCollectedData(collectableData: KlarnaCollectableData.finalizePayment)
    }
    resolver(nil)
  }

  private func getDecodedKlarnaPaymentCategory(_ dictionary: NSDictionary) -> KlarnaPaymentCategory? {
    let transformedDictionary = transformKey(for: dictionary)
    guard
      let jsonData = try? JSONSerialization.data(withJSONObject: transformedDictionary, options: [])
    else { return nil }
    let paymentCategory = try? JSONDecoder().decode(KlarnaPaymentCategory.self, from: jsonData)
    return paymentCategory
  }

  private func transformKey(for dictionary: NSDictionary) -> [String: Any] {
    let transformedDictionary = dictionary.reduce(into: [String: Any]()) { (result, element) in
      // Check if the current key is "identifier" and change it to "id", otherwise keep the original key
      let key: String =
        (element.key as? String) == "identifier" ? "id" : (element.key as? String) ?? ""
      result[key] = element.value
    }

    return transformedDictionary
  }
}

extension RNTPrimerHeadlessUniversalCheckoutKlarnaComponent: PrimerHeadlessSteppableDelegate {
  public func didReceiveStep(step: PrimerSDK.PrimerHeadlessStep) {
    guard let step = step as? KlarnaStep else { return }

    switch step {
    case .paymentSessionCreated(let clientToken, let categories):
      self.clientToken = clientToken
      sendStepEvent(try? step.toPaymentSessionCreatedRN(categories: categories).toJsonObject())

    case .paymentSessionAuthorized(_, let checkoutData):
      sendStepEvent(try? step.toPaymentSessionAuthorizedRN(isFinalized: true).toJsonObject())
      notifyCheckoutComplete(checkoutData)

    case .paymentSessionFinalizationRequired:
      sendStepEvent(try? step.toPaymentSessionAuthorizedRN(isFinalized: false).toJsonObject())

    case .paymentSessionFinalized(_, let checkoutData):
      sendStepEvent(try? step.toPaymentSessionFinalizedRN().toJsonObject())
      notifyCheckoutComplete(checkoutData)

    case .viewLoaded(let view):
      let body = try? step.toPaymentViewLoadedRN().toJsonObject()
      // Set the view before the event, so the view JS mounts on this step finds it.
      DispatchQueue.main.async {
        Self.paymentView = view
        Self.paymentViewContentHeight = 0
        self.sendStepEvent(body)
      }

    case .viewResized(let height):
      DispatchQueue.main.async {
        guard let view = Self.paymentView, view.bounds.width > 0, height > 0 else { return }
        Self.paymentViewContentHeight = height
        (view.superview as? RNTPrimerKlarnaContentHeightObserver)?.contentHeightDidChange(height)
      }

    default:
      break
    }
  }

  private func sendStepEvent(_ body: Any?) {
    sendEvent(withName: PrimerHeadlessUniversalCheckoutComponentEvent.onStep.stringValue, body: body)
  }

  private func notifyCheckoutComplete(_ checkoutData: PrimerCheckoutData) {
    DispatchQueue.main.async {
      PrimerHeadlessUniversalCheckout.current.delegate?
        .primerHeadlessUniversalCheckoutDidCompleteCheckoutWithData(checkoutData)
    }
  }
}

// swiftlint:disable todo
extension RNTPrimerHeadlessUniversalCheckoutKlarnaComponent: PrimerHeadlessValidatableDelegate {
  public func didUpdate(
    validationStatus: PrimerSDK.PrimerValidationStatus, for data: PrimerSDK.PrimerCollectableData?
  ) {
    guard let data = data as? KlarnaCollectableData else { return }

    let eventName: String
    switch validationStatus {
    case .valid:
      eventName = PrimerHeadlessUniversalCheckoutComponentEvent.onValid.stringValue
    case .validating:
      eventName = PrimerHeadlessUniversalCheckoutComponentEvent.onValidating.stringValue
    case .invalid(let errors):
      let rnErrors = errors.map { $0.toPrimerValidationErrorRN() }
      let serializedData = try? ["errors": rnErrors].toJsonObject()  // TODO TWS iOS: include 'data'

      self.sendEvent(
        withName: PrimerHeadlessUniversalCheckoutComponentEvent.onInvalid.stringValue,
        body: serializedData)
      return
    case .error(let error):
      let rnError = error.toPrimerErrorRN()
      let serializedData = try? ["errors": [rnError]].toJsonObject()  // TODO TWS iOS: include 'data'

      self.sendEvent(
        withName: PrimerHeadlessUniversalCheckoutComponentEvent.onValidationError.stringValue,
        body: serializedData)
      return
    }

    var serializedData: Any?
    switch data {
    case .paymentCategory(let category, _):
      let rnPaymentCategory = data.toKlarnaPaymentOptionsRN(category: category)
      serializedData = try? ["data": rnPaymentCategory].toJsonObject()
    case .finalizePayment:
      let rnFinalizePayment = data.toFinalizePaymentRN()
      serializedData = try? ["data": rnFinalizePayment].toJsonObject()
    }

    sendEvent(withName: eventName, body: serializedData)
  }
}
// swiftlint:enable todo

extension RNTPrimerHeadlessUniversalCheckoutKlarnaComponent: PrimerHeadlessErrorableDelegate {
  public func didReceiveError(error: PrimerSDK.PrimerError) {
    let rnError = error.toPrimerErrorRN()
    let serializedData = try? ["errors": [rnError]].toJsonObject()

    self.sendEvent(
      withName: PrimerHeadlessUniversalCheckoutComponentEvent.onError.stringValue,
      body: serializedData)
  }
}
