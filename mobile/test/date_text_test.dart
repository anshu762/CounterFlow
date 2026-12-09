import 'package:counterflow_app/core/date_text.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('dates and 12-hour times', () {
    expect(formatDateText(DateTime(2026, 12, 8)), '8 Dec 2026');
    expect(formatDateText(DateTime(2027, 1, 31)), '31 Jan 2027');
    expect(formatTimeText(DateTime(2026, 1, 1, 0, 5)), '12:05 AM');
    expect(formatTimeText(DateTime(2026, 1, 1, 12, 0)), '12:00 PM');
    expect(formatTimeText(DateTime(2026, 1, 1, 13, 7)), '1:07 PM');
    expect(formatTimeText(DateTime(2026, 1, 1, 9, 30)), '9:30 AM');
  });

  test('date and time together', () {
    expect(formatDateTimeText(DateTime(2026, 12, 8, 18, 34)), '8 Dec 2026, 6:34 PM');
  });
}