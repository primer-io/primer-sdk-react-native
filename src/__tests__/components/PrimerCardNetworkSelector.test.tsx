// @ts-expect-error -- React 19 concurrent act environment
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

import { createElement } from 'react';
import { StyleSheet } from 'react-native';
// @ts-expect-error -- react-test-renderer has no types for React 19
import renderer, { act } from 'react-test-renderer';
import { PrimerCardNetworkSelector } from '../../Components/PrimerCardNetworkSelector';
import { InputFieldAnchorContext } from '../../Components/internal/inputFieldAnchor';
import { Popover, type PopoverAnchor } from '../../Components/internal/Popover';
import type { CardNetworkSelectorPosition, CardNetworkSelectorStyle } from '../../models/PrimerSettings';

const mockSelectNetwork = jest.fn().mockResolvedValue(undefined);
let mockSelectorOptions: {
  networkSelectorStyle?: CardNetworkSelectorStyle;
  networkSelectorPosition?: CardNetworkSelectorPosition;
} = {};

jest.mock('../../Components/hooks/usePrimerCardNetworkSelection', () => ({
  usePrimerCardNetworkSelection: () => ({
    availableNetworks: [
      { identifier: 'VISA', displayName: 'Visa' },
      { identifier: 'CARTES_BANCAIRES', displayName: 'Cartes Bancaires' },
    ],
    displayedIdentifier: 'VISA',
    isSelectorVisible: true,
    isDualBadge: false,
    selectNetwork: mockSelectNetwork,
  }),
}));

jest.mock('../../Components/hooks/usePrimerCheckout', () => ({
  usePrimerCheckout: () => ({ settings: { uiOptions: { cardFormUIOptions: mockSelectorOptions } } }),
}));

jest.mock('../../Components/internal/CardNetworkBadge', () => ({ CardNetworkBadge: () => null }));

beforeEach(() => {
  mockSelectorOptions = {};
  mockSelectNetwork.mockClear();
});

const selector = { x: 280, y: 317, width: 79, height: 24 };
const field = { x: 16, y: 300, width: 343, height: 58 };

const inWindow = (rect: PopoverAnchor) => ({
  measureInWindow: (onMeasured: (x: number, y: number, width: number, height: number) => void) =>
    onMeasured(rect.x, rect.y, rect.width, rect.height),
});

function openMenu(fieldRef: { current: unknown } | null) {
  let tree: any;
  act(() => {
    const element = createElement(PrimerCardNetworkSelector, { testID: 'selector' });
    tree = renderer.create(createElement(InputFieldAnchorContext.Provider, { value: fieldRef as any }, element), {
      createNodeMock: () => inWindow(selector),
    });
  });
  act(() => tree.root.findByProps({ testID: 'selector-trigger' }).props.onPress());
  return tree;
}

const menuAnchor = (tree: any) => tree.root.findByType(Popover).props.anchor;

const menuLeft = (tree: any) =>
  tree.root
    .findByType(Popover)
    .findAll((node: any) => node.type === 'View')
    .map((node: any) => StyleSheet.flatten(node.props.style))
    .find((style: any) => style?.position === 'absolute').left;

describe('PrimerCardNetworkSelector menu', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    Object.assign(globalThis, {
      requestAnimationFrame: (onFrame: () => void) => setTimeout(onFrame, 16),
      cancelAnimationFrame: (frame: ReturnType<typeof setTimeout>) => clearTimeout(frame),
    });
  });
  afterEach(() => jest.useRealTimers());

  it('opens below the field, ending at its right edge', () => {
    const tree = openMenu({ current: inWindow(field) });

    expect(menuAnchor(tree)).toEqual(field);
    expect(menuLeft(tree)).toBe(field.x + field.width - 250);
  });

  it('opens below the field, starting at its left edge, with the START position', () => {
    mockSelectorOptions = { networkSelectorPosition: 'START' };
    const indentedField = { ...field, x: 24, width: 327 };

    expect(menuLeft(openMenu({ current: inWindow(indentedField) }))).toBe(indentedField.x);
  });

  it('opens below the selector outside a field', () => {
    expect(menuAnchor(openMenu(null))).toEqual(selector);
  });

  it('follows the field when the sheet moves it', () => {
    const fieldRef = { current: inWindow(field) };
    const tree = openMenu(fieldRef);

    fieldRef.current = inWindow({ ...field, y: 612 });
    act(() => jest.advanceTimersByTime(20));

    expect(menuAnchor(tree)).toEqual({ ...field, y: 612 });
  });

  it('stops measuring the field once the menu closes', () => {
    const fieldInWindow = { measureInWindow: jest.fn(inWindow(field).measureInWindow) };
    const tree = openMenu({ current: fieldInWindow });

    act(() => tree.root.findByType(Popover).props.onDismiss());
    const measuredWhileOpen = fieldInWindow.measureInWindow.mock.calls.length;
    act(() => jest.advanceTimersByTime(100));

    expect(fieldInWindow.measureInWindow).toHaveBeenCalledTimes(measuredWhileOpen);
  });
});

describe('PrimerCardNetworkSelector inline', () => {
  function renderInline() {
    mockSelectorOptions = { networkSelectorStyle: 'INLINE' };
    let tree: any;
    act(() => {
      tree = renderer.create(createElement(PrimerCardNetworkSelector, { testID: 'selector' }));
    });
    return tree;
  }

  const buttons = (tree: any) => tree.root.findAll((node: any) => node.type === 'Pressable');

  it('shows one button per network instead of the menu trigger, the displayed one selected', () => {
    const states = buttons(renderInline()).map((node: any) => [node.props.testID, node.props.accessibilityState]);

    expect(states).toEqual([
      ['selector-option-VISA', { selected: true }],
      ['selector-option-CARTES_BANCAIRES', { selected: false }],
    ]);
  });

  it('selects the tapped network', async () => {
    const tree = renderInline();

    await act(async () => buttons(tree)[1].props.onPress());

    expect(mockSelectNetwork).toHaveBeenCalledWith('CARTES_BANCAIRES');
  });
});
