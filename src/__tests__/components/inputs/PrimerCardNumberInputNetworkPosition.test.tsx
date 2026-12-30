// @ts-expect-error
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

import { createElement } from 'react';
import { I18nManager, Platform, StyleSheet } from 'react-native';
// @ts-expect-error
import renderer, { act } from 'react-test-renderer';
import type { CardNetworkSelectorPosition } from '../../../models/PrimerSettings';

let mockPosition: CardNetworkSelectorPosition | undefined;
let mockSelectorVisible = false;
let mockSurcharge: string | undefined;

jest.mock('../../../Components/hooks/usePrimerCheckout', () => ({
  usePrimerCheckout: () => ({
    settings: { uiOptions: { cardFormUIOptions: { networkSelectorPosition: mockPosition } } },
  }),
}));

jest.mock('../../../Components/hooks/usePrimerCardForm', () => ({
  usePrimerCardForm: () => ({ cardNumber: '', errors: {} }),
}));

jest.mock('../../../Components/hooks/usePrimerCardNetwork', () => ({
  usePrimerCardNetwork: () => ({ network: null, iconSource: null }),
}));

jest.mock('../../../Components/hooks/usePrimerCardNetworkSelection', () => ({
  usePrimerCardNetworkSelection: () => ({ isSelectorVisible: mockSelectorVisible, isDualBadge: false }),
}));

jest.mock('../../../Components/internal/useShownNetworkSurcharge', () => ({
  useShownNetworkSurcharge: () => ({ surchargeAmount: mockSurcharge }),
}));

jest.mock('../../../Components/internal/localization', () => ({
  usePrimerLocalization: () => ({ t: (key: string) => key }),
}));

jest.mock('../../../Components/PrimerCardNetworkSelector', () => {
  const react = jest.requireActual('react');
  const { InputFieldAnchorContext } = jest.requireActual('../../../Components/internal/inputFieldAnchor');
  return {
    PrimerCardNetworkSelector: () =>
      react.createElement('NetworkSelector', { fieldAnchor: react.useContext(InputFieldAnchorContext) }),
  };
});

import { PrimerCardNumberInput } from '../../../Components/inputs/PrimerCardNumberInput';
import { PrimerTextInput } from '../../../Components/inputs/PrimerTextInput';

function renderInput(position?: CardNetworkSelectorPosition) {
  mockPosition = position;
  let tree: any;
  act(() => {
    tree = renderer.create(createElement(PrimerCardNumberInput, { testID: 'card' }));
  });
  return tree;
}

const fieldProps = (tree: any) => tree.root.findByType(PrimerTextInput).props;

const items = (content: any): any[] => [content.props.children].flat().filter(Boolean);

const ids = (content: any) => items(content).map((item) => item.props.testID ?? item.props.children.props.testID);

describe('PrimerCardNumberInput network position', () => {
  beforeEach(() => {
    mockSelectorVisible = false;
    mockSurcharge = undefined;
  });

  it('shows the network after the number by default, spaced from it', () => {
    const { leadingContent, trailingContent } = fieldProps(renderInput());

    expect(leadingContent).toBeUndefined();
    expect(ids(trailingContent)).toEqual(['card-network-icon']);
    expect(StyleSheet.flatten(items(trailingContent)[0].props.style)).toMatchObject({ marginLeft: 8 });
  });

  it('shows the network before the number with START, spaced from it', () => {
    const { leadingContent, trailingContent } = fieldProps(renderInput('START'));

    expect(trailingContent).toBeUndefined();
    expect(ids(leadingContent)).toEqual(['card-network-icon']);
    expect(StyleSheet.flatten(items(leadingContent)[0].props.style)).toMatchObject({ marginLeft: 0, marginRight: 8 });
  });

  it.each([
    ['LEFT', false, 'leadingContent'],
    ['LEFT', true, 'trailingContent'],
    ['RIGHT', false, 'trailingContent'],
    ['RIGHT', true, 'leadingContent'],
  ] as const)('keeps %s on its side when right-to-left is %s', (position, isRTL, side) => {
    const replaced = jest.replaceProperty(I18nManager, 'isRTL', isRTL);

    expect(ids(fieldProps(renderInput(position))[side])).toEqual(['card-network-icon']);
    replaced.restore();
  });

  it('keeps the surcharge between the number and the network after the number', () => {
    mockSurcharge = '+ €0.50';
    const { trailingContent } = fieldProps(renderInput());

    expect(ids(trailingContent)).toEqual(['card-surcharge', 'card-network-icon']);
    expect(StyleSheet.flatten(items(trailingContent)[0].props.style)).toMatchObject({ marginLeft: 8 });
  });

  it('keeps the surcharge between the network and the number with START', () => {
    mockSurcharge = '+ €0.50';
    const { leadingContent } = fieldProps(renderInput('START'));

    expect(ids(leadingContent)).toEqual(['card-network-icon', 'card-surcharge']);
    expect(StyleSheet.flatten(items(leadingContent)[1].props.style)).toMatchObject({ marginLeft: 0, marginRight: 8 });
  });

  it('anchors a leading network selector to the field, so its menu opens below the field', () => {
    mockSelectorVisible = true;
    const tree = renderInput('START');

    expect(tree.root.find((node: any) => node.type === 'NetworkSelector').props.fieldAnchor).not.toBeNull();
  });
});

describe('PrimerCardNumberInput text direction', () => {
  it.each([
    ['android', true, { direction: 'ltr', textAlign: 'right' }],
    ['android', false, {}],
    ['ios', true, {}],
  ] as const)('on %s with right-to-left %s styles the number with %j', (os, isRTL, expected) => {
    const replaced = [jest.replaceProperty(Platform, 'OS', os), jest.replaceProperty(I18nManager, 'isRTL', isRTL)];

    expect(StyleSheet.flatten(fieldProps(renderInput()).inputStyle)).toEqual(expected);
    replaced.forEach((property) => property.restore());
  });
});
