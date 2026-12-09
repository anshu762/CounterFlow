import '../../core/json_read.dart';

class FeedbackCategory {
  const FeedbackCategory(this.value, this.label);

  final String value;
  final String label;
}

/// Same values the backend accepts.
const List<FeedbackCategory> feedbackCategories = [
  FeedbackCategory('food', 'Food'),
  FeedbackCategory('service', 'Service'),
  FeedbackCategory('wait_time', 'Wait time'),
  FeedbackCategory('billing', 'Billing'),
  FeedbackCategory('other', 'Other'),
];

const int feedbackCommentMax = 300;

String feedbackCategoryLabel(String? value) {
  for (final c in feedbackCategories) {
    if (c.value == value) return c.label;
  }
  return 'Other';
}

class OrderFeedback {
  const OrderFeedback({
    required this.id,
    required this.orderId,
    required this.rating,
    required this.category,
    this.comment,
    this.createdAt,
  });

  final String id;
  final String orderId;
  final int rating;
  final String category;
  final String? comment;
  final DateTime? createdAt;

  static OrderFeedback? tryParse(Object? raw) {
    final map = readMap(raw);
    if (map == null) return null;
    final rating = readInt(map['rating']);
    if (rating == null || rating < 1 || rating > 5) return null;
    return OrderFeedback(
      id: readString(map['id']) ?? '',
      orderId: readString(map['orderId']) ?? '',
      rating: rating,
      category: readString(map['category']) ?? 'other',
      comment: readString(map['comment']),
      createdAt: readDate(map['createdAt']),
    );
  }
}