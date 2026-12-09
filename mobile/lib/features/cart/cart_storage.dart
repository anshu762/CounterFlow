import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'cart_models.dart';

abstract class CartStorage {
  Future<List<CartLine>> read(String owner);
  Future<void> write(String owner, List<CartLine> lines);
}

String encodeCartLines(List<CartLine> lines) =>
    jsonEncode([for (final l in lines) l.toJson()]);

/// Never throws: damaged or missing data gives an empty cart.
List<CartLine> decodeCartLines(String? raw) {
  if (raw == null || raw.isEmpty) return const <CartLine>[];
  try {
    final decoded = jsonDecode(raw);
    if (decoded is! List) return const <CartLine>[];
    final seen = <String>{};
    final lines = <CartLine>[];
    for (final entry in decoded) {
      final line = CartLine.tryFromJson(entry);
      if (line == null || !seen.add(line.key)) continue;
      lines.add(line);
      if (lines.length >= kMaxCartLines) break;
    }
    return lines;
  } catch (_) {
    return const <CartLine>[];
  }
}

/// A cart is not a secret, so plain app storage is fine. One cart per customer.
class SharedPrefsCartStorage implements CartStorage {
  static String _key(String owner) => 'cf_cart_v1_$owner';

  @override
  Future<List<CartLine>> read(String owner) async {
    final prefs = await SharedPreferences.getInstance();
    return decodeCartLines(prefs.getString(_key(owner)));
  }

  @override
  Future<void> write(String owner, List<CartLine> lines) async {
    final prefs = await SharedPreferences.getInstance();
    if (lines.isEmpty) {
      await prefs.remove(_key(owner));
    } else {
      await prefs.setString(_key(owner), encodeCartLines(lines));
    }
  }
}