import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../../core/date_text.dart';
import '../../core/money.dart';
import '../../core/palette.dart';
import '../../core/widgets/section_card.dart';
import '../../core/widgets/snack.dart';
import 'invoice_models.dart';
import 'invoice_share.dart';
import 'order_extras_repository.dart';

class InvoiceScreen extends ConsumerStatefulWidget {
  const InvoiceScreen({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<InvoiceScreen> createState() => _InvoiceScreenState();
}

class _InvoiceScreenState extends ConsumerState<InvoiceScreen> {
  Invoice? _invoice;
  bool _loading = true;
  bool _sharing = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final invoice = await ref.read(orderExtrasApiProvider).getInvoice(widget.orderId);
      if (!mounted) return;
      setState(() {
        _invoice = invoice;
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

  Future<void> _share(Invoice invoice) async {
    if (_sharing) return;
    setState(() => _sharing = true);
    try {
      await shareInvoicePdf(invoice);
    } catch (_) {
      if (mounted) showAppSnack(context, "Couldn't share the invoice on this device.");
    } finally {
      if (mounted) setState(() => _sharing = false);
    }
  }

  Widget _body() {
    final invoice = _invoice;
    if (_loading) {
      return const Center(child: CircularProgressIndicator(color: AppColors.brand));
    }
    if (invoice == null) {
      return ListView(
        padding: const EdgeInsets.all(32),
        children: [
          const SizedBox(height: 48),
          const Icon(Icons.description_outlined, size: 48, color: AppColors.muted),
          const SizedBox(height: 16),
          const Text(
            "Can't load the invoice",
            textAlign: TextAlign.center,
            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
          ),
          const SizedBox(height: 8),
          Text(
            _error ?? 'Please try again.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.softText),
          ),
          const SizedBox(height: 20),
          Center(child: FilledButton(onPressed: _retry, child: const Text('Try again'))),
        ],
      );
    }
    return _InvoiceView(invoice: invoice);
  }

  @override
  Widget build(BuildContext context) {
    final invoice = _invoice;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.paper,
        foregroundColor: AppColors.ink,
        surfaceTintColor: Colors.transparent,
        title: const Text('Invoice'),
      ),
      body: SafeArea(child: _body()),
      bottomNavigationBar: invoice == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: FilledButton.icon(
                  onPressed: _sharing ? null : () => _share(invoice),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  icon: _sharing
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : const Icon(Icons.ios_share_rounded),
                  label: const Text('Share as PDF'),
                ),
              ),
            ),
    );
  }
}

class _InvoiceView extends StatelessWidget {
  const _InvoiceView({required this.invoice});

  final Invoice invoice;

  @override
  Widget build(BuildContext context) {
    final cafe = invoice.cafe;
    final placed = invoice.placedAt;
    final when = placed != null ? formatDateTimeText(placed) : (invoice.businessDate ?? '-');
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SectionCard(
          child: SizedBox(
            width: double.infinity,
            child: Column(
              children: [
                Text(
                  cafe.name,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: displayFont,
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
                if (cafe.addressLine.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      cafe.addressLine,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.softText, fontSize: 13),
                    ),
                  ),
                if (cafe.phone != null)
                  Text(
                    cafe.phone!,
                    style: const TextStyle(color: AppColors.softText, fontSize: 13),
                  ),
                if (cafe.gstin != null)
                  Text(
                    'GSTIN ${cafe.gstin}',
                    style: const TextStyle(color: AppColors.softText, fontSize: 13),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        SectionCard(
          title: 'Bill details',
          child: Column(
            children: [
              _KvRow('Bill no.', invoice.billNumber),
              _KvRow('Date', when),
              _KvRow('Token', '#${invoice.tokenNo}'),
              _KvRow('Payment', invoice.isPaid ? 'Paid' : 'Pay at the counter'),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SectionCard(
          title: 'Items',
          child: Column(
            children: [for (final line in invoice.lines) _LineRow(line: line)],
          ),
        ),
        if (invoice.gstRows.isNotEmpty) ...[
          const SizedBox(height: 12),
          SectionCard(
            title: 'GST summary',
            child: Column(
              children: [
                for (final g in invoice.gstRows) ...[
                  _KvRow('Taxable value @ ${formatPercent(g.gstPercent)}%', formatRupees(g.taxable)),
                  _KvRow('CGST ${formatPercent(g.gstPercent / 2)}%', formatRupees(g.cgst)),
                  _KvRow('SGST ${formatPercent(g.gstPercent / 2)}%', formatRupees(g.sgst)),
                ],
              ],
            ),
          ),
        ],
        const SizedBox(height: 12),
        SectionCard(
          child: Column(
            children: [
              _KvRow('Subtotal', formatRupees(invoice.subtotal)),
              _KvRow('GST', formatRupees(invoice.gstTotal)),
              const Divider(height: 20, color: AppColors.line),
              _KvRow('Total', formatRupees(invoice.grandTotal), strong: true),
            ],
          ),
        ),
        const SizedBox(height: 16),
        const Center(
          child: Text(
            'Thank you for visiting!',
            style: TextStyle(color: AppColors.muted, fontSize: 12),
          ),
        ),
        const SizedBox(height: 8),
      ],
    );
  }
}

class _LineRow extends StatelessWidget {
  const _LineRow({required this.line});

  final InvoiceLine line;

  @override
  Widget build(BuildContext context) {
    final variant = line.variantLabel == null ? '' : ' (${line.variantLabel})';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${line.quantity} x ${line.name}$variant',
                  style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink),
                ),
                Text(
                  '${formatRupees(line.unitPrice)} each \u00b7 GST ${formatPercent(line.gstPercent)}%',
                  style: const TextStyle(color: AppColors.muted, fontSize: 12),
                ),
                if (line.note != null)
                  Text(
                    'Note: ${line.note}',
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 12,
                      fontStyle: FontStyle.italic,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Text(
            formatRupees(line.lineTotal),
            style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink),
          ),
        ],
      ),
    );
  }
}

class _KvRow extends StatelessWidget {
  const _KvRow(this.label, this.value, {this.strong = false});

  final String label;
  final String value;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final size = strong ? 18.0 : 14.0;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: size,
              fontWeight: strong ? FontWeight.w700 : FontWeight.w400,
              color: strong ? AppColors.ink : AppColors.softText,
            ),
          ),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: TextStyle(
                fontSize: size,
                fontWeight: strong ? FontWeight.w800 : FontWeight.w600,
                color: AppColors.ink,
              ),
            ),
          ),
        ],
      ),
    );
  }
}