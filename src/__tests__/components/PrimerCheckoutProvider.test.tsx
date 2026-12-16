// @ts-expect-error -- React 19 concurrent act environment
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../../specs/NativePrimer', () => ({
  __esModule: true,
  default: {
    setupAnalyticsLoggingBridge: jest.fn().mockResolvedValue(undefined),
    trackAnalyticsEvent: jest.fn().mockResolvedValue(undefined),
    sendLog: jest.fn().mockResolvedValue(undefined),
    sendErrorLog: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock(
  'react-native',
  () => {
    const mockAddListener = jest.fn().mockImplementation(() => ({ remove: jest.fn() }));
    return {
      Platform: { OS: 'android', select: (o: any) => o.android ?? o.default },
      useColorScheme: () => 'light',
      NativeModules: {
        PrimerHeadlessUniversalCheckout: {
          startWithClientToken: jest.fn(),
          cleanUp: jest.fn(),
          setImplementedRNCallbacks: jest.fn().mockResolvedValue(undefined),
        },
        RNTPrimerHeadlessUniversalCheckoutRawDataManager: {
          configure: jest.fn(),
          listRequiredInputElementTypes: jest.fn(),
          setRawData: jest.fn(),
          submit: jest.fn(),
          cleanUp: jest.fn(),
        },
        RNPrimerHeadlessUniversalCheckoutVaultManager: {
          configure: jest.fn().mockResolvedValue(undefined),
          fetchVaultedPaymentMethods: jest.fn().mockResolvedValue({ paymentMethods: [] }),
          deleteVaultedPaymentMethod: jest.fn(),
          validate: jest.fn(),
          startPaymentFlow: jest.fn().mockResolvedValue(undefined),
          startPaymentFlowWithAdditionalData: jest.fn().mockResolvedValue(undefined),
          requiresVaultedCardCvv: jest.fn().mockResolvedValue(false),
        },
        RNTPrimerHeadlessUniversalCheckoutAssetsManager: {
          getCardNetworkImage: jest.fn(),
        },
        RNTPrimerHeadlessUniversalCheckoutBanksComponent: {
          configure: jest.fn().mockResolvedValue(undefined),
          start: jest.fn(),
          submit: jest.fn(),
          onBankSelected: jest.fn(),
          onBankFilterChange: jest.fn(),
        },
      },
      NativeEventEmitter: jest.fn().mockImplementation(() => ({
        addListener: mockAddListener,
        removeAllListeners: jest.fn(),
      })),
      __mockAddListener: mockAddListener,
    };
  },
  { virtual: true }
);

import { createElement } from 'react';
// @ts-expect-error -- react-test-renderer has no types for React 19
import renderer, { act } from 'react-test-renderer';
import { PrimerCheckoutProvider } from '../../Components/PrimerCheckoutProvider';
import AssetsManager from '../../HeadlessUniversalCheckout/Managers/AssetsManager';
import { usePrimerColorScheme, usePrimerTheme } from '../../Components/internal/theme';
import { usePrimerCheckout } from '../../Components/hooks/usePrimerCheckout';
import { PrimerError } from '../../models/PrimerError';
import type { PrimerCheckoutContextValue } from '../../Components/types/PrimerCheckoutProviderTypes';

const rnMock = require('react-native');
const nativeModule = rnMock.NativeModules.PrimerHeadlessUniversalCheckout;
const vaultModule = rnMock.NativeModules.RNPrimerHeadlessUniversalCheckoutVaultManager;
const rawNative = rnMock.NativeModules.RNTPrimerHeadlessUniversalCheckoutRawDataManager;
const banksModule = rnMock.NativeModules.RNTPrimerHeadlessUniversalCheckoutBanksComponent;
const assetsModule = rnMock.NativeModules.RNTPrimerHeadlessUniversalCheckoutAssetsManager;
const mockAddListener: jest.Mock = rnMock.__mockAddListener;

function findListener(eventName: string): ((...args: any[]) => void) | undefined {
  const call = mockAddListener.mock.calls.find((c: any[]) => c[0] === eventName);
  return call?.[1];
}

function TestConsumer({ onContext }: { onContext: (ctx: PrimerCheckoutContextValue) => void }) {
  const ctx = usePrimerCheckout();
  onContext(ctx);
  return null;
}

function flushPromises() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('PrimerCheckoutProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    nativeModule.startWithClientToken.mockResolvedValue({
      availablePaymentMethods: [
        {
          paymentMethodType: 'PAYMENT_CARD',
          paymentMethodManagerCategories: ['RAW_DATA'],
          supportedPrimerSessionIntents: ['CHECKOUT'],
        },
      ],
    });
    nativeModule.cleanUp.mockResolvedValue(undefined);
    nativeModule.setImplementedRNCallbacks.mockResolvedValue(undefined);
  });

  it('provides isReady=false initially then true after init', async () => {
    const captures: PrimerCheckoutContextValue[] = [];

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captures.push(ctx);
            },
          })
        )
      );
      await flushPromises();
    });

    expect(captures[0]!.isReady).toBe(false);
    expect(captures[0]!.error).toBeNull();
    expect(captures[0]!.availablePaymentMethods).toEqual([]);

    const last = captures[captures.length - 1]!;
    expect(last.isReady).toBe(true);
    expect(last.availablePaymentMethods).toHaveLength(1);
    expect(last.availablePaymentMethods[0]!.paymentMethodType).toBe('PAYMENT_CARD');
  });

  it('has the accepted card networks in its first ready state', async () => {
    const networks = jest
      .spyOn(AssetsManager.prototype, 'getOrderedAllowedCardNetworks')
      .mockResolvedValue(['VISA', 'MASTERCARD']);
    const captures: PrimerCheckoutContextValue[] = [];

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, { onContext: (ctx: PrimerCheckoutContextValue) => captures.push(ctx) })
        )
      );
      await flushPromises();
    });
    networks.mockRestore();

    expect(captures.find((ctx) => ctx.isReady)?.acceptedCardNetworks).toEqual(['VISA', 'MASTERCARD']);
  });

  it('sets error on init failure', async () => {
    nativeModule.startWithClientToken.mockRejectedValue(new Error('init failed'));

    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    expect(captured!.isReady).toBe(false);
    expect(captured!.error).toBeTruthy();
  });

  it('calls cleanUp on unmount', async () => {
    let root: renderer.ReactTestRenderer;

    await act(async () => {
      root = renderer.create(createElement(PrimerCheckoutProvider, { clientToken: 'token-1' }, null));
      await flushPromises();
    });

    await act(async () => {
      root!.unmount();
    });

    expect(nativeModule.cleanUp).toHaveBeenCalled();
  });

  it('re-initializes when clientToken changes', async () => {
    let captured: PrimerCheckoutContextValue | undefined;
    let root: renderer.ReactTestRenderer;

    await act(async () => {
      root = renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    expect(nativeModule.startWithClientToken).toHaveBeenCalledTimes(1);
    expect(captured!.isReady).toBe(true);

    await act(async () => {
      root!.update(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-2' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    expect(nativeModule.startWithClientToken).toHaveBeenCalledTimes(2);
    expect(nativeModule.cleanUp).toHaveBeenCalled();
  });

  it('clears isLoadingResources when no payment methods are configured', async () => {
    // startWithClientToken resolves with an empty list — nothing to fetch.
    nativeModule.startWithClientToken.mockResolvedValue({ availablePaymentMethods: [] });

    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    // Should settle — not hang on isLoadingResources: true forever.
    expect(captured!.isReady).toBe(true);
    expect(captured!.availablePaymentMethods).toEqual([]);
    expect(captured!.isLoadingResources).toBe(false);
    expect(captured!.paymentMethodResources).toEqual([]);
  });

  it('sets isLoadingResources: true atomically when onAvailablePaymentMethodsLoad fires post-ready', async () => {
    const captures: PrimerCheckoutContextValue[] = [];

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captures.push(ctx);
            },
          })
        )
      );
      await flushPromises();
    });

    // Simulate native firing onAvailablePaymentMethodsLoad with a new list (e.g. after a
    // client-session update). Assert no frame has the combination of new methods +
    // previous resources + isLoadingResources: false (which would render stale data).
    const listener = findListener('onAvailablePaymentMethodsLoad');
    expect(listener).toBeDefined();

    captures.length = 0;
    await act(async () => {
      listener!({
        availablePaymentMethods: [
          {
            paymentMethodType: 'KLARNA',
            paymentMethodManagerCategories: ['NATIVE_UI'],
            supportedPrimerSessionIntents: ['CHECKOUT'],
          },
          {
            paymentMethodType: 'PAYPAL',
            paymentMethodManagerCategories: ['NATIVE_UI'],
            supportedPrimerSessionIntents: ['CHECKOUT'],
          },
        ],
      });
    });

    // Every captured frame where the new method list is present should have
    // isLoadingResources: true — no stale-data window.
    const framesWithNewList = captures.filter((c) =>
      c.availablePaymentMethods.some((m) => m.paymentMethodType === 'KLARNA')
    );
    expect(framesWithNewList.length).toBeGreaterThan(0);
    for (const frame of framesWithNewList) {
      if (frame.isLoadingResources) continue; // fetch in flight — fine
      // If loading is false, the resources must correspond to the new list
      // (no stale state from before the list changed).
      expect(frame.paymentMethodResources.length).toBeLessThanOrEqual(frame.availablePaymentMethods.length);
    }
    // And the first frame after the list change must be in the loading state.
    expect(framesWithNewList[0]!.isLoadingResources).toBe(true);
  });
});

