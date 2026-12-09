import 'dart:convert';

import 'package:counterflow_app/features/cart/cart_models.dart';
import 'package:counterflow_app/features/cart/cart_pricing.dart';
import 'package:counterflow_app/features/cart/cart_storage.dart';
import 'package:counterflow_app/features/menu/menu_models.dart';
import 'package:flutter_test/flutter_test.dart';

const small = MenuVariant(id: 'v1', label: 'Small', pricePaise: 20000);
const regular = MenuVariant(id: 'v2', label: 'Regular', pricePaise: 25000);

MenuItem makeItem({
  String id = 'i1',
  int price = 10000,
  List<MenuVariant> variants = const [],
}) =>
    MenuItem(
      id: id,
      categoryId: 'c1',
      name: 'Item $id',
      pricePaise: price,
      gstPercent: 5,
      prepTimeMinutes: 5,
      isVeg: true,
      variants: variants,
    );

CartLine line(String itemId, {String? variantId, int price = 10000, int qty = 1}) =>
    CartLine(
      itemId: itemId,
      variantId: variantId,
      name: 'Name $itemId',
      unitPricePaise: price,
      isVeg: true,
      quantity: qty,
    );

void main() {
  test('adds a new line with a cleaned note', () {
    final change = const CartState().add(
      item: makeItem(),
      quantity: 2,
      note: '  no sugar  ',
    );

    expect(change.result, CartAddResult.added);
    expect(change.state.lines.length, 1);
    final l = change.state.lines.single;
    expect(l.quantity, 2);
    expect(l.note, 'no sugar');
    expect(l.unitPricePaise, 10000);
    expect(l.key, 'i1|');
    expect(change.state.itemCount, 2);
  });

  test('merges the same item and size, keeps different sizes apart', () {
    final sized = makeItem(variants: const [small, regular]);
    var s = const CartState()
        .add(item: sized, variant: small, note: 'extra hot')
        .state;
    s = s.add(item: sized, variant: small, quantity: 2).state;

    expect(s.lines.length, 1);
    expect(s.lines.single.quantity, 3);
    expect(s.lines.single.note, 'extra hot');

    s = s.add(item: sized, variant: regular).state;
    expect(s.lines.length, 2);
    expect(s.quantityOfItem('i1'), 4);
    expect(s.lines.map((l) => l.unitPricePaise), [20000, 25000]);
  });

  test('caps one line at 50 and says so', () {
    final item = makeItem();
    final base = const CartState().add(item: item, quantity: 49).state;

    final change = base.add(item: item, quantity: 5);
    expect(change.result, CartAddResult.cappedAtMax);
    expect(change.state.lines.single.quantity, kMaxLineQuantity);

    final again = change.state.add(item: item);
    expect(again.result, CartAddResult.cappedAtMax);
    expect(again.state.lines.single.quantity, kMaxLineQuantity);
  });

  test('refuses a 31st different line but still allows more of an existing one', () {
    var s = const CartState();
    for (var i = 0; i < kMaxCartLines; i++) {
      s = s.add(item: makeItem(id: 'i$i')).state;
    }
    expect(s.lines.length, kMaxCartLines);

    final full = s.add(item: makeItem(id: 'extra'));
    expect(full.result, CartAddResult.cartFull);
    expect(full.state.lines.length, kMaxCartLines);

    final more = s.add(item: makeItem(id: 'i0'));
    expect(more.result, CartAddResult.added);
    expect(more.state.quantityOfItem('i0'), 2);
  });

  test('a size that does not belong to the item is a programming error', () {
    final plain = makeItem();
    final sized = makeItem(id: 'i2', variants: const [small, regular]);

    expect(() => const CartState().add(item: sized), throwsArgumentError);
    expect(
      () => const CartState().add(item: plain, variant: small),
      throwsArgumentError,
    );
    expect(
      () => const CartState().add(
        item: sized,
        variant: const MenuVariant(id: 'other', label: 'X', pricePaise: 1),
      ),
      throwsArgumentError,
    );
  });

  test('setQuantity clamps and removes, setNote cleans, remove ignores unknown keys', () {
    final sized = makeItem(id: 'b', variants: const [small, regular]);
    final s = const CartState()
        .add(item: makeItem(id: 'a'))
        .state
        .add(item: sized, variant: small)
        .state;
    final key = CartLine.keyOf('a', null);

    expect(s.setQuantity(key, 5).quantityOfLine(key), 5);
    expect(s.setQuantity(key, 999).quantityOfLine(key), kMaxLineQuantity);
    expect(s.setQuantity(key, 0).lines.length, 1);
    expect(s.remove('nope').lines.length, 2);

    final noted = s.setNote(key, '  less ice ');
    expect(noted.lines.first.note, 'less ice');
    expect(noted.setNote(key, '   ').lines.first.note, isNull);
  });

  test('normalizeNote trims, blanks to null and cuts to 140', () {
    expect(normalizeNote(null), isNull);
    expect(normalizeNote('   '), isNull);
    expect(normalizeNote(' hi '), 'hi');
    expect(normalizeNote('a' * 200)!.length, kNoteMax);
  });

  test('without a menu the saved prices are used and nothing is flagged', () {
    final summary = priceCart([line('a', price: 5000, qty: 2)], null);

    expect(summary.lines.single.available, isTrue);
    expect(summary.lines.single.unitPricePaise, 5000);
    expect(summary.subtotalPaise, 10000);
    expect(summary.hasUnavailable, isFalse);
  });

  test('with a menu, prices refresh and missing items or sizes are flagged', () {
    final menu = MenuData(
      groups: [
        MenuGroup(
          name: 'G',
          categories: [
            MenuCategory(
              id: 'c1',
              name: 'C',
              items: [
                makeItem(id: 'i1', price: 12000),
                makeItem(id: 'sized', variants: const [small, regular]),
              ],
            ),
          ],
        ),
      ],
    );

    final summary = priceCart(
      [
        line('i1', qty: 2),
        line('gone'),
        line('sized', variantId: 'v1', price: 1),
        line('sized', variantId: 'v9'),
        line('i1', variantId: 'v1'),
      ],
      menu,
    );

    expect(summary.lines.map((l) => l.available), [true, false, true, false, false]);
    expect(summary.lines[0].unitPricePaise, 12000);
    expect(summary.lines[2].unitPricePaise, 20000);
    expect(summary.lines[2].variantLabel, 'Small');
    expect(summary.lines[1].issue, isNotNull);
    expect(summary.subtotalPaise, 24000 + 20000);
    expect(summary.itemCount, 6);
    expect(summary.hasUnavailable, isTrue);
  });

  test('saved carts round-trip and damaged data is ignored', () {
    const original = CartLine(
      itemId: 'a',
      variantId: 'v1',
      name: 'Latte',
      variantLabel: 'Small',
      unitPricePaise: 21500,
      isVeg: true,
      quantity: 3,
      note: 'extra hot',
      imageUrl: 'https://example.com/a.jpg',
    );

    final back = decodeCartLines(encodeCartLines([original])).single;
    expect(back.itemId, 'a');
    expect(back.variantId, 'v1');
    expect(back.variantLabel, 'Small');
    expect(back.unitPricePaise, 21500);
    expect(back.quantity, 3);
    expect(back.note, 'extra hot');
    expect(back.imageUrl, 'https://example.com/a.jpg');

    expect(decodeCartLines('not json'), isEmpty);
    expect(decodeCartLines(null), isEmpty);
    expect(decodeCartLines('{"a":1}'), isEmpty);

    final mixed = jsonEncode([
      {'itemId': 'a'},
      5,
      original.toJson(),
      original.toJson(),
    ]);
    expect(decodeCartLines(mixed).length, 1);
  });
}