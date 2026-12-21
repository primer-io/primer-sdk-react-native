//
//  RNTPrimerHeadlessUniversalCheckout.swift
//  primer-io-react-native
//
//  Created by Evangelos on 8/3/22.
//

import Foundation
@_spi(PrimerInternal) import PrimerSDK
import React

// swiftlint:disable file_length
@objc
enum PrimerHeadlessUniversalCheckoutEvents: Int, CaseIterable {

  // Delegate
  case onAvailablePaymentMethodsLoad = 0
  case onTokenizationStart
  case onTokenizationSuccess
  case onCheckoutResume
  case onCheckoutPending
  case onCheckoutAdditionalInfo
  case onError
  case onCheckoutComplete
  case onBeforeClientSessionUpdate
  case onClientSessionUpdate
  case onBeforePaymentCreate

  // UI Delegate
  case onPreparationStart
  case onPaymentMethodShow

  var stringValue: String {
    switch self {
    case .onAvailablePaymentMethodsLoad:
      return "onAvailablePaymentMethodsLoad"
    case .onTokenizationStart:
      return "onTokenizationStart"
    case .onTokenizationSuccess:
      return "onTokenizationSuccess"
    case .onCheckoutResume:
      return "onCheckoutResume"
    case .onCheckoutPending:
      return "onCheckoutPending"
    case .onCheckoutAdditionalInfo:
      return "onCheckoutAdditionalInfo"
    case .onError:
      return "onError"
    case .onBeforeClientSessionUpdate:
      return "onBeforeClientSessionUpdate"
    case .onCheckoutComplete:
      return "onCheckoutComplete"
    case .onBeforePaymentCreate:
      return "onBeforePaymentCreate"
    case .onClientSessionUpdate:
      return "onClientSessionUpdate"
    case .onPreparationStart:
      return "onPreparationStart"
    case .onPaymentMethodShow:
      return "onPaymentMethodShow"
    }
  }
}

@objc(PrimerHeadlessUniversalCheckout)
public class RNTPrimerHeadlessUniversalCheckout: RCTEventEmitter {

  var settings: PrimerSettings?
  // swiftlint:disable identifier_name
  var primerWillCreatePaymentWithDataDecisionHandler: ((_ errorMessage: String?) -> Void)?
  var primerDidTokenizePaymentMethodDecisionHandler:
    ((_ resumeToken: String?, _ errorMessage: String?) -> Void)?
  // swiftlint:enable identifier_name
  var primerDidResumeWithDecisionHandler:
    ((_ resumeToken: String?, _ errorMessage: String?) -> Void)?
  var implementedRNCallbacks: ImplementedRNCallbacks?

  public override class func requiresMainQueueSetup() -> Bool {
    return true
  }

  override init() {
    super.init()
  }

  public override func supportedEvents() -> [String]! {
    return PrimerHeadlessUniversalCheckoutEvents.allCases.compactMap({ $0.stringValue })
  }

  // MARK: - API

  @objc
  public func startWithClientToken(
    _ clientToken: String,
    settingsStr: String?,
    resolver: @escaping RCTPromiseResolveBlock,
    rejecter: @escaping RCTPromiseRejectBlock
  ) {
    PrimerHeadlessUniversalCheckout.current.delegate = self
    PrimerHeadlessUniversalCheckout.current.uiDelegate = self

    do {
      var tmpSettings: PrimerSettings?
      if let settingsStr = settingsStr {
        tmpSettings = try PrimerSettings(settingsStr: settingsStr)
        self.settings = tmpSettings
      }

      PrimerHeadlessUniversalCheckout.current.start(
        withClientToken: clientToken,
        settings: settings,
        delegate: self,
        uiDelegate: self
      ) { paymentMethods, err in
        if let err = err {
          rejecter(err.rnError["errorId"]!, err.rnError["description"], err)
        } else if let paymentMethods = paymentMethods {
          let paymentMethodObjects = paymentMethods.compactMap({ $0.toJsonObject() })
          resolver(["availablePaymentMethods": paymentMethodObjects])
        }
      }

    } catch {
      rejecter(error.rnError["errorId"]!, error.rnError["description"], error)
    }
  }