describe('PrimerCheckoutProvider native event callbacks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    nativeModule.startWithClientToken.mockResolvedValue({
      availablePaymentMethods: [
        {
          paymentMethodType: 'PAYMENT_CARD',
          paymentMethodManagerCategories: ['RAW_DATA'],
          supportedPrimerSessionIntents: ['CHECKOUT'],
        },
      ],
    });
    nativeModule.cleanUp.mockResolvedValue(undefined);
    nativeModule.setImplementedRNCallbacks.mockResolvedValue(undefined);
  });

  it('forwards onError to merchant callback and sets error in context', async () => {
    const onError = jest.fn();
    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1', onError },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    expect(captured!.error).toBeNull();

    const listener = findListener('onError');
    expect(listener).toBeDefined();

    const errorData = {
      error: {
        errorId: 'err-1',
        errorCode: 'E001',
        description: 'Something went wrong',
        recoverySuggestion: 'Try again',
        diagnosticsId: 'diag-1',
      },
      checkoutData: null,
    };

    await act(async () => {
      listener!(errorData);
    });

    expect(onError).toHaveBeenCalled();
    // Post-init errors land in paymentOutcome; `error` is reserved for init failures.
    expect(captured!.paymentOutcome).toEqual({
      status: 'error',
      error: expect.objectContaining({ errorId: 'err-1' }),
      data: null,
    });
    expect(captured!.error).toBeNull();
  });

  it('updates clientSession in context on onClientSessionUpdate', async () => {
    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    expect(captured!.clientSession).toBeNull();

    const listener = findListener('onClientSessionUpdate');
    expect(listener).toBeDefined();

    const session = { customerId: 'cust_123', currencyCode: 'USD', totalAmount: 1000 };

    await act(async () => {
      listener!({ clientSession: session });
    });

    expect(captured!.clientSession).toEqual(session);
  });

  it.each([
    ['onTokenizationSuccess', { paymentMethodTokenData: { token: 'tok_123', paymentInstrumentType: 'PAYMENT_CARD' } }],
    ['onBeforePaymentCreate', { paymentMethodType: 'PAYMENT_CARD', paymentMethod: 'PAYMENT_CARD' }],
  ] as const)('forwards %s to merchant callback', async (callbackName, payload) => {
    const callback = jest.fn();

    await act(async () => {
      renderer.create(
        createElement(PrimerCheckoutProvider, { clientToken: 'token-1', [callbackName]: callback }, null)
      );
      await flushPromises();
    });

    const listener = findListener(callbackName);
    expect(listener).toBeDefined();

    await act(async () => {
      listener!(payload);
    });

    expect(callback).toHaveBeenCalled();
  });

  it('uses latest callback ref without re-initializing', async () => {
    const onCheckoutComplete1 = jest.fn();
    const onCheckoutComplete2 = jest.fn();
    let root: renderer.ReactTestRenderer;

    await act(async () => {
      root = renderer.create(
        createElement(PrimerCheckoutProvider, { clientToken: 'token-1', onCheckoutComplete: onCheckoutComplete1 }, null)
      );
      await flushPromises();
    });

    await act(async () => {
      root!.update(
        createElement(PrimerCheckoutProvider, { clientToken: 'token-1', onCheckoutComplete: onCheckoutComplete2 }, null)
      );
      await flushPromises();
    });

    expect(nativeModule.startWithClientToken).toHaveBeenCalledTimes(1);

    const listener = findListener('onCheckoutComplete');
    const checkoutData = { payment: { id: 'pay_456' } };

    await act(async () => {
      listener!(checkoutData);
    });

    expect(onCheckoutComplete1).not.toHaveBeenCalled();
    expect(onCheckoutComplete2).toHaveBeenCalledWith(checkoutData);
  });
});

