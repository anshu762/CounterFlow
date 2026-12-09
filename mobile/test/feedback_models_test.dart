import 'package:counterflow_app/features/orders/feedback_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('parses stored feedback', () {
    final fb = OrderFeedback.tryParse({
      'id': 'f1',
      'orderId': 'o1',
      'rating': 4,
      'category': 'food',
      'comment': 'Great coffee',
      'createdAt': '2026-12-08T10:00:00.000Z',
    })!;
    expect(fb.rating, 4);
    expect(fb.category, 'food');
    expect(fb.comment, 'Great coffee');
    expect(fb.createdAt, isNotNull);
    expect(OrderFeedback.tryParse({'rating': 5, 'category': 'other', 'comment': null})!.comment,
        isNull);
  });

  test('ratings outside 1 to 5 are rejected', () {
    for (final bad in [0, 6, -1, 'x', null]) {
      expect(OrderFeedback.tryParse({'rating': bad, 'category': 'food'}), isNull);
    }
    expect(OrderFeedback.tryParse({'rating': 1, 'category': 'food'}), isNotNull);
    expect(OrderFeedback.tryParse({'rating': 5, 'category': 'food'}), isNotNull);
    expect(OrderFeedback.tryParse('nope'), isNull);
  });

  test('categories match the backend list and unknown ones read as Other', () {
    expect(
      feedbackCategories.map((c) => c.value),
      ['food', 'service', 'wait_time', 'billing', 'other'],
    );
    expect(feedbackCategoryLabel('wait_time'), 'Wait time');
    expect(feedbackCategoryLabel('something-new'), 'Other');
    expect(feedbackCategoryLabel(null), 'Other');
    expect(feedbackCommentMax, 300);
  });
}