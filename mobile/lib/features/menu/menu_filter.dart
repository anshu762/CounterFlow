import 'menu_models.dart';

const Map<int, String> _fold = {
  0xe0: 'a', 0xe1: 'a', 0xe2: 'a', 0xe3: 'a', 0xe4: 'a', 0xe5: 'a',
  0xe7: 'c',
  0xe8: 'e', 0xe9: 'e', 0xea: 'e', 0xeb: 'e',
  0xec: 'i', 0xed: 'i', 0xee: 'i', 0xef: 'i',
  0xf1: 'n',
  0xf2: 'o', 0xf3: 'o', 0xf4: 'o', 0xf5: 'o', 0xf6: 'o',
  0xf9: 'u', 0xfa: 'u', 0xfb: 'u', 0xfc: 'u',
};

/// Lower-cases and strips common accents so "cafe" finds the accented spelling.
String foldText(String input) {
  final buffer = StringBuffer();
  for (final rune in input.toLowerCase().runes) {
    buffer.write(_fold[rune] ?? String.fromCharCode(rune));
  }
  return buffer.toString();
}

/// Applies the veg filter, the category filter and the search words.
/// Categories and groups left with no items are dropped.
List<MenuGroup> filterMenu(
  MenuData menu, {
  String query = '',
  bool vegOnly = false,
  String? categoryId,
}) {
  final words = foldText(query)
      .split(RegExp(r'\s+'))
      .where((w) => w.isNotEmpty)
      .toList();

  final result = <MenuGroup>[];
  for (final group in menu.groups) {
    final categories = <MenuCategory>[];
    for (final category in group.categories) {
      if (categoryId != null && category.id != categoryId) continue;
      final categoryText = foldText(category.name);
      final items = category.items.where((item) {
        if (vegOnly && !item.isVeg) return false;
        if (words.isEmpty) return true;
        final haystack =
            '${foldText(item.name)} ${foldText(item.description ?? '')} $categoryText';
        return words.every((w) => haystack.contains(w));
      }).toList();
      if (items.isNotEmpty) {
        categories.add(
          MenuCategory(
            id: category.id,
            name: category.name,
            description: category.description,
            items: items,
          ),
        );
      }
    }
    if (categories.isNotEmpty) {
      result.add(MenuGroup(name: group.name, categories: categories));
    }
  }
  return result;
}