describe('PrimerCheckoutProvider card network selection', () => {
  const CARD = { cardNumber: '5555555555554444', expiryDate: '03/30', cvv: '123' };

  const COBADGE_BIN_DATA = {
    preferred: { network: 'MASTERCARD', displayName: 'Mastercard' },
    alternatives: [{ network: 'CARTES_BANCAIRES', displayName: 'Cartes Bancaires' }],
    status: 'COMPLETE',
    firstDigits: '55555555',
  };

  function lastRawPayload() {
    const calls = rawNative.setRawData.mock.calls;
    return JSON.parse(calls[calls.length - 1][0]);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    nativeModule.startWithClientToken.mockResolvedValue({
      availablePaymentMethods: [
        {
          paymentMethodType: 'PAYMENT_CARD',
          paymentMethodManagerCategories: ['RAW_DATA'],
          supportedPrimerSessionIntents: ['CHECKOUT'],
        },
      ],
    });
    nativeModule.cleanUp.mockResolvedValue(undefined);
    nativeModule.setImplementedRNCallbacks.mockResolvedValue(undefined);
    rawNative.configure.mockResolvedValue(null);
    rawNative.listRequiredInputElementTypes.mockResolvedValue({ inputElementTypes: [] });
    rawNative.setRawData.mockResolvedValue(null);
    rawNative.cleanUp.mockResolvedValue(null);
  });

  async function setupCardForm(): Promise<() => PrimerCheckoutContextValue> {
    let latest: PrimerCheckoutContextValue | undefined;
    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              latest = ctx;
            },
          })
        )
      );
      await flushPromises();
    });
    await act(async () => {
      latest!.setActiveMethod('PAYMENT_CARD');
      await flushPromises();
    });
    return () => latest!;
  }

  it('merges the picked network into every subsequent card payload', async () => {
    const ctx = await setupCardForm();

    await act(async () => {
      await ctx().setRawData(CARD);
    });
    expect(lastRawPayload().cardNetwork).toBeUndefined();

    await act(async () => {
      await ctx().selectCardNetwork('CARTES_BANCAIRES');
    });
    expect(lastRawPayload()).toEqual({ ...CARD, cardNetwork: 'CARTES_BANCAIRES' });
    expect(ctx().selectedCardNetwork).toBe('CARTES_BANCAIRES');

    await act(async () => {
      await ctx().setRawData({ ...CARD, cvv: '99' });
    });
    expect(lastRawPayload()).toEqual({ ...CARD, cvv: '99', cardNetwork: 'CARTES_BANCAIRES' });
  });

  it('shows the latest pick when an earlier one finishes last', async () => {
    const ctx = await setupCardForm();
    await act(async () => {
      await ctx().setRawData(CARD);
    });
    const finishers: Array<() => void> = [];
    const deferred = () => new Promise((resolve) => finishers.push(() => resolve(null)));
    rawNative.setRawData.mockImplementationOnce(deferred).mockImplementationOnce(deferred);

    await act(async () => {
      const first = ctx().selectCardNetwork('CARTES_BANCAIRES');
      const second = ctx().selectCardNetwork('VISA');
      await flushPromises();
      finishers[1]?.();
      await second;
      finishers[0]?.();
      await first;
    });

    expect(ctx().selectedCardNetwork).toBe('VISA');
  });

  it('keeps the pick while it stays among detected networks', async () => {
    const ctx = await setupCardForm();
    await act(async () => {
      await ctx().setRawData(CARD);
      await ctx().selectCardNetwork('CARTES_BANCAIRES');
    });

    const onBinDataChange = findListener('onBinDataChange');
    expect(onBinDataChange).toBeDefined();
    const callsBefore = rawNative.setRawData.mock.calls.length;

    await act(async () => {
      onBinDataChange!(COBADGE_BIN_DATA);
      await flushPromises();
    });

    expect(ctx().selectedCardNetwork).toBe('CARTES_BANCAIRES');
    expect(rawNative.setRawData.mock.calls.length).toBe(callsBefore);
  });

  it('clears the pick and strips it from the payload when the PAN no longer detects it', async () => {
    const ctx = await setupCardForm();
    await act(async () => {
      await ctx().setRawData(CARD);
      await ctx().selectCardNetwork('CARTES_BANCAIRES');
    });
    expect(lastRawPayload().cardNetwork).toBe('CARTES_BANCAIRES');

    const onBinDataChange = findListener('onBinDataChange');
    await act(async () => {
      onBinDataChange!({
        preferred: { network: 'VISA', displayName: 'Visa' },
        alternatives: [],
        status: 'COMPLETE',
        firstDigits: '41111111',
      });
      await flushPromises();
    });

    expect(ctx().selectedCardNetwork).toBeNull();
    expect(lastRawPayload()).toEqual(CARD);

    await act(async () => {
      await ctx().setRawData({ ...CARD, cardNumber: '4111111111111111' });
    });
    expect(lastRawPayload()).toEqual({ ...CARD, cardNumber: '4111111111111111' });
  });

  it('does not re-send again when binData re-fires after the clear (no feedback loop)', async () => {
    const ctx = await setupCardForm();
    await act(async () => {
      await ctx().setRawData(CARD);
      await ctx().selectCardNetwork('CARTES_BANCAIRES');
    });

    const onBinDataChange = findListener('onBinDataChange');
    const visaOnly = {
      preferred: { network: 'VISA', displayName: 'Visa' },
      alternatives: [],
      status: 'COMPLETE',
      firstDigits: '41111111',
    };

    await act(async () => {
      onBinDataChange!(visaOnly);
      await flushPromises();
    });
    const callsAfterClear = rawNative.setRawData.mock.calls.length;

    // The strip re-send makes native re-validate and re-emit binData — simulate the echo.
    await act(async () => {
      onBinDataChange!(visaOnly);
      await flushPromises();
    });

    expect(rawNative.setRawData.mock.calls.length).toBe(callsAfterClear);
    expect(ctx().selectedCardNetwork).toBeNull();
  });
});

