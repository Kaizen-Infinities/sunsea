import 'package:flutter/material.dart';
import '../models/customer_model.dart';

/// Individual customer card matching the reference image layout.
/// Displays Customer Initials, Name, Allocated Location, Outstanding balance,
/// and Status Badge (Paid Today, Pending, Follow Up).
class CustomerItemCard extends StatelessWidget {
  final CustomerModel customer;
  final VoidCallback? onTap;
  final bool showPendingBadge;

  const CustomerItemCard({
    super.key,
    required this.customer,
    this.onTap,
    this.showPendingBadge = false,
  });

  @override
  Widget build(BuildContext context) {
    final statusBadge = _buildStatusBadge();

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // Circular Avatar with Initials
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: customer.avatarBgColor,
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: customer.avatarBgColor.withValues(alpha: 0.3),
                      blurRadius: 6,
                      offset: const Offset(0, 2),
                    ),
                  ],
                ),
                child: Center(
                  child: Text(
                    customer.initials,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      letterSpacing: -0.2,
                    ),
                  ),
                ),
              ),

              const SizedBox(width: 12),

              // Customer Info (Name, Location, Outstanding)
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Customer Name
                    Text(
                      customer.name,
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1E293B),
                        letterSpacing: -0.2,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),

                    const SizedBox(height: 2),

                    // Allocated Location Row
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on,
                          size: 13,
                          color: Color(0xFF64748B),
                        ),
                        const SizedBox(width: 2),
                        Flexible(
                          child: Text(
                            customer.location,
                            style: const TextStyle(
                              fontSize: 12,
                              color: Color(0xFF64748B),
                              fontWeight: FontWeight.w500,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),

                    const SizedBox(height: 2),

                    // Outstanding Amount Row
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Text(
                            'Outstanding: ',
                            style: TextStyle(
                              fontSize: 12,
                              color: Color(0xFF64748B),
                            ),
                          ),
                          Text(
                            customer.outstanding,
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(width: 8),

              // Status Badge and Chevron
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (statusBadge != null) ...[
                    statusBadge,
                    const SizedBox(width: 6),
                  ],
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: Color(0xFF2563EB),
                    size: 20,
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget? _buildStatusBadge() {
    // Remove default "Pending" badge from UI as requested
    if (customer.status == CustomerStatus.pending && !showPendingBadge) {
      return null;
    }

    IconData? icon;
    if (customer.status == CustomerStatus.pending) {
      icon = Icons.schedule_rounded;
    } else if (customer.status == CustomerStatus.followUp) {
      icon = Icons.alarm_rounded;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: customer.statusBgColor,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            customer.statusText,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.bold,
              color: customer.statusTextColor,
            ),
          ),
          if (icon != null) ...[
            const SizedBox(width: 3),
            Icon(
              icon,
              size: 11,
              color: customer.statusTextColor,
            ),
          ],
        ],
      ),
    );
  }
}
