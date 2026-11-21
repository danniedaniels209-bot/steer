import { checkoutDockState } from '@/shop/checkoutDock';

describe('POS checkout dock', () => {
  test('empty cart has a visible total and disabled review', () => {
    expect(checkoutDockState({}, 0)).toMatchObject({ itemCount: 0, disabled: true, summary: '0 items · ₦0' });
  });

  test('counts units rather than product rows and includes the final total', () => {
    expect(checkoutDockState({ a: 2, b: 1 }, 15750)).toMatchObject({
      itemCount: 3, disabled: false, summary: '3 items · ₦158', action: 'Review payment · ₦158',
    });
  });
});
