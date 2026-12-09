const String rupeeSign = '\u20b9';

String _groupIndian(int n) {
  final s = n.toString();
  if (s.length <= 3) return s;
  final head = s.substring(0, s.length - 3);
  final tail = s.substring(s.length - 3);
  final buffer = StringBuffer();
  for (var i = 0; i < head.length; i++) {
    if (i > 0 && (head.length - i) % 2 == 0) buffer.write(',');
    buffer.write(head[i]);
  }
  return '$buffer,$tail';
}

/// 14500 -> "Rs145", 12550 -> "Rs125.50" (Indian digit grouping), amounts are in paise.
String formatRupees(int paise) {
  final whole = paise ~/ 100;
  final rest = paise % 100;
  final text = _groupIndian(whole);
  if (rest == 0) return '$rupeeSign$text';
  return '$rupeeSign$text.${rest.toString().padLeft(2, '0')}';
}