import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/api_exception.dart';
import '../../../core/palette.dart';
import '../../../core/widgets/section_card.dart';
import '../../../core/widgets/star_rating.dart';
import '../feedback_models.dart';
import '../feedback_sheet.dart';
import '../order_extras_repository.dart';

/// Shown on a completed order: rate it (once) and open the invoice.
class OrderPostActions extends ConsumerStatefulWidget {
  const OrderPostActions({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<OrderPostActions> createState() => _OrderPostActionsState();
}

class _OrderPostActionsState extends ConsumerState<OrderPostActions> {
  OrderFeedback? _feedback;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final feedback = await ref.read(orderExtrasApiProvider).getFeedback(widget.orderId);
      if (!mounted) return;
      setState(() {
        _feedback = feedback;
        _loading = false;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.message;
      });
    }
  }

  void _retry() {
    setState(() {
      _loading = true;
      _error = null;
    });
    _load();
  }

  void _rate() {
    showFeedbackSheet(
      context,
      orderId: widget.orderId,
      onSaved: (feedback) {
        if (!mounted) return;
        setState(() => _feedback = feedback);
      },
    );
  }

  Widget _feedbackBody() {
    if (_loading) {
      return const Row(
        children: [
          SizedBox(
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.brand),
          ),
          SizedBox(width: 12),
          Text('Loading...', style: TextStyle(color: AppColors.softText)),
        ],
      );
    }
    final error = _error;
    if (error != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(error, style: const TextStyle(color: AppColors.softText)),
          TextButton(onPressed: _retry, child: const Text('Try again')),
        ],
      );
    }
    final feedback = _feedback;
    if (feedback != null) {
      final comment = feedback.comment;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              StarRating(rating: feedback.rating, size: 22),
              const SizedBox(width: 8),
              Text(
                feedbackCategoryLabel(feedback.category),
                style: const TextStyle(color: AppColors.softText),
              ),
            ],
          ),
          if (comment != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(comment, style: const TextStyle(color: AppColors.ink)),
            ),
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text(
              'Thanks for your feedback.',
              style: TextStyle(color: AppColors.muted, fontSize: 12),
            ),
          ),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'How was your order?',
          style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink),
        ),
        const SizedBox(height: 4),
        const Text(
          'Tell us what went well or what we can improve.',
          style: TextStyle(color: AppColors.softText, fontSize: 13),
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _rate,
          icon: const Icon(Icons.star_rounded),
          label: const Text('Rate this order'),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionCard(title: 'Your feedback', child: _feedbackBody()),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          onPressed: () => context.push('/invoice/${widget.orderId}'),
          icon: const Icon(Icons.description_outlined),
          label: const Text('View invoice'),
          style: OutlinedButton.styleFrom(minimumSize: const Size(44, 48)),
        ),
      ],
    );
  }
}