import 'package:flutter/material.dart';
import '../../../models/user_model.dart';

/// Top header banner displaying user info, avatar, and notification bell.
class DashboardHeader extends StatelessWidget {
  final UserModel? user;
  final VoidCallback? onNotificationTap;
  final VoidCallback? onProfileTap;
  final int reminderCount;

  const DashboardHeader({
    super.key,
    this.user,
    this.onNotificationTap,
    this.onProfileTap,
    this.reminderCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.paddingOf(context).top;
    final isSanjay = user?.name.toLowerCase().contains('sanjay') == true;
    final userName = user?.name.isNotEmpty == true ? user!.name : 'Arun Kumar';
    final userRole = user?.role?.isNotEmpty == true ? user!.role! : 'Sales Representative';
    final repSuffix = isSanjay
        ? ' • SR-001'
        : (user?.employeeId != null && user!.employeeId!.isNotEmpty)
            ? ' • ID: ${user!.employeeId}'
            : '';
    final roleDisplay = '$userRole$repSuffix';

    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(20, topPadding + 14, 20, 24),
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFF1347C9),
            Color(0xFF1D5BD8),
            Color(0xFF2563EB),
          ],
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          // User Avatar
          GestureDetector(
            onTap: onProfileTap,
            child: Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.2),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.6),
                  width: 1.5,
                ),
              ),
              child: const Icon(
                Icons.person,
                color: Colors.white,
                size: 28,
              ),
            ),
          ),

          const SizedBox(width: 14),

          // User Name & Role
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Hi, $userName',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    letterSpacing: -0.3,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                Text(
                  roleDisplay,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.85),
                    fontSize: 13,
                    fontWeight: FontWeight.w400,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),

          // Notification Bell with Reminder Count Badge
          InkWell(
            onTap: onNotificationTap,
            borderRadius: BorderRadius.circular(24),
            child: Container(
              padding: const EdgeInsets.all(8),
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  const Icon(
                    Icons.notifications_none_rounded,
                    color: Colors.white,
                    size: 26,
                  ),
                  if (reminderCount > 0) _buildBadge(),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Builds the notification bell badge. When there are too many reminders
  /// to fit as text, falls back to a plain dot instead of a misleading number.
  Widget _buildBadge() {
    final showCount = reminderCount <= 99;
    final label = '$reminderCount';

    return Positioned(
      top: -2,
      right: -2,
      child: Container(
        constraints: const BoxConstraints(minWidth: 16, minHeight: 16),
        padding: showCount ? const EdgeInsets.symmetric(horizontal: 4, vertical: 1) : EdgeInsets.zero,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: const Color(0xFFEF4444),
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: const Color(0xFF1D5BD8),
            width: 1.5,
          ),
        ),
        child: showCount
            ? Text(
                label,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 9,
                  fontWeight: FontWeight.bold,
                  height: 1.3,
                ),
              )
            : const SizedBox(width: 9, height: 9),
      ),
    );
  }
}
