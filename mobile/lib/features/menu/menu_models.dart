import 'dart:math' as math;

Map<String, dynamic>? _asMap(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : null;

String? _text(Object? value) {
  if (value is! String) return null;
  final s = value.trim();
  return s.isEmpty ? null : s;
}

/// Converts a rupee amount (number or numeric text) to integer paise. Null if invalid.
int? paiseFrom(Object? value) {
  final num? n = value is num
      ? value
      : (value is String ? num.tryParse(value.trim()) : null);
  if (n == null || n.isNaN || n.isInfinite || n < 0) return null;
  return (n * 100).round();
}

class MenuVariant {
  const MenuVariant({
    required this.id,
    required this.label,
    required this.pricePaise,
  });

  final String id;
  final String label;
  final int pricePaise;

  static MenuVariant? tryParse(Object? raw) {
    final map = _asMap(raw);
    if (map == null) return null;
    final id = _text(map['id']);
    final label = _text(map['label']);
    final price = paiseFrom(map['price']);
    if (id == null || label == null || price == null) return null;
    return MenuVariant(id: id, label: label, pricePaise: price);
  }
}

class MenuItem {
  const MenuItem({
    required this.id,
    required this.categoryId,
    required this.name,
    this.description,
    required this.pricePaise,
    required this.gstPercent,
    required this.prepTimeMinutes,
    required this.isVeg,
    this.badge,
    this.imageUrl,
    this.imageCredit,
    this.variants = const [],
  });

  final String id;
  final String categoryId;
  final String name;
  final String? description;
  final int pricePaise;
  final double gstPercent;
  final int prepTimeMinutes;
  final bool isVeg;
  final String? badge;
  final String? imageUrl;
  final String? imageCredit;
  final List<MenuVariant> variants;

  bool get hasVariants => variants.isNotEmpty;

  /// The lowest price a customer can pay for this item.
  int get fromPricePaise => variants.isEmpty
      ? pricePaise
      : variants.map((v) => v.pricePaise).reduce(math.min);

  MenuVariant? variantById(String? variantId) {
    if (variantId == null) return null;
    for (final v in variants) {
      if (v.id == variantId) return v;
    }
    return null;
  }

  static MenuItem? tryParse(Object? raw, {required String categoryId}) {
    final map = _asMap(raw);
    if (map == null) return null;
    final id = _text(map['id']);
    final name = _text(map['name']);
    final price = paiseFrom(map['price']);
    if (id == null || name == null || price == null) return null;

    final variants = <MenuVariant>[];
    final rawVariants = map['variants'];
    if (rawVariants is List) {
      for (final v in rawVariants) {
        final variant = MenuVariant.tryParse(v);
        if (variant != null) variants.add(variant);
      }
      // A broken size list means we cannot order this item correctly.
      if (variants.length != rawVariants.length) return null;
    }

    final gst = map['gstPercent'];
    final prep = map['prepTimeMinutes'];
    return MenuItem(
      id: id,
      categoryId: _text(map['categoryId']) ?? categoryId,
      name: name,
      description: _text(map['description']),
      pricePaise: price,
      gstPercent: gst is num ? gst.toDouble() : 0,
      prepTimeMinutes: prep is num ? prep.toInt() : 0,
      isVeg: map['isVeg'] == true,
      badge: _text(map['badge']),
      imageUrl: _text(map['imageUrl']),
      imageCredit: _text(map['imageCredit']),
      variants: List.unmodifiable(variants),
    );
  }
}

class MenuCategory {
  const MenuCategory({
    required this.id,
    required this.name,
    this.description,
    required this.items,
  });

  final String id;
  final String name;
  final String? description;
  final List<MenuItem> items;

  static MenuCategory? tryParse(Object? raw) {
    final map = _asMap(raw);
    if (map == null) return null;
    final id = _text(map['id']);
    final name = _text(map['name']);
    if (id == null || name == null) return null;
    final items = <MenuItem>[];
    final rawItems = map['items'];
    if (rawItems is List) {
      for (final i in rawItems) {
        final item = MenuItem.tryParse(i, categoryId: id);
        if (item != null) items.add(item);
      }
    }
    if (items.isEmpty) return null;
    return MenuCategory(
      id: id,
      name: name,
      description: _text(map['description']),
      items: List.unmodifiable(items),
    );
  }
}

class MenuGroup {
  const MenuGroup({required this.name, required this.categories});

  final String name;
  final List<MenuCategory> categories;

  static MenuGroup? tryParse(Object? raw) {
    final map = _asMap(raw);
    if (map == null) return null;
    final categories = <MenuCategory>[];
    final rawCategories = map['categories'];
    if (rawCategories is List) {
      for (final c in rawCategories) {
        final category = MenuCategory.tryParse(c);
        if (category != null) categories.add(category);
      }
    }
    if (categories.isEmpty) return null;
    return MenuGroup(
      name: _text(map['name']) ?? '',
      categories: List.unmodifiable(categories),
    );
  }
}

class MenuData {
  const MenuData({required this.groups});

  final List<MenuGroup> groups;

  factory MenuData.fromJson(Map<String, dynamic> json) {
    final raw = json['groups'];
    if (raw is! List) {
      throw const FormatException('Menu response has no groups');
    }
    final groups = <MenuGroup>[];
    for (final g in raw) {
      final group = MenuGroup.tryParse(g);
      if (group != null) groups.add(group);
    }
    return MenuData(groups: List.unmodifiable(groups));
  }

  List<MenuCategory> get categories => [
        for (final g in groups) ...g.categories,
      ];

  List<MenuItem> get allItems => [
        for (final g in groups)
          for (final c in g.categories) ...c.items,
      ];

  int get itemCount => allItems.length;

  MenuItem? itemById(String id) {
    for (final item in allItems) {
      if (item.id == id) return item;
    }
    return null;
  }
}

class CafeInfo {
  const CafeInfo({required this.name, required this.acceptingOrders});

  final String name;
  final bool acceptingOrders;

  factory CafeInfo.fromJson(Map<String, dynamic> json) {
    final cafe = _asMap(json['cafe']) ?? json;
    return CafeInfo(
      name: _text(cafe['name']) ?? 'CounterFlow',
      // If the field is missing we do not warn the customer by mistake.
      acceptingOrders: cafe['acceptingOrders'] != false,
    );
  }
}