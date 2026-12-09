/// Small forgiving readers for JSON values.
/// Money from the API is rupees (JSON numbers such as 257.25).
Map<String, dynamic>? readMap(Object? v) => v is Map ? Map<String, dynamic>.from(v) : null;

String? readString(Object? v) {
  if (v == null) return null;
  final s = '$v'.trim();
  return s.isEmpty ? null : s;
}

num? readNum(Object? v) {
  num? n;
  if (v is num) {
    n = v;
  } else if (v is String) {
    n = num.tryParse(v.trim());
  }
  if (n == null || !n.isFinite) return null;
  return n;
}

int? readInt(Object? v) => readNum(v)?.round();

/// Rupees to integer paise.
int? readPaise(Object? v) {
  final n = readNum(v);
  return n == null ? null : (n * 100).round();
}

DateTime? readDate(Object? v) => v is String ? DateTime.tryParse(v)?.toLocal() : null;