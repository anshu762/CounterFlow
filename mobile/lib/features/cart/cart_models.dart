import '../menu/menu_models.dart';

// These match the backend limits in orders.schemas.js.
const int kMaxCartLines = 30;
const int kMaxLineQuantity = 50;
const int kNoteMax = 140;

enum CartAddResult { added, cappedAtMax, cartFull }

String? cartResultMessage(CartAddResult result) => switch (result) {
      CartAddResult.added => null,
      CartAddResult.cappedAtMax =>
        'You can order at most $kMaxLineQuantity of one item.',
      CartAddResult.cartFull =>
        'Your cart already has $kMaxCartLines different items. Remove one to add more.',
    };

int clampInt(int value, int low, int high) =>
    value < low ? low : (value > high ? high : value);

/// Trims, turns blank into null and cuts to the backend limit.
String? normalizeNote(String? note) {
  final s = (note ?? '').trim();
  if (s.isEmpty) return null;
  return s.length > kNoteMax ? s.substring(0, kNoteMax).trimRight() : s;
}

class CartLine {
  const CartLine({
    required this.itemId,
    this.variantId,
    required this.name,
    this.variantLabel,
    required this.unitPricePaise,
    required this.isVeg,
    required this.quantity,
    this.note,
    this.imageUrl,
  });

  final String itemId;
  final String? variantId;
  final String name;
  final String? variantLabel;
  final int unitPricePaise;
  final bool isVeg;
  final int quantity;
  final String? note;
  final String? imageUrl;

  static String keyOf(String itemId, String? variantId) =>
      '$itemId|${variantId ?? ''}';

  /// One line per item and size.
  String get key => keyOf(itemId, variantId);

  int get totalPaise => unitPricePaise * quantity;

  CartLine withQuantity(int value) => CartLine(
        itemId: itemId,
        variantId: variantId,
        name: name,
        variantLabel: variantLabel,
        unitPricePaise: unitPricePaise,
        isVeg: isVeg,
        quantity: value,
        note: note,
        imageUrl: imageUrl,
      );

  CartLine withNote(String? value) => CartLine(
        itemId: itemId,
        variantId: variantId,
        name: name,
        variantLabel: variantLabel,
        unitPricePaise: unitPricePaise,
        isVeg: isVeg,
        quantity: quantity,
        note: value,
        imageUrl: imageUrl,
      );

  Map<String, dynamic> toJson() => {
        'itemId': itemId,
        'variantId': variantId,
        'name': name,
        'variantLabel': variantLabel,
        'unitPricePaise': unitPricePaise,
        'isVeg': isVeg,
        'quantity': quantity,
        'note': note,
        'imageUrl': imageUrl,
      };

  /// Null when the saved data is damaged.
  static CartLine? tryFromJson(Object? raw) {
    if (raw is! Map) return null;
    final itemId = raw['itemId'];
    final name = raw['name'];
    final price = raw['unitPricePaise'];
    final quantity = raw['quantity'];
    final variantId = raw['variantId'];
    final variantLabel = raw['variantLabel'];
    final note = raw['note'];
    final imageUrl = raw['imageUrl'];
    if (itemId is! String || itemId.isEmpty) return null;
    if (name is! String || name.isEmpty) return null;
    if (price is! int || price < 0) return null;
    if (quantity is! int || quantity < 1 || quantity > kMaxLineQuantity) {
      return null;
    }
    if (variantId != null && (variantId is! String || variantId.isEmpty)) {
      return null;
    }
    return CartLine(
      itemId: itemId,
      variantId: variantId as String?,
      name: name,
      variantLabel: variantLabel is String ? variantLabel : null,
      unitPricePaise: price,
      isVeg: raw['isVeg'] == true,
      quantity: quantity,
      note: normalizeNote(note is String ? note : null),
      imageUrl: imageUrl is String ? imageUrl : null,
    );
  }
}

class CartChange {
  const CartChange(this.state, this.result);

  final CartState state;
  final CartAddResult result;
}

/// Immutable cart. Every change returns a new cart.
class CartState {
  const CartState([this.lines = const <CartLine>[]]);

  final List<CartLine> lines;

  bool get isEmpty => lines.isEmpty;

  int get itemCount => lines.fold(0, (sum, l) => sum + l.quantity);

  int quantityOfItem(String itemId) => lines
      .where((l) => l.itemId == itemId)
      .fold(0, (sum, l) => sum + l.quantity);

  int quantityOfLine(String key) => lines
      .where((l) => l.key == key)
      .fold(0, (sum, l) => sum + l.quantity);

  /// Adds [quantity] of an item (and size). Throws [ArgumentError] if the size
  /// does not belong to the item, because that is a bug, not a user mistake.
  CartChange add({
    required MenuItem item,
    MenuVariant? variant,
    int quantity = 1,
    String? note,
  }) {
    final validVariant = item.hasVariants
        ? variant != null && item.variantById(variant.id) != null
        : variant == null;
    if (!validVariant) {
      throw ArgumentError('The chosen size does not belong to this item.');
    }

    final qty = clampInt(quantity, 1, kMaxLineQuantity);
    final key = CartLine.keyOf(item.id, variant?.id);
    final cleanNote = normalizeNote(note);
    final unit = variant?.pricePaise ?? item.pricePaise;
    final index = lines.indexWhere((l) => l.key == key);

    if (index == -1) {
      if (lines.length >= kMaxCartLines) {
        return CartChange(this, CartAddResult.cartFull);
      }
      final line = CartLine(
        itemId: item.id,
        variantId: variant?.id,
        name: item.name,
        variantLabel: variant?.label,
        unitPricePaise: unit,
        isVeg: item.isVeg,
        quantity: qty,
        note: cleanNote,
        imageUrl: item.imageUrl,
      );
      return CartChange(
        CartState(List.unmodifiable([...lines, line])),
        quantity > kMaxLineQuantity
            ? CartAddResult.cappedAtMax
            : CartAddResult.added,
      );
    }

    final existing = lines[index];
    final wanted = existing.quantity + qty;
    final capped = wanted > kMaxLineQuantity;
    final updated = CartLine(
      itemId: item.id,
      variantId: variant?.id,
      name: item.name,
      variantLabel: variant?.label,
      unitPricePaise: unit,
      isVeg: item.isVeg,
      quantity: capped ? kMaxLineQuantity : wanted,
      note: cleanNote ?? existing.note,
      imageUrl: item.imageUrl,
    );
    final next = [...lines];
    next[index] = updated;
    return CartChange(
      CartState(List.unmodifiable(next)),
      capped ? CartAddResult.cappedAtMax : CartAddResult.added,
    );
  }

  CartState setQuantity(String key, int quantity) {
    if (quantity <= 0) return remove(key);
    final qty = clampInt(quantity, 1, kMaxLineQuantity);
    return CartState(
      List.unmodifiable([
        for (final l in lines) l.key == key ? l.withQuantity(qty) : l,
      ]),
    );
  }

  CartState setNote(String key, String? note) {
    final clean = normalizeNote(note);
    return CartState(
      List.unmodifiable([
        for (final l in lines) l.key == key ? l.withNote(clean) : l,
      ]),
    );
  }

  CartState remove(String key) => CartState(
        List.unmodifiable(lines.where((l) => l.key != key)),
      );
}