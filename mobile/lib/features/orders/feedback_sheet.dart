import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../../core/palette.dart';
import '../../core/widgets/app_input.dart';
import '../../core/widgets/star_rating.dart';
import 'feedback_models.dart';
import 'order_extras_repository.dart';

/// [onSaved] runs as soon as the feedback is stored, even if the sheet is dismissed after.
Future<void> showFeedbackSheet(
  BuildContext context, {
  required String orderId,
  required ValueChanged<OrderFeedback> onSaved,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: AppColors.paper,
    builder: (sheetContext) => FeedbackSheet(orderId: orderId, onSaved: onSaved),
  );
}

class FeedbackSheet extends ConsumerStatefulWidget {
  const FeedbackSheet({super.key, required this.orderId, required this.onSaved});

  final String orderId;
  final ValueChanged<OrderFeedback> onSaved;

  @override
  ConsumerState<FeedbackSheet> createState() => _FeedbackSheetState();
}

class _FeedbackSheetState extends ConsumerState<FeedbackSheet> {
  final _comment = TextEditingController();
  int _rating = 0;
  String _category = feedbackCategories.first.value;
  bool _submitting = false;
  String? _error;
  OrderFeedback? _saved;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (_rating < 1) {
      setState(() => _error = 'Please choose a star rating.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    final api = ref.read(orderExtrasApiProvider);
    try {
      final feedback = await api.submitFeedback(
        widget.orderId,
        rating: _rating,
        category: _category,
        comment: _comment.text,
      );
      _finish(feedback);
    } on ApiException catch (e) {
      if (e.code == 'FEEDBACK_EXISTS') {
        // Already rated (for example from another device): show what is stored.
        try {
          final existing = await api.getFeedback(widget.orderId);
          if (existing != null) {
            _finish(existing);
            return;
          }
        } on ApiException {
          // Fall through to the original message.
        }
      }
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.message;
      });
    }
  }

  void _finish(OrderFeedback feedback) {
    widget.onSaved(feedback);
    if (!mounted) return;
    setState(() {
      _submitting = false;
      _saved = feedback;
    });
  }

  Widget _form() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Rate your order',
          style: TextStyle(
            fontFamily: displayFont,
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: AppColors.ink,
          ),
        ),
        const SizedBox(height: 4),
        const Text(
          'Your feedback helps the cafe improve.',
          style: TextStyle(color: AppColors.softText),
        ),
        const SizedBox(height: 16),
        Center(
          child: StarRating(
            rating: _rating,
            onChanged: _submitting
                ? null
                : (value) => setState(() {
                      _rating = value;
                      _error = null;
                    }),
          ),
        ),
        const SizedBox(height: 16),
        const Text(
          'What is this about?',
          style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final c in feedbackCategories)
              ChoiceChip(
                label: Text(c.label),
                selected: _category == c.value,
                selectedColor: AppColors.gold100,
                onSelected: _submitting ? null : (_) => setState(() => _category = c.value),
              ),
          ],
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _comment,
          enabled: !_submitting,
          minLines: 3,
          maxLines: 4,
          maxLength: feedbackCommentMax,
          textCapitalization: TextCapitalization.sentences,
          decoration: appInputDecoration(
            label: 'Comments (optional)',
            icon: Icons.chat_bubble_outline_rounded,
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 8),
          Text(_error!, style: const TextStyle(color: AppColors.danger)),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _submitting ? null : _submit,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          child: _submitting
              ? const SizedBox(
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                )
              : const Text('Submit feedback'),
        ),
      ],
    );
  }

  Widget _thanks(OrderFeedback saved) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const SizedBox(height: 8),
        TweenAnimationBuilder<double>(
          tween: Tween<double>(begin: 0, end: 1),
          duration: const Duration(milliseconds: 700),
          curve: Curves.elasticOut,
          builder: (context, value, child) => Transform.scale(scale: value, child: child),
          child: const Icon(Icons.check_circle_rounded, size: 72, color: AppColors.success),
        ),
        const SizedBox(height: 12),
        const Text(
          'Thank you!',
          style: TextStyle(
            fontFamily: displayFont,
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: AppColors.ink,
          ),
        ),
        const SizedBox(height: 4),
        const Text('Your feedback was sent.', style: TextStyle(color: AppColors.softText)),
        const SizedBox(height: 12),
        StarRating(rating: saved.rating),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          child: const Text('Done'),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewInsetsOf(context).bottom;
    final saved = _saved;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + inset),
      child: SingleChildScrollView(child: saved != null ? _thanks(saved) : _form()),
    );
  }
}