  @objc
  public func cleanUp(
    _ resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      PrimerHeadlessUniversalCheckout.current.cleanUp()
      resolver(nil)
    }
  }

  // MARK: - DECISION HANDLERS

  // MARK: Tokenization & Resume Handlers

  @objc
  public func handleTokenizationNewClientToken(
    _ newClientToken: String, resolver: @escaping RCTPromiseResolveBlock,
    rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.primerDidTokenizePaymentMethodDecisionHandler?(newClientToken, nil)
      self.primerDidTokenizePaymentMethodDecisionHandler = nil
      resolver(nil)
    }
  }

  @objc
  public func handleResumeWithNewClientToken(
    _ newClientToken: String, resolver: @escaping RCTPromiseResolveBlock,
    rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.primerDidResumeWithDecisionHandler?(newClientToken, nil)
      self.primerDidResumeWithDecisionHandler = nil
      resolver(nil)
    }
  }

  @objc
  public func handleCompleteFlow(
    _ resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.primerDidResumeWithDecisionHandler?(nil, nil)
      self.primerDidResumeWithDecisionHandler = nil
      resolver(nil)
    }
  }

  // MARK: Payment Creation

  @objc
  public func handlePaymentCreationAbort(
    _ errorMessage: String?, resolver: @escaping RCTPromiseResolveBlock,
    rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.primerWillCreatePaymentWithDataDecisionHandler?(errorMessage ?? "")
      self.primerWillCreatePaymentWithDataDecisionHandler = nil
      resolver(nil)
    }
  }

  @objc
  public func handlePaymentCreationContinue(
    _ resolver: @escaping RCTPromiseResolveBlock, rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      self.primerWillCreatePaymentWithDataDecisionHandler?(nil)
      self.primerWillCreatePaymentWithDataDecisionHandler = nil
      resolver(nil)
    }
  }

  // MARK: Helpers

  private func detectImplemetedCallbacks() {
    sendEvent(withName: PrimerEvents.detectImplementedRNCallbacks.stringValue, body: nil)
  }

  @objc
  public func setImplementedRNCallbacks(
    _ implementedRNCallbacksStr: String, resolver: @escaping RCTPromiseResolveBlock,
    rejecter: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      do {
        guard let implementedRNCallbacksData = implementedRNCallbacksStr.data(using: .utf8) else {
          let err = RNTNativeError(
            errorId: "native-ios",
            errorDescription: "Failed to convert string to data",
            recoverySuggestion: nil)
          throw err
        }
        self.implementedRNCallbacks = try JSONDecoder().decode(
          ImplementedRNCallbacks.self, from: implementedRNCallbacksData)
        resolver(nil)
      } catch {
        self.handleRNBridgeError(error, checkoutData: nil, stopOnDebug: false)
        rejecter(error.rnError["errorId"]!, error.rnError["description"], error)
      }
    }
  }

  private func handleRNBridgeError(
    _ error: Error, checkoutData: PrimerCheckoutData?, stopOnDebug: Bool
  ) {
    DispatchQueue.main.async {
      if stopOnDebug {
        assertionFailure(error.localizedDescription)
      }

      var body: [String: Any] = ["error": error.rnError]
      if let checkoutData = checkoutData,
        let data = try? JSONEncoder().encode(checkoutData),
        let json = try? JSONSerialization.jsonObject(with: data) {
        body["checkoutData"] = json
      }

      self.sendEvent(
        withName: PrimerHeadlessUniversalCheckoutEvents.onError.stringValue, body: body)
    }
  }
}

// MARK: - EVENTS

extension RNTPrimerHeadlessUniversalCheckout: PrimerHeadlessUniversalCheckoutDelegate {

