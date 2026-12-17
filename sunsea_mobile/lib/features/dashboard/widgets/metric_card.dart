import 'package:flutter/material.dart';

/// Reusable metric card widget used for dashboard overview statistics.
/// Accurately matches the design of Today's Collection, Today's Customers,
/// Pending Payments, and Today's Reminders with zero overflow risk.
class MetricCard extends StatelessWidget {
  final Widget icon;
  final String title;
  final String value;
  final Widget footer;
  final Color backgroundColor;
  final Color borderColor;
  final VoidCallback? onTap;

  const MetricCard({
    super.key,
    required this.icon,
    required this.title,
    required this.value,
    required this.footer,
    required this.backgroundColor,
    required this.borderColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          decoration: BoxDecoration(
            color: backgroundColor,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: borderColor, width: 1.1),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF0F172A).withValues(alpha: 0.02),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            mainAxisSize: MainAxisSize.min,
            children: [
              // Top Icon
              icon,

              const SizedBox(height: 8),

              // Title - wraps to show the full label instead of truncating
              Text(
                title,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w500,
                  color: Color(0xFF475569),
                  letterSpacing: -0.2,
                ),
                maxLines: 2,
                softWrap: true,
                overflow: TextOverflow.visible,
              ),

              const SizedBox(height: 3),

              // Primary Value - scaled down safely if needed to prevent any overflow
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  value,
                  style: const TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF0F172A),
                    letterSpacing: -0.4,
                  ),
                  maxLines: 1,
                ),
              ),

              const SizedBox(height: 5),

              // Bottom metric / context note - scaled safely
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: footer,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
