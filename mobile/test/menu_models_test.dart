import 'package:counterflow_app/core/money.dart';
import 'package:counterflow_app/features/menu/menu_filter.dart';
import 'package:counterflow_app/features/menu/menu_models.dart';
import 'package:flutter_test/flutter_test.dart';

final Map<String, dynamic> sampleMenu = {
  'groups': [
    {
      'name': 'Beverages',
      'categories': [
        {
          'id': 'cat-1',
          'name': 'Hot Coffee',
          'description': 'Almond milk coffee available extra.',
          'items': [
            {
              'id': 'i-americano',
              'categoryId': 'cat-1',
              'name': 'Americano',
              'description': 'True American black coffee',
              'price': 145,
              'gstPercent': 5,
              'prepTimeMinutes': 6,
              'isVeg': true,
              'badge': null,
              'imageUrl': 'https://example.com/a.jpg',
              'imageCredit': 'Photo by someone',
              'variants': [],
            },
            {
              'id': 'i-latte',
              'categoryId': 'cat-1',
              'name': 'Caf\u00e9 Latte',
              'description': 'A calm mixture of espresso and milk',
              'price': 215,
              'gstPercent': 5,
              'prepTimeMinutes': 6,
              'isVeg': true,
              'badge': null,
              'imageUrl': null,
              'imageCredit': null,
              'variants': [
                {'id': 'v-small', 'label': 'Small', 'price': 215},
                {'id': 'v-regular', 'label': 'Regular', 'price': 245},
              ],
            },
          ],
        },
      ],
    },
    {
      'name': 'Food',
      'categories': [
        {
          'id': 'cat-2',
          'name': 'Burgers',
          'description': null,
          'items': [
            {
              'id': 'i-chicken',
              'categoryId': 'cat-2',
              'name': 'Chicken Burger',
              'description': 'Crispy fried chicken patty',
              'price': 199.5,
              'gstPercent': 5,
              'prepTimeMinutes': 12,
              'isVeg': false,
              'variants': [],
            },
            {
              'id': 'i-veg',
              'categoryId': 'cat-2',
              'name': 'Veg Burger',
              'description': 'Potato and pea patty',
              'price': '149',
              'gstPercent': 5,
              'prepTimeMinutes': 10,
              'isVeg': true,
              'variants': [],
            },
          ],
        },
      ],
    },
  ],
};

List<String> names(List<MenuGroup> groups) => [
      for (final g in groups)
        for (final c in g.categories)
          for (final i in c.items) i.name,
    ];

void main() {
  test('parses groups, categories, items and sizes', () {
    final menu = MenuData.fromJson(sampleMenu);

    expect(menu.groups.length, 2);
    expect(menu.groups.first.name, 'Beverages');
    expect(menu.categories.length, 2);
    expect(menu.itemCount, 4);

    final americano = menu.itemById('i-americano')!;
    expect(americano.pricePaise, 14500);
    expect(americano.hasVariants, isFalse);
    expect(americano.isVeg, isTrue);
    expect(americano.imageUrl, 'https://example.com/a.jpg');

    final latte = menu.itemById('i-latte')!;
    expect(latte.hasVariants, isTrue);
    expect(latte.variants.length, 2);
    expect(latte.fromPricePaise, 21500);
    expect(latte.variantById('v-regular')?.pricePaise, 24500);
    expect(latte.variantById('nope'), isNull);

    expect(menu.itemById('i-chicken')!.isVeg, isFalse);
    expect(menu.itemById('missing'), isNull);
  });

  test('skips broken items but keeps the rest', () {
    final menu = MenuData.fromJson({
      'groups': [
        {
          'name': 'G',
          'categories': [
            {
              'id': 'c1',
              'name': 'C',
              'items': [
                {'id': 'ok', 'name': 'Fine', 'price': 10, 'variants': []},
                {'id': 'x', 'price': 10},
                {'id': 'y', 'name': 'No price'},
                'garbage',
                {
                  'id': 'z',
                  'name': 'Bad sizes',
                  'price': 10,
                  'variants': [
                    {'id': 'v'},
                  ],
                },
              ],
            },
            {'id': 'c2', 'name': 'Empty', 'items': []},
          ],
        },
        {'name': 'Nothing', 'categories': []},
      ],
    });

    expect(menu.groups.length, 1);
    expect(menu.groups.single.categories.length, 1);
    expect(menu.allItems.map((i) => i.id), ['ok']);
    expect(() => MenuData.fromJson({'groups': 'nope'}), throwsFormatException);
  });

  test('converts rupee prices to paise', () {
    final menu = MenuData.fromJson(sampleMenu);
    expect(menu.itemById('i-chicken')!.pricePaise, 19950);
    expect(menu.itemById('i-veg')!.pricePaise, 14900);
    expect(paiseFrom(145.1), 14510);
    expect(paiseFrom(-1), isNull);
    expect(paiseFrom('abc'), isNull);
    expect(paiseFrom(null), isNull);
  });

  test('formatRupees uses Indian grouping and drops zero paise', () {
    expect(formatRupees(14500), '\u20b9145');
    expect(formatRupees(12550), '\u20b9125.50');
    expect(formatRupees(5), '\u20b90.05');
    expect(formatRupees(125000), '\u20b91,250');
    expect(formatRupees(12500000), '\u20b91,25,000');
  });

  test('veg filter keeps only vegetarian items', () {
    final menu = MenuData.fromJson(sampleMenu);
    expect(
      names(filterMenu(menu, vegOnly: true)),
      ['Americano', 'Caf\u00e9 Latte', 'Veg Burger'],
    );
  });

  test('search ignores accents and case and needs every word', () {
    final menu = MenuData.fromJson(sampleMenu);
    expect(names(filterMenu(menu, query: 'cafe')), ['Caf\u00e9 Latte']);
    expect(names(filterMenu(menu, query: 'black COFFEE')), ['Americano']);
    expect(names(filterMenu(menu, query: 'burger')), ['Chicken Burger', 'Veg Burger']);
    expect(names(filterMenu(menu, query: '   ')).length, 4);
    expect(filterMenu(menu, query: 'zzz'), isEmpty);
  });

  test('category filter drops other groups and empty results', () {
    final menu = MenuData.fromJson(sampleMenu);
    final onlyBurgers = filterMenu(menu, categoryId: 'cat-2');
    expect(onlyBurgers.length, 1);
    expect(onlyBurgers.single.name, 'Food');
    expect(
      filterMenu(menu, categoryId: 'cat-2', vegOnly: true, query: 'chicken'),
      isEmpty,
    );
  });

  test('cafe info reads name and the accepting-orders switch', () {
    final closed = CafeInfo.fromJson({
      'cafe': {'name': 'Brick House Kitchen', 'acceptingOrders': false},
    });
    expect(closed.name, 'Brick House Kitchen');
    expect(closed.acceptingOrders, isFalse);

    final unknown = CafeInfo.fromJson(<String, dynamic>{});
    expect(unknown.name, 'CounterFlow');
    expect(unknown.acceptingOrders, isTrue);
  });
}