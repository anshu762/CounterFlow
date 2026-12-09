import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// An order attempt that may or may not have reached the server.
class PendingOrder {
  const PendingOrder({
    required this.key,
    required this.fingerprint,
    required this.createdAtMs,
  });

  final String key;
  final String fingerprint;
  final int createdAtMs;

  Map<String, dynamic> toJson() => {
        'key': key,
        'fingerprint': fingerprint,
        'createdAtMs': createdAtMs,
      };

  static PendingOrder? tryFromJson(Object? raw) {
    if (raw is! Map) return null;
    final key = raw['key'];
    final fingerprint = raw['fingerprint'];
    final created = raw['createdAtMs'];
    if (key is! String || key.isEmpty) return null;
    if (fingerprint is! String || created is! int) return null;
    return PendingOrder(key: key, fingerprint: fingerprint, createdAtMs: created);
  }
}

abstract class OrderStorage {
  Future<PendingOrder?> readPending(String owner);
  Future<void> writePending(String owner, PendingOrder? pending);
  Future<String?> readActive(String owner);
  Future<void> writeActive(String owner, String? orderId);
}

class SharedPrefsOrderStorage implements OrderStorage {
  static String _pendingKey(String owner) => 'cf_pending_order_v1_$owner';
  static String _activeKey(String owner) => 'cf_active_order_v1_$owner';

  @override
  Future<PendingOrder?> readPending(String owner) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_pendingKey(owner));
    if (raw == null || raw.isEmpty) return null;
    try {
      return PendingOrder.tryFromJson(jsonDecode(raw));
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> writePending(String owner, PendingOrder? pending) async {
    final prefs = await SharedPreferences.getInstance();
    if (pending == null) {
      await prefs.remove(_pendingKey(owner));
    } else {
      await prefs.setString(_pendingKey(owner), jsonEncode(pending.toJson()));
    }
  }

  @override
  Future<String?> readActive(String owner) async {
    final prefs = await SharedPreferences.getInstance();
    final id = prefs.getString(_activeKey(owner));
    return (id == null || id.isEmpty) ? null : id;
  }

  @override
  Future<void> writeActive(String owner, String? orderId) async {
    final prefs = await SharedPreferences.getInstance();
    if (orderId == null) {
      await prefs.remove(_activeKey(owner));
    } else {
      await prefs.setString(_activeKey(owner), orderId);
    }
  }
}