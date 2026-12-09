import '../menu/menu_models.dart';
import 'cart_models.dart';

/// A cart line checked against the menu that is on screen right now.
class PricedLine {
  const PricedLine({
    required this.line,
    required this.name,
    this.variantLabel,
    required this.unitPricePaise,
    required this.available,
    this.issue,
  });

  final CartLine line;
  final String name;
  final String? variantLabel;
  final int unitPricePaise;
  final bool available;
  final String? issue;

  int get totalPaise => unitPricePaise * line.quantity;
}

class CartSummary {
  const CartSummary(this.lines);

  final List<PricedLine> lines;

  bool get isEmpty => lines.isEmpty;

  int get itemCount => lines.fold(0, (sum, l) => sum + l.line.quantity);

  /// Only lines that can still be ordered.
  int get subtotalPaise => lines
      .where((l) => l.available)
      .fold(0, (sum, l) => sum + l.totalPaise);

  bool get hasUnavailable => lines.any((l) => !l.available);
}

/// With no menu loaded (offline), saved prices are shown and nothing is flagged.
/// With a menu, prices come from the menu and missing items or sizes are flagged.
CartSummary priceCart(List<CartLine> lines, MenuData? menu) {
  if (menu == null) {
    return CartSummary([
      for (final l in lines)
        PricedLine(
          line: l,
          name: l.name,
          variantLabel: l.variantLabel,
          unitPricePaise: l.unitPricePaise,
          available: true,
        ),
    ]);
  }
  final items = {for (final item in menu.allItems) item.id: item};
  return CartSummary([for (final l in lines) _priceLine(l, items[l.itemId])]);
}

PricedLine _priceLine(CartLine line, MenuItem? item) {
  PricedLine gone(String issue) => PricedLine(
        line: line,
        name: item?.name ?? line.name,
        variantLabel: line.variantLabel,
        unitPricePaise: line.unitPricePaise,
        available: false,
        issue: issue,
      );

  if (item == null) return gone('No longer available. Remove it to continue.');

  if (!item.hasVariants) {
    if (line.variantId != null) {
      return gone('The sizes for this item changed. Remove it and add it again.');
    }
    return PricedLine(
      line: line,
      name: item.name,
      unitPricePaise: item.pricePaise,
      available: true,
    );
  }

  final variant = item.variantById(line.variantId);
  if (variant == null) {
    return gone('This size is no longer available. Remove it and add it again.');
  }
  return PricedLine(
    line: line,
    name: item.name,
    variantLabel: variant.label,
    unitPricePaise: variant.pricePaise,
    available: true,
  );
}