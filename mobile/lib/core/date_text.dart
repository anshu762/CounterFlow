const List<String> _months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/// 8 Dec 2026
String formatDateText(DateTime d) => '${d.day} ${_months[d.month - 1]} ${d.year}';

/// 1:07 PM
String formatTimeText(DateTime d) {
  final hour = d.hour % 12 == 0 ? 12 : d.hour % 12;
  final minute = d.minute.toString().padLeft(2, '0');
  return '$hour:$minute ${d.hour < 12 ? 'AM' : 'PM'}';
}

/// 8 Dec 2026, 1:07 PM
String formatDateTimeText(DateTime d) => '${formatDateText(d)}, ${formatTimeText(d)}';
