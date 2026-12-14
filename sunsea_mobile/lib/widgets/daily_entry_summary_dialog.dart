import 'package:flutter/material.dart';
import '../models/daily_entry_model.dart';

/// Modal dialog displaying the live backend response summary after saving daily route / collection entries.
class DailyEntrySummaryDialog extends StatelessWidget {
  final String title;
  final String? subtitle;
  final String? extraNote;
  final DailyEntriesData data;
  final VoidCallback? onDismiss;
  final String actionButtonText;

  const DailyEntrySummaryDialog({
    super.key,
    this.title = 'Collection Sheet Saved',
    this.subtitle,
    this.extraNote,
    required this.data,
    this.onDismiss,
    this.actionButtonText = 'OK',
  });

  static Future<void> show(
    BuildContext context, {
    String title = 'Collection Sheet Saved',
    String? subtitle,
    String? extraNote,
    required DailyEntriesData data,
    String actionButtonText = 'OK',
  }) {
    return showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => DailyEntrySummaryDialog(
        title: title,
        subtitle: subtitle,
        extraNote: extraNote,
        data: data,
        actionButtonText: actionButtonText,
        onDismiss: () => Navigator.of(ctx).pop(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final summary = data.summary;
    final rep = data.salesRep;

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      backgroundColor: Colors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      child: SingleChildScrollView(
        physics: const BouncingScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Header with success badge
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: const Color(0xFFDCFCE7),
                shape: BoxShape.circle,
                border: Border.all(color: const Color(0xFF86EFAC), width: 1.5),
              ),
              child: const Icon(
                Icons.check_circle_rounded,
                color: Color(0xFF16A34A),
                size: 32,
              ),
            ),
            const SizedBox(height: 14),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: Color(0xFF0F172A),
              ),
            ),
            if (subtitle != null && subtitle!.isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(
                subtitle!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
              ),
            ],
            const SizedBox(height: 4),
            Text(
              'Date: ${data.date}${rep != null ? " • Rep: ${rep.fullName} (${rep.repCode})" : ""}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
            ),
            if (extraNote != null && extraNote!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  extraNote!,
                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
                ),
              ),
            ],
            const SizedBox(height: 16),

            // Summary Metrics Grid
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFFF8FAFC),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  _MetricRow(
                    label: 'Total Collected',
                    value: summary.formattedTotalCollected,
                    valueColor: const Color(0xFF16A34A),
                    isBold: true,
                    icon: Icons.payments_rounded,
                  ),
                  const Divider(height: 16, color: Color(0xFFE2E8F0)),
                  _MetricRow(
                    label: 'Cash & UPI',
                    value: summary.formattedCashAndUpi,
                    icon: Icons.account_balance_wallet_rounded,
                  ),
                  const Divider(height: 16, color: Color(0xFFE2E8F0)),
                  _MetricRow(
                    label: 'Rep In-Hand Balance',
                    value: summary.formattedRepInHand,
                    valueColor: const Color(0xFF1D4ED8),
                    icon: Icons.savings_rounded,
                  ),
                  const Divider(height: 16, color: Color(0xFFE2E8F0)),
                  Row(
                    children: [
                      Expanded(
                        child: _MiniMetric(
                          label: 'Total Visits',
                          value: '${summary.totalVisits}',
                          icon: Icons.pin_drop_rounded,
                        ),
                      ),
                      Container(width: 1, height: 32, color: const Color(0xFFE2E8F0)),
                      Expanded(
                        child: _MiniMetric(
                          label: 'Reminders',
                          value: '${summary.totalReminders}',
                          icon: Icons.notification_important_rounded,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Action Button
            SizedBox(
              width: double.infinity,
              height: 46,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF1D4ED8),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  elevation: 1,
                ),
                onPressed: onDismiss ?? () => Navigator.of(context).pop(),
                child: Text(
                  actionButtonText,
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetricRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? valueColor;
  final bool isBold;
  final IconData icon;

  const _MetricRow({
    required this.label,
    required this.value,
    this.valueColor,
    this.isBold = false,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 16, color: const Color(0xFF64748B)),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            label,
            style: const TextStyle(fontSize: 13, color: Color(0xFF475569)),
            maxLines: 2,
            softWrap: true,
            overflow: TextOverflow.visible,
          ),
        ),
        const SizedBox(width: 8),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerRight,
          child: Text(
            value,
            style: TextStyle(
              fontSize: isBold ? 15 : 13.5,
              fontWeight: isBold ? FontWeight.bold : FontWeight.w600,
              color: valueColor ?? const Color(0xFF0F172A),
            ),
          ),
        ),
      ],
    );
  }
}

class _MiniMetric extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;

  const _MiniMetric({
    required this.label,
    required this.value,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 13, color: const Color(0xFF64748B)),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                label,
                style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B)),
                maxLines: 2,
                softWrap: true,
                overflow: TextOverflow.visible,
              ),
            ),
          ],
        ),
        const SizedBox(height: 2),
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(
            value,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.bold,
              color: Color(0xFF0F172A),
            ),
          ),
        ),
      ],
    );
  }
}