  // case onAvailablePaymentMethodsLoad = 0
  public func primerHeadlessUniversalCheckoutDidLoadAvailablePaymentMethods(
    _ paymentMethods: [PrimerHeadlessUniversalCheckout.PaymentMethod]
  ) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onAvailablePaymentMethodsLoad
      .stringValue

    DispatchQueue.main.async {
      self.sendEvent(
        withName: rnCallbackName,
        body: ["availablePaymentMethods": paymentMethods.compactMap({ $0.toJsonObject() })])

      // The native SDK only fires `primerHeadlessUniversalCheckoutDidUpdateClientSession`
      // on subsequent updates, never on initial load. Read the current session via
      // `ComponentsClientSessionBridge` and synthesize the update event so JS receives
      // the initial session at startup. iOS < 15 has no bridge access; the JS-side
      // `onClientSessionUpdate` callback then fires only on subsequent updates.
      if self.implementedRNCallbacks?.isOnClientSessionUpdateImplemented == true,
         #available(iOS 15.0, *) {
        let bridge = ComponentsClientSessionBridge()
        if let initialClientSession = bridge.getClientSession() {
          let updateCallbackName = PrimerHeadlessUniversalCheckoutEvents.onClientSessionUpdate.stringValue
          do {
            let payload = try Self.makeClientSessionPayload(
              clientSession: initialClientSession,
              checkoutModules: bridge.getCheckoutModules(),
              paymentMethodOptions: bridge.getPaymentMethodOptions()
            )
            self.sendEvent(
              withName: updateCallbackName,
              body: [Self.clientSessionPayloadKey: payload])
          } catch {
            self.handleRNBridgeError(error, checkoutData: nil, stopOnDebug: true)
          }
        }
      }
    }
  }

  // case onTokenizationStart
  public func primerHeadlessUniversalCheckoutDidStartTokenization(for paymentMethodType: String) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onTokenizationStart.stringValue

    DispatchQueue.main.async {
      self.sendEvent(
        withName: rnCallbackName,
        body: ["paymentMethodType": paymentMethodType])
    }
  }

  // case onTokenizationSuccess
  public func primerHeadlessUniversalCheckoutDidTokenizePaymentMethod(
    _ paymentMethodTokenData: PrimerPaymentMethodTokenData,
    decisionHandler: @escaping (PrimerHeadlessUniversalCheckoutResumeDecision) -> Void
  ) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onTokenizationSuccess.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnTokenizationSuccessImplemented == true {
        self.primerDidTokenizePaymentMethodDecisionHandler = { (newClientToken, _) in
          DispatchQueue.main.async {
            if let newClientToken = newClientToken {
              decisionHandler(.continueWithNewClientToken(newClientToken))
            } else {
              decisionHandler(.complete())
            }
          }
        }

        do {
          let paymentMethodTokenJson = try paymentMethodTokenData.toJsonObject()
          self.sendEvent(
            withName: rnCallbackName,
            body: ["paymentMethodTokenData": paymentMethodTokenJson])

        } catch {
          self.handleRNBridgeError(error, checkoutData: nil, stopOnDebug: true)
        }
      } else {
        if self.settings?.paymentHandling == .manual {
          let err = RNTNativeError(
            errorId: "native-ios",
            errorDescription: "Callback [\(rnCallbackName)] is not implemented.",
            recoverySuggestion: "Callback [\(rnCallbackName)] must be implemented.")
          self.handleRNBridgeError(err, checkoutData: nil, stopOnDebug: false)
        }
      }
    }
  }

  // case onCheckoutResume
  public func primerHeadlessUniversalCheckoutDidResumeWith(
    _ resumeToken: String,
    decisionHandler: @escaping (PrimerHeadlessUniversalCheckoutResumeDecision) -> Void
  ) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onCheckoutResume.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnCheckoutResumeImplemented == true {
        self.primerDidResumeWithDecisionHandler = { (resumeToken, _) in
          DispatchQueue.main.async {
            if let resumeToken = resumeToken {
              decisionHandler(.continueWithNewClientToken(resumeToken))
            } else {
              decisionHandler(.complete())
            }
          }
        }

        self.sendEvent(
          withName: rnCallbackName,
          body: ["resumeToken": resumeToken])

      } else {
        if self.settings?.paymentHandling == .manual {
          let err = RNTNativeError(
            errorId: "native-ios",
            errorDescription: "Callback [\(rnCallbackName)] is not implemented.",
            recoverySuggestion: "Callback [\(rnCallbackName)] must be implemented.")
          self.handleRNBridgeError(err, checkoutData: nil, stopOnDebug: false)
        }
      }
    }
  }

  // case onCheckoutPending
  public func primerHeadlessUniversalCheckoutDidEnterResumePendingWithPaymentAdditionalInfo(
    _ additionalInfo: PrimerCheckoutAdditionalInfo?
  ) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onCheckoutPending.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnCheckoutPendingImplemented == true {
        do {
          let checkoutAdditionalInfoJson = try additionalInfo?.toJsonObject()
          self.sendEvent(withName: rnCallbackName, body: checkoutAdditionalInfoJson)
        } catch {
          let checkoutData = PrimerCheckoutData(payment: nil, additionalInfo: additionalInfo)
          self.handleRNBridgeError(error, checkoutData: checkoutData, stopOnDebug: true)
        }
      } else {
        let err = RNTNativeError(
          errorId: "native-ios",
          errorDescription: "Callback [\(rnCallbackName)] is not implemented.",
          recoverySuggestion: "Callback [\(rnCallbackName)] must be implemented.")

        let checkoutData = PrimerCheckoutData(payment: nil, additionalInfo: additionalInfo)
        self.handleRNBridgeError(err, checkoutData: checkoutData, stopOnDebug: false)
      }
    }
  }

  // case onCheckoutAdditionalInfo
  // swiftlint:disable function_body_length
  public func primerHeadlessUniversalCheckoutDidReceiveAdditionalInfo(
    _ additionalInfo: PrimerCheckoutAdditionalInfo?
  ) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onCheckoutAdditionalInfo.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnCheckoutAdditionalInfoImplemented == true {
        do {
          switch additionalInfo {
          case let info as ACHBankAccountCollectorAdditionalInfo:
            // Handled internally, nothing for merchant to handle
            let keyWindow = UIApplication
              .shared
              .connectedScenes
              .flatMap { ($0 as? UIWindowScene)?.windows ?? [] }
              .last { $0.isKeyWindow }
            DispatchQueue.main.async {
              if let rootViewController = keyWindow?.rootViewController {
                // Present over the top-most VC — root is already presenting the CC sheet modal.
                var presenter = rootViewController
                while let presented = presenter.presentedViewController {
                  presenter = presented
                }
                presenter.present(info.collectorViewController, animated: true, completion: nil)
              } else {
                let checkoutData = PrimerCheckoutData(payment: nil, additionalInfo: additionalInfo)
                self.handleRNBridgeError(
                  RNTNativeError(
                    errorId: "native-ios",
                    errorDescription:
                      "Failed to retrieve root view controller, cannot present Stripe view controller",
                    recoverySuggestion: nil
                  ),
                  checkoutData: checkoutData,
                  stopOnDebug: true
                )
              }
            }
            return
          case _ as ACHMandateAdditionalInfo:
            self.sendEvent(
              withName: rnCallbackName,
              body: try AchAdditionalInfoDisplayMandateRN().toJsonObject()
            )
          case let info as MultibancoCheckoutAdditionalInfo:
            self.sendEvent(
              withName: rnCallbackName,
              body: try MultibancoCheckoutAdditionalInfoRN(
                expiresAt: info.expiresAt,
                reference: info.reference,
                entity: info.entity
              ).toJsonObject()
            )
          case let info as PromptPayCheckoutAdditionalInfo:
            self.sendEvent(
              withName: rnCallbackName,
              body: try PromptPayCheckoutAdditionalInfoRN(
                expiresAt: info.expiresAt,
                qrCodeUrl: info.qrCodeUrl,
                qrCodeBase64: info.qrCodeBase64
              ).toJsonObject()
            )
          case let info as XenditCheckoutVoucherAdditionalInfo:
            self.sendEvent(
              withName: rnCallbackName,
              body: try XenditCheckoutVoucherAdditionalInfoRN(
                expiresAt: info.expiresAt,
                couponCode: info.couponCode,
                retailerName: info.retailerName
              ).toJsonObject()
            )
          default:
            self.sendEvent(
              withName: rnCallbackName,
              body: try additionalInfo?.toJsonObject()
            )
          }
        } catch {
          let checkoutData = PrimerCheckoutData(payment: nil, additionalInfo: additionalInfo)
          self.handleRNBridgeError(error, checkoutData: checkoutData, stopOnDebug: true)
        }
      } else {
        let err = RNTNativeError(
          errorId: "native-bridge",
          errorDescription: "Callback [\(rnCallbackName)] is not implemented.",
          recoverySuggestion: "Callback [\(rnCallbackName)] should be implemented.")

        let checkoutData = PrimerCheckoutData(payment: nil, additionalInfo: additionalInfo)
        self.handleRNBridgeError(err, checkoutData: checkoutData, stopOnDebug: false)
      }
    }
  }
  // swiftlint:enable function_body_length

  // case onError
  public func primerHeadlessUniversalCheckoutDidFail(
    withError err: Error, checkoutData: PrimerCheckoutData?
  ) {
    if self.implementedRNCallbacks?.isOnErrorImplemented == true {
      // Send the error message to the RN bridge.
      self.handleRNBridgeError(err, checkoutData: checkoutData, stopOnDebug: false)

    } else {
      // RN dev hasn't opted in on listening SDK errors.
      // Ignore!
    }
  }

  // case onCheckoutComplete
  public func primerHeadlessUniversalCheckoutDidCompleteCheckoutWithData(_ data: PrimerCheckoutData) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onCheckoutComplete.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnCheckoutCompleteImplemented == true {
        do {
          let checkoutJson = try data.toJsonObject()
          self.sendEvent(withName: rnCallbackName, body: checkoutJson)
        } catch {
          self.handleRNBridgeError(error, checkoutData: data, stopOnDebug: true)
        }
      } else {
        let err = RNTNativeError(
          errorId: "native-ios",
          errorDescription: "Callback [\(rnCallbackName)] is not implemented.",
          recoverySuggestion: "Callback [\(rnCallbackName)] must be implemented.")
        self.handleRNBridgeError(err, checkoutData: data, stopOnDebug: false)
      }
    }
  }

  // case onBeforeClientSessionUpdate
  public func primerHeadlessUniversalCheckoutWillUpdateClientSession() {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onBeforeClientSessionUpdate
      .stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnBeforeClientSessionUpdateImplemented == true {
        self.sendEvent(
          withName: rnCallbackName,
          body: nil)
      }
    }
  }

  // case onClientSessionUpdate
  public func primerHeadlessUniversalCheckoutDidUpdateClientSession(_ clientSession: PrimerClientSession) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onClientSessionUpdate.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnClientSessionUpdateImplemented == true {
        do {
          // Augment the SDK-provided `clientSession` with `checkoutModules` from the
          // bridge — these are not surfaced on the public `PrimerClientSession` type.
          var checkoutModules: [ComponentsCheckoutModule]?
          var paymentMethodOptions: [ComponentsPaymentMethodOption]?
          if #available(iOS 15.0, *) {
            let bridge = ComponentsClientSessionBridge()
            checkoutModules = bridge.getCheckoutModules()
            paymentMethodOptions = bridge.getPaymentMethodOptions()
          }
          let payload = try Self.makeClientSessionPayload(
            clientSession: clientSession,
            checkoutModules: checkoutModules,
            paymentMethodOptions: paymentMethodOptions
          )
          self.sendEvent(
            withName: rnCallbackName,
            body: [Self.clientSessionPayloadKey: payload])

        } catch {
          self.handleRNBridgeError(error, checkoutData: nil, stopOnDebug: true)
        }
      }
    }
  }

  private static let clientSessionPayloadKey = "clientSession"

  // Merges a `PrimerClientSession`'s JSON representation with `checkoutModules`
  // surfaced by `ComponentsClientSessionBridge`. The bridge returns a value-typed
  // `ComponentsCheckoutModule` parameter under SPI, so the parameter is `Any?` in
  // the public signature to avoid leaking SPI types into call-site availability.
  static func makeClientSessionPayload(
    clientSession: PrimerClientSession,
    checkoutModules: Any?,
    paymentMethodOptions: Any?
  ) throws -> [String: Any] {
    let json = try clientSession.toJsonObject()
    var dict = (json as? [String: Any]) ?? [:]

    if #available(iOS 15.0, *), let modules = checkoutModules as? [ComponentsCheckoutModule] {
      dict["checkoutModules"] = modules.map { module -> [String: Any] in
        var moduleDict: [String: Any] = ["type": module.type]
        if let options = module.options {
          moduleDict["options"] = options
        }
        return moduleDict
      }
    }
    if #available(iOS 15.0, *), let options = paymentMethodOptions as? [ComponentsPaymentMethodOption] {
      dict["paymentMethodOptions"] = options.reduce(into: [String: Any]()) { result, option in
        var optionDict: [String: Any] = [
          "networks": option.networks.reduce(into: [String: Any]()) { networks, network in
            networks[network.type] = network.surcharge.map { ["surcharge": ["amount": $0]] } ?? [:]
          }
        ]
        optionDict["surcharge"] = option.surcharge.map { ["amount": $0] }
        result[option.type] = optionDict
      }
    }
    return dict
  }

  // case onBeforePaymentCreate
  public func primerHeadlessUniversalCheckoutWillCreatePaymentWithData(
    _ data: PrimerCheckoutPaymentMethodData,
    decisionHandler: @escaping (PrimerPaymentCreationDecision) -> Void
  ) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onBeforePaymentCreate.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnBeforePaymentCreateImplemented == true {
        self.primerWillCreatePaymentWithDataDecisionHandler = { errorMessage in
          DispatchQueue.main.async {
            if let errorMessage = errorMessage {
              decisionHandler(
                .abortPaymentCreation(withErrorMessage: errorMessage.isEmpty ? nil : errorMessage))
            } else {
              decisionHandler(.continuePaymentCreation())
            }
          }
        }

        do {
          let checkoutPaymentmethodJson =
            try data
            .toPrimerCheckoutPaymentMethodDataRN()
            .toJsonObject()
          self.sendEvent(
            withName: rnCallbackName,
            body: checkoutPaymentmethodJson)

        } catch {
          self.handleRNBridgeError(error, checkoutData: nil, stopOnDebug: true)
        }

      } else {
        // 'primerHeadlessUniversalCheckoutWillCreatePaymentWithData' hasn't
        // been implemented on the RN side, continue the payment flow.
        decisionHandler(.continuePaymentCreation())
      }
    }
  }

}

extension RNTPrimerHeadlessUniversalCheckout: PrimerHeadlessUniversalCheckoutUIDelegate {

  // onPreparationStart
  public func primerHeadlessUniversalCheckoutUIDidStartPreparation(for paymentMethodType: String) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onPreparationStart.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnPreparationStartImplemented == true {
        self.sendEvent(
          withName: rnCallbackName,
          body: ["paymentMethodType": paymentMethodType])
      }
    }
  }

  public func primerHeadlessUniversalCheckoutUIDidShowPaymentMethod(for paymentMethodType: String) {
    let rnCallbackName = PrimerHeadlessUniversalCheckoutEvents.onPaymentMethodShow.stringValue

    DispatchQueue.main.async {
      if self.implementedRNCallbacks?.isOnPaymentMethodShowImplemented == true {
        self.sendEvent(
          withName: rnCallbackName,
          body: ["paymentMethodType": paymentMethodType])
      }
    }
  }
}
// swiftlint:enable file_length