describe('PrimerCheckoutProvider — requiresVaultedCardCvv flag wiring', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    nativeModule.startWithClientToken.mockResolvedValue({
      availablePaymentMethods: [
        {
          paymentMethodType: 'PAYMENT_CARD',
          paymentMethodManagerCategories: ['RAW_DATA'],
          supportedPrimerSessionIntents: ['CHECKOUT'],
        },
      ],
    });
    nativeModule.cleanUp.mockResolvedValue(undefined);
    nativeModule.setImplementedRNCallbacks.mockResolvedValue(undefined);
    vaultModule.configure.mockResolvedValue(undefined);
    vaultModule.fetchVaultedPaymentMethods.mockResolvedValue({ paymentMethods: [] });
    vaultModule.requiresVaultedCardCvv.mockResolvedValue(false);
    rawNative.configure.mockResolvedValue(undefined);
    rawNative.listRequiredInputElementTypes.mockResolvedValue([]);
    rawNative.cleanUp.mockResolvedValue(undefined);
    rawNative.submit.mockResolvedValue(undefined);
  });

  it('reads the flag once after vm.configure() resolves and propagates true through context', async () => {
    vaultModule.requiresVaultedCardCvv.mockResolvedValue(true);
    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
      await flushPromises();
    });

    expect(vaultModule.configure).toHaveBeenCalledTimes(1);
    expect(vaultModule.requiresVaultedCardCvv).toHaveBeenCalledTimes(1);
    expect(captured!.requiresVaultedCardCvv).toBe(true);
  });

  it('looks up a saved card logo by its BIN network when the network is missing', async () => {
    vaultModule.fetchVaultedPaymentMethods.mockResolvedValue({
      paymentMethods: [
        { id: 'vault-1', paymentMethodType: 'PAYMENT_CARD', paymentInstrumentData: { binData: { network: 'VISA' } } },
      ],
    });
    assetsModule.getCardNetworkImage.mockResolvedValue({ cardNetworkImageURL: 'file:///visa.png' });

    const ctx = await renderReady();

    expect(ctx().vaultedIconUrisById['vault-1']).toBe('file:///visa.png');
  });

  it('routes payFromVault to startPaymentFlow without additional data when none is supplied', async () => {
    vaultModule.startPaymentFlow.mockResolvedValue(undefined);
    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    await act(async () => {
      await captured!.payFromVault('vault-1');
      await flushPromises();
    });

    expect(vaultModule.startPaymentFlow).toHaveBeenCalledWith('vault-1');
    expect(vaultModule.startPaymentFlowWithAdditionalData).not.toHaveBeenCalled();
  });

  it('marks a saved card payment until the outcome is cleared', async () => {
    vaultModule.startPaymentFlow.mockResolvedValue(undefined);
    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    await act(async () => {
      await captured!.payFromVault('vault-1');
      await flushPromises();
    });
    expect(captured!.isVaultedPayment).toBe(true);

    act(() => captured!.clearPaymentOutcome());
    expect(captured!.isVaultedPayment).toBe(false);
  });

  it('routes payFromVault to startPaymentFlowWithAdditionalData when CVV is supplied', async () => {
    vaultModule.startPaymentFlowWithAdditionalData.mockResolvedValue(undefined);
    let captured: PrimerCheckoutContextValue | undefined;

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captured = ctx;
            },
          })
        )
      );
      await flushPromises();
    });

    await act(async () => {
      await captured!.payFromVault('vault-1', { cvv: '123' });
      await flushPromises();
    });

    expect(vaultModule.startPaymentFlowWithAdditionalData).toHaveBeenCalledWith(
      'vault-1',
      JSON.stringify({ cvv: '123' })
    );
    expect(vaultModule.startPaymentFlow).not.toHaveBeenCalled();
  });

  // --- Bank-selection re-entry (ORC-6514 permanent-spinner fix) ---
  // The provide effect is keyed on `activeBanksMethod`, so re-selecting the SAME method only
  // re-fetches once the flow has been disarmed (`stopBanks`) — which is what MethodSelectionScreen
  // fires on return to the method list.
  async function renderReady(): Promise<() => PrimerCheckoutContextValue> {
    const captures: PrimerCheckoutContextValue[] = [];
    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1' },
          createElement(TestConsumer, {
            onContext: (ctx: PrimerCheckoutContextValue) => {
              captures.push(ctx);
            },
          })
        )
      );
      await flushPromises();
    });
    return () => captures[captures.length - 1]!;
  }

  it('startBanks provides the redirect component and fills the issuer list on banksRetrieved', async () => {
    const ctx = await renderReady();
    const before = mockAddListener.mock.calls.length;

    await act(async () => {
      await ctx().startBanks('ADYEN_IDEAL');
      await flushPromises();
    });

    expect(banksModule.configure).toHaveBeenCalledWith('ADYEN_IDEAL');
    expect(banksModule.start).toHaveBeenCalledTimes(1);
    expect(ctx().isBanksLoading).toBe(true);

    const onStep = mockAddListener.mock.calls.slice(before).find((c: any[]) => c[0] === 'onStep')?.[1];
    expect(onStep).toBeDefined();
    await act(async () => {
      onStep!({ stepName: 'banksRetrieved', banks: [{ id: 'ing', name: 'ING' }] });
      await flushPromises();
    });

    expect(ctx().banks).toEqual([{ id: 'ing', name: 'ING' }]);
    expect(ctx().isBanksLoading).toBe(false);
  });

  it('re-selecting the same method re-fetches only after disarm (the spinner fix)', async () => {
    const ctx = await renderReady();
    const before = mockAddListener.mock.calls.length;

    await act(async () => {
      await ctx().startBanks('ADYEN_IDEAL');
      await flushPromises();
    });
    expect(banksModule.configure).toHaveBeenCalledTimes(1);
    expect(banksModule.start).toHaveBeenCalledTimes(1);

    // Re-arm the SAME method without disarm: the effect dep is unchanged, so nothing re-runs.
    // This is the original bug — an empty list + spinner that never refreshes.
    await act(async () => {
      await ctx().startBanks('ADYEN_IDEAL');
      await flushPromises();
    });
    expect(banksModule.configure).toHaveBeenCalledTimes(1);
    expect(banksModule.start).toHaveBeenCalledTimes(1);

    const onStep = mockAddListener.mock.calls.slice(before).find((c: any[]) => c[0] === 'onStep')?.[1];
    await act(async () => {
      onStep!({ stepName: 'banksRetrieved', banks: [{ id: 'ing', name: 'ING' }] });
      await flushPromises();
    });
    expect(ctx().banks).toHaveLength(1);

    // Disarm (what MethodSelectionScreen does on return to the list), then re-arm the same method.
    await act(async () => {
      ctx().stopBanks();
      await flushPromises();
    });
    expect(ctx().banks).toEqual([]);
    expect(ctx().selectedBankId).toBeNull();
    expect(ctx().isBanksLoading).toBe(false);
    await act(async () => {
      await ctx().startBanks('ADYEN_IDEAL');
      await flushPromises();
    });
    expect(banksModule.configure).toHaveBeenCalledTimes(2);
    expect(banksModule.start).toHaveBeenCalledTimes(2);
  });

  it('surfaces a component error that arrives after submit (listener not torn down by submit)', async () => {
    const ctx = await renderReady();
    const before = mockAddListener.mock.calls.length;
    await act(async () => {
      await ctx().startBanks('ADYEN_IDEAL');
      await flushPromises();
    });
    const onError = mockAddListener.mock.calls.slice(before).find((c: any[]) => c[0] === 'onError')?.[1];
    expect(onError).toBeDefined();

    await act(async () => {
      await ctx().submitBanks();
      await flushPromises();
    });
    // A tokenisation/redirect failure arriving after submit still yields an error outcome.
    await act(async () => {
      onError!(new PrimerError('bank-error', 'bank-error', 'boom', undefined, undefined));
      await flushPromises();
    });
    expect(ctx().paymentOutcome?.status).toBe('error');
  });

  it('applies a changed theme prop to the tokens it provides', async () => {
    // Regression: tokens were built with useState(() => ...), which runs once, so a
    // merchant swapping theme at runtime kept the first theme for the whole session.
    const seen: string[] = [];

    function ThemeProbe() {
      seen.push(usePrimerTheme().colors.brand);
      return null;
    }

    let root: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1', theme: { light: { colors: { brand: '#111111' } } } },
          createElement(ThemeProbe)
        )
      );
      await flushPromises();
    });

    expect(seen[seen.length - 1]).toBe('#111111');

    await act(async () => {
      root!.update(
        createElement(
          PrimerCheckoutProvider,
          { clientToken: 'token-1', theme: { light: { colors: { brand: '#222222' } } } },
          createElement(ThemeProbe)
        )
      );
      await flushPromises();
    });

    expect(seen[seen.length - 1]).toBe('#222222');
  });

  it('hands components the dark tokens when appearanceMode is DARK', async () => {
    let seen: { brand: string; scheme: string } | undefined;

    function Probe() {
      seen = { brand: usePrimerTheme().colors.brand, scheme: usePrimerColorScheme() };
      return null;
    }

    await act(async () => {
      renderer.create(
        createElement(
          PrimerCheckoutProvider,
          {
            clientToken: 'token-1',
            settings: { uiOptions: { appearanceMode: 'DARK' } },
            theme: { light: { colors: { brand: '#111111' } }, dark: { colors: { brand: '#222222' } } },
          },
          createElement(Probe)
        )
      );
      await flushPromises();
    });

    // The phone is light in this suite, so only the setting can make it dark.
    expect(seen).toEqual({ brand: '#222222', scheme: 'dark' });
  });

  async function selectCard(ctx: () => PrimerCheckoutContextValue) {
    await act(async () => {
      ctx().setActiveMethod('PAYMENT_CARD');
      await flushPromises();
    });
  }

  it('is in flight from a card submit until the outcome', async () => {
    const ctx = await renderReady();
    await selectCard(ctx);
    await act(async () => {
      await ctx().submit();
    });
    expect(ctx().isPaymentInFlight).toBe(true);

    await act(async () => {
      findListener('onCheckoutComplete')!({ payment: { id: 'pay_1', status: 'SUCCESS' } });
    });
    expect(ctx().isPaymentInFlight).toBe(false);
  });

  it('is not in flight for a payment method other than card', async () => {
    const ctx = await renderReady();
    await act(async () => {
      ctx().setActiveMethod('ADYEN_BLIK');
      await flushPromises();
    });
    await act(async () => {
      await ctx().submit();
    });

    expect(ctx().isPaymentInFlight).toBe(false);
  });

  it('is not in flight when the card submit itself is rejected', async () => {
    rawNative.submit.mockRejectedValueOnce(new Error('bridge down'));
    const ctx = await renderReady();
    await selectCard(ctx);

    await act(async () => {
      await expect(ctx().submit()).rejects.toThrow('bridge down');
    });

    expect(ctx().isPaymentInFlight).toBe(false);
  });

  it('is in flight from a saved card payment, and not once its start is rejected', async () => {
    const ctx = await renderReady();
    await act(async () => {
      await ctx().payFromVault('vault-1');
    });
    expect(ctx().isPaymentInFlight).toBe(true);

    vaultModule.startPaymentFlow.mockRejectedValueOnce(
      new PrimerError('vault-failed', 'vault-failed', 'Vault failed', undefined, undefined)
    );
    await act(async () => {
      await ctx().payFromVault('vault-1');
    });
    expect(ctx().isPaymentInFlight).toBe(false);
  });
});
