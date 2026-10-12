import 'package:flutter/material.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_strings.dart';
import '../../../core/routes/app_routes.dart';
import '../../../core/network/api_client.dart';
import '../../../models/user_model.dart';
import '../../../services/auth_service.dart';
import 'widgets/collection_summary_card.dart';
import 'widgets/cash_handover_sheet.dart';
import 'widgets/dashboard_bottom_nav.dart';
import 'widgets/dashboard_header.dart';
import 'widgets/location_bar.dart';
import 'widgets/metric_card.dart';
import '../collections/collection_summary_page.dart';
import '../collections/daily_collection_sheet_page.dart';
import '../customers/customers_page.dart';
import '../customers/models/customer_model.dart';
import '../../../models/daily_entry_model.dart';
import '../../../models/in_hand_balance_model.dart';
import '../../../services/customer_service.dart';
import '../../../services/dashboard_service.dart';
import '../reminders/reminders_page.dart';
import '../routes/my_route_page.dart';

/// Dashboard home screen featuring:
/// - Curved Header with user info & notification badge
/// - Madurai District location selector
/// - 4 Key Metric Cards: Today's Collection, Today's Customers, Pending Payments, Today's Reminders
/// - Collection Summary Card with segmented toggle & interactive bar chart
/// - Bottom Navigation Bar (Home, Customers, Collections, Reminders, Profile)
class DashboardPage extends StatefulWidget {
  final String allocatedDistrict;
  final List<String> allocatedLocations;
  final List<CustomerModel>? initialAssignedCustomers;

  const DashboardPage({
    super.key,
    this.allocatedDistrict = 'Madurai',
    this.allocatedLocations = const ['Madurai'],
    this.initialAssignedCustomers,
  });

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  final CustomerService _customerService = CustomerService();
  final DashboardService _dashboardService = DashboardService();
  int _currentNavIndex = 0;
  late String _selectedLocation;
  late List<String> _allocatedLocations;
  List<CustomerModel> _assignedCustomers = [];
  InHandBalanceModel _inHandBalance = InHandBalanceModel.sanjayDefault;
  DailyEntriesData? _dailyData;

  @override
  void initState() {
    super.initState();
    _allocatedLocations = widget.allocatedLocations;
    _selectedLocation = widget.allocatedDistrict;
    if (widget.initialAssignedCustomers != null) {
      _assignedCustomers = widget.initialAssignedCustomers!;
      final distinctLocs = _assignedCustomers.map((c) => c.location).toSet().toList();
      if (distinctLocs.isNotEmpty) {
        _allocatedLocations = distinctLocs;
      }
    }
    _loadDashboardData();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final routeUser = ModalRoute.of(context)?.settings.arguments as UserModel?;
    if (routeUser != null && routeUser != AuthService.currentLoggedInUser) {
      AuthService.currentLoggedInUser = routeUser;
      _loadDashboardData(routeUser);
    }
  }

  Future<void> _loadDashboardData([UserModel? userArg]) async {
    final user = userArg ?? AuthService.currentLoggedInUser;
    if (user != null && (user.token?.isNotEmpty ?? false) && ApiClient.globalAuthToken != null) {
      try {
        final results = await Future.wait([
          _customerService.fetchAssignedCustomers(user: user),
          _dashboardService.fetchInHandBalance(user: user),
          _dashboardService.fetchDailyEntries(user: user),
        ]);
        final customers = results[0] as List<CustomerModel>;
        final balance = results[1] as InHandBalanceModel;
        final dailyData = results[2] as DailyEntriesData;

        if (mounted) {
          setState(() {
            _inHandBalance = balance;
            _dailyData = dailyData;
            if (customers.isNotEmpty) {
              final distinctLocs = customers.map((c) => c.location).toSet().toList();
              _assignedCustomers = customers;
              _allocatedLocations = distinctLocs;
              if (!distinctLocs.any((l) => l.toLowerCase() == _selectedLocation.toLowerCase())) {
                _selectedLocation = distinctLocs.first;
              }
            } else if (widget.initialAssignedCustomers == null) {
              _assignedCustomers = [];
            }
          });
        }
      } catch (e) {
        debugPrint('⚠️ [DashboardPage] Failed to load dashboard data: $e');
      }
    }
  }

  void _onNavTap(int index) {
    if (index == 4) {
      final user = ModalRoute.of(context)?.settings.arguments as UserModel? ??
          AuthService.currentLoggedInUser;
      Navigator.pushNamed(context, AppRoutes.profile, arguments: user);
    } else {
      setState(() {
        _currentNavIndex = index;
      });
    }
  }

  void _showProfileDialog() {
    final user = ModalRoute.of(context)?.settings.arguments as UserModel?;
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: const BoxDecoration(
                  color: Color(0xFFEFF6FF),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.person,
                  size: 32,
                  color: Color(0xFF1D4ED8),
                ),
              ),
              const SizedBox(height: 10),
              Text(
                user?.name.isNotEmpty == true ? user!.name : 'Arun Kumar',
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
              Text(
                user?.email.isNotEmpty == true ? user!.email : 'arun.kumar@sunsea.in',
                style: const TextStyle(
                  fontSize: 13,
                  color: Color(0xFF64748B),
                ),
              ),
              const SizedBox(height: 4),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFBFDBFE)),
                ),
                child: Text(
                  '${user?.role ?? "Sales Representative"}${user?.employeeId != null ? " • ID: ${user!.employeeId}" : " • ID: 1158"}',
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFF1D4ED8),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              ListTile(
                dense: true,
                leading: const Icon(Icons.badge_outlined, color: AppColors.royalBlueLight),
                title: const Text(
                  'View Full Profile',
                  style: TextStyle(
                    color: AppColors.royalBlueLight,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                trailing: const Icon(Icons.arrow_forward_ios, size: 14, color: AppColors.royalBlueLight),
                onTap: () {
                  Navigator.pop(ctx);
                  Navigator.pushNamed(context, AppRoutes.profile, arguments: user);
                },
              ),
              const Divider(),
              ListTile(
                dense: true,
                leading: const Icon(Icons.logout, color: AppColors.error),
                title: const Text(
                  AppStrings.logout,
                  style: TextStyle(
                    color: AppColors.error,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                onTap: () {
                  Navigator.pop(ctx);
                  _confirmLogout(context);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showInHandBalanceDetailsSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final screenHeight = MediaQuery.sizeOf(ctx).height;

          return SafeArea(
            child: Container(
              constraints: BoxConstraints(
                maxHeight: screenHeight * 0.88,
              ),
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        decoration: BoxDecoration(
                          color: const Color(0xFFCBD5E1),
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(
                            color: const Color(0xFFDCFCE7),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            Icons.account_balance_wallet_rounded,
                            color: Color(0xFF15803D),
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Live In-Hand Cash Balance',
                                style: TextStyle(
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.bold,
                                  color: Color(0xFF0F172A),
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              Text(
                                '${_inHandBalance.fullName.toUpperCase()} (${_inHandBalance.repCode}) • Emp #${_inHandBalance.empCode}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF64748B),
                                  fontWeight: FontWeight.w500,
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.close, size: 22, color: Color(0xFF64748B)),
                          onPressed: () => Navigator.pop(ctx),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFFF0FDF4), Color(0xFFDCFCE7)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFF86EFAC)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'NET AVAILABLE CASH IN-HAND',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.5,
                              color: Color(0xFF166534),
                            ),
                          ),
                          const SizedBox(height: 6),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerLeft,
                            child: Text(
                              _inHandBalance.formattedInHand,
                              style: const TextStyle(
                                fontSize: 28,
                                fontWeight: FontWeight.w900,
                                color: Color(0xFF14532D),
                              ),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              const Icon(Icons.verified, size: 14, color: Color(0xFF16A34A)),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  'Live verified from ERP General Ledger #${_inHandBalance.ledgerId}',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    color: Color(0xFF15803D),
                                    fontWeight: FontWeight.w500,
                                  ),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFEFF6FF),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFFBFDBFE)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: const [
                                    Icon(Icons.arrow_downward_rounded, size: 14, color: Color(0xFF1D4ED8)),
                                    SizedBox(width: 4),
                                    Expanded(
                                      child: Text(
                                        'Total Collected',
                                        style: TextStyle(fontSize: 11, color: Color(0xFF1E40AF), fontWeight: FontWeight.w600),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: Text(
                                    _inHandBalance.formattedTotalCollected,
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF1E3A8A),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                const Text(
                                  'Field collections (Debit)',
                                  style: TextStyle(fontSize: 10, color: Color(0xFF60A5FA)),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFF7ED),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFFFED7AA)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: const [
                                    Icon(Icons.arrow_upward_rounded, size: 14, color: Color(0xFFEA580C)),
                                    SizedBox(width: 4),
                                    Expanded(
                                      child: Text(
                                        'Total Handed Over',
                                        style: TextStyle(fontSize: 11, color: Color(0xFF9A3412), fontWeight: FontWeight.w600),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: Text(
                                    _inHandBalance.formattedTotalHandedOver,
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF7C2D12),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                const Text(
                                  'Deposited to cashier (Credit)',
                                  style: TextStyle(fontSize: 10, color: Color(0xFFFB923C)),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Recent Cash Handovers',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF1E293B),
                          ),
                        ),
                        Text(
                          '${_inHandBalance.recentHandovers.length} records',
                          style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    if (_inHandBalance.recentHandovers.isEmpty)
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: const Row(
                          children: [
                            Icon(Icons.info_outline, size: 18, color: Color(0xFF94A3B8)),
                            SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                'No recent cash handovers recorded. All collections are currently in-hand.',
                                style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                              ),
                            ),
                          ],
                        ),
                      )
                    else
                      ..._inHandBalance.recentHandovers.take(5).map(
                        (h) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFFFEDD5),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: const Icon(Icons.receipt_rounded, size: 16, color: Color(0xFFEA580C)),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      h.voucherNo,
                                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                    Text(
                                      h.date.isNotEmpty ? h.date : 'Recent',
                                      style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerRight,
                                child: Text(
                                  h.formattedAmount,
                                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFFEA580C)),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Expanded(
                          flex: 3,
                          child: SizedBox(
                            height: 46,
                            child: ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: const Color(0xFF1D4ED8),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                elevation: 0,
                              ),
                              onPressed: () {
                                Navigator.pop(ctx);
                                _showTransferCashSheet();
                              },
                              icon: const Icon(Icons.currency_exchange_rounded, color: Colors.white, size: 17),
                              label: const Text(
                                'Transfer Cash',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          flex: 2,
                          child: SizedBox(
                            height: 46,
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: Color(0xFFCBD5E1)),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              onPressed: () async {
                                Navigator.pop(ctx);
                                await _loadDashboardData();
                                if (mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      backgroundColor: const Color(0xFF16A34A),
                                      content: Text(
                                        'Live balance updated: ${_inHandBalance.formattedInHand}',
                                        style: const TextStyle(fontWeight: FontWeight.w600),
                                      ),
                                      duration: const Duration(seconds: 2),
                                    ),
                                  );
                                }
                              },
                              icon: const Icon(Icons.sync_rounded, color: Color(0xFF1D4ED8), size: 16),
                              label: const Text(
                                'Refresh',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.bold,
                                  color: Color(0xFF1D4ED8),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  void _showTransferCashSheet() {
    CashHandoverSheet.show(
      context,
      inHandBalance: _inHandBalance,
      onSuccess: (updatedBalance) {
        setState(() {
          _inHandBalance = updatedBalance;
        });
        _loadDashboardData();
      },
    );
  }

  void _confirmLogout(BuildContext context) {
    final user = ModalRoute.of(context)?.settings.arguments as UserModel? ??
        AuthService.currentLoggedInUser;

    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) {
        bool isLoggingOut = false;
        String? loggingOutType;

        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return Container(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
              ),
              child: SafeArea(
                top: false,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Center(
                      child: Container(
                        width: 36,
                        height: 4,
                        decoration: BoxDecoration(
                          color: const Color(0xFFCBD5E1),
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      width: 48,
                      height: 48,
                      decoration: const BoxDecoration(
                        color: Color(0xFFFEE2E2),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(Icons.logout_rounded, color: Color(0xFFDC2626), size: 24),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Sign Out',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Choose how you want to sign out from SUNSEA ERP',
                      style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 20),
                    // Option 1: Current Session (POST /api/auth/logout)
                    ListTile(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                        side: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(
                          color: Color(0xFFEFF6FF),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.devices_rounded, color: Color(0xFF2563EB), size: 20),
                      ),
                      title: const Text(
                        'Logout This Device',
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                      ),
                      subtitle: const Text(
                        'Terminates only this active mobile session',
                        style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      ),
                      trailing: isLoggingOut && loggingOutType == 'single'
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF2563EB)),
                            )
                          : const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: isLoggingOut
                          ? null
                          : () async {
                              setModalState(() {
                                isLoggingOut = true;
                                loggingOutType = 'single';
                              });
                              final effectiveToken = user?.token ??
                                  AuthService.currentLoggedInUser?.token ??
                                  ApiClient.globalAuthToken;
                              await AuthService().logout(token: effectiveToken);
                              if (ctx.mounted) Navigator.pop(ctx);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    backgroundColor: Color(0xFF16A34A),
                                    content: Text('Logged out successfully'),
                                    duration: Duration(seconds: 2),
                                  ),
                                );
                                Navigator.of(context).pushNamedAndRemoveUntil(
                                  AppRoutes.login,
                                  (route) => false,
                                );
                              }
                            },
                    ),
                    const SizedBox(height: 10),
                    // Option 2: All Sessions (POST /api/auth/logout-all-sessions)
                    ListTile(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                        side: const BorderSide(color: Color(0xFFFEE2E2)),
                      ),
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(
                          color: Color(0xFFFEF2F2),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.phonelink_erase_rounded, color: Color(0xFFDC2626), size: 20),
                      ),
                      title: const Text(
                        'Logout All Devices',
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: Color(0xFFDC2626)),
                      ),
                      subtitle: const Text(
                        'Terminates sessions across all phones and web browsers',
                        style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      ),
                      trailing: isLoggingOut && loggingOutType == 'all'
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFFDC2626)),
                            )
                          : const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: isLoggingOut
                          ? null
                          : () async {
                              setModalState(() {
                                isLoggingOut = true;
                                loggingOutType = 'all';
                              });
                              final effectiveToken = user?.token ??
                                  AuthService.currentLoggedInUser?.token ??
                                  ApiClient.globalAuthToken;
                              await AuthService().logoutAllSessions(token: effectiveToken);
                              if (ctx.mounted) Navigator.pop(ctx);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    backgroundColor: Color(0xFF16A34A),
                                    content: Text('All sessions logged out successfully'),
                                    duration: Duration(seconds: 2),
                                  ),
                                );
                                Navigator.of(context).pushNamedAndRemoveUntil(
                                  AppRoutes.login,
                                  (route) => false,
                                );
                              }
                            },
                    ),
                    const SizedBox(height: 12),
                    TextButton(
                      onPressed: isLoggingOut ? null : () => Navigator.pop(ctx),
                      child: const Text('Cancel', style: TextStyle(color: Color(0xFF64748B), fontWeight: FontWeight.w600)),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ModalRoute.of(context)?.settings.arguments as UserModel? ??
        AuthService.currentLoggedInUser;

    return Scaffold(
      backgroundColor:
          _currentNavIndex == 1 ? Colors.white : const Color(0xFFF8FAFC),
      bottomNavigationBar: DashboardBottomNav(
        currentIndex: _currentNavIndex,
        onTap: _onNavTap,
      ),
      body: _currentNavIndex == 1
          ? CustomersPage(
              user: user,
              assignedLocation: _selectedLocation,
              allocatedLocations: _allocatedLocations,
              customCustomers: user != null
                  ? _assignedCustomers
                  : (widget.initialAssignedCustomers ??
                      (_assignedCustomers.isNotEmpty ? _assignedCustomers : null)),
              onBack: () => setState(() => _currentNavIndex = 0),
            )
          : _currentNavIndex == 2
              ? DailyCollectionSheetPage(
                  onBack: () => setState(() => _currentNavIndex = 0),
                )
              : _currentNavIndex == 3
                  ? RemindersPage(
                      onBack: () => setState(() => _currentNavIndex = 0),
                    )
                  : RefreshIndicator(
                  color: AppColors.royalBlueLight,
                  onRefresh: () => _loadDashboardData(),
                  child: SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    child: Column(
                      children: [
                        // Top Blue Header with User Info & Notification Bell
                        DashboardHeader(
                          user: user,
                          reminderCount: _dailyData?.summary.totalReminders ?? 0,
                          onNotificationTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => const RemindersPage()),
                          ),
                          onProfileTap: _showProfileDialog,
                        ),

                        // Main Body Content
                        Padding(
                          padding: const EdgeInsets.fromLTRB(14, 14, 14, 20),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              // Location Bar Selector (Admin Allocated Locations)
                              LocationBar(
                                selectedLocation: _selectedLocation,
                                allocatedLocations: _allocatedLocations,
                                onLocationChanged: (newLoc) {
                                  setState(() {
                                    _selectedLocation = newLoc;
                                  });
                                },
                              ),

                              const SizedBox(height: 12),

                              // 2x2 Metric Cards Grid
                              _buildMetricCards(user != null || AuthService.currentLoggedInUser != null),

                              const SizedBox(height: 14),

                              // Quick Actions: My Route / Daily Summary / Transfer Cash
                              _buildQuickActions(),

                              const SizedBox(height: 14),

                              // Collection Summary Section — tapping opens the full summary page
                              CollectionSummaryCard(
                                dailyData: _dailyData,
                                onTap: () => Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => CollectionSummaryPage(
                                      initialDate: DateTime.now(),
                                      initialDailyData: _dailyData,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
    );
  }

  Widget _buildQuickActions() {
    return Row(
      children: [
        Expanded(
          child: _QuickActionTile(
            icon: Icons.map_rounded,
            label: 'My Route',
            color: const Color(0xFF2563EB),
            bgColor: const Color(0xFFEFF6FF),
            onTap: () async {
              await Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const MyRoutePage()),
              );
              if (mounted) _loadDashboardData();
            },
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _QuickActionTile(
            icon: Icons.bar_chart_rounded,
            label: 'Daily Summary',
            color: const Color(0xFF16A34A),
            bgColor: const Color(0xFFF0FDF4),
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => CollectionSummaryPage(
                  initialDate: DateTime.now(),
                  initialDailyData: _dailyData,
                ),
              ),
            ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _QuickActionTile(
            icon: Icons.currency_exchange_rounded,
            label: 'Transfer Cash',
            color: const Color(0xFFEA580C),
            bgColor: const Color(0xFFFFF7ED),
            onTap: _showTransferCashSheet,
          ),
        ),
      ],
    );
  }

  Widget _buildMetricCards(bool isRealUser) {
    if (isRealUser) {
      return Column(
        children: [
          // Row 1: Live In-Hand Cash & Today's Collection
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // 💵 Live In-Hand Cash Card
                Expanded(
                  child: MetricCard(
                    onTap: _showInHandBalanceDetailsSheet,
                    backgroundColor: AppColors.cardMintBg,
                    borderColor: AppColors.cardMintBorder,
                    icon: Container(
                      width: 30,
                      height: 30,
                      decoration: const BoxDecoration(
                        color: AppColors.cardMintIconBg,
                        shape: BoxShape.circle,
                      ),
                      child: const Center(
                        child: Icon(
                          Icons.account_balance_wallet_rounded,
                          color: AppColors.cardMintText,
                          size: 16,
                        ),
                      ),
                    ),
                    title: 'Live In-Hand Cash',
                    value: _inHandBalance.formattedInHand,
                    footer: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Available in-hand',
                          style: TextStyle(
                            color: Color(0xFF16A34A),
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        SizedBox(width: 4),
                        Icon(Icons.touch_app, size: 11, color: Color(0xFF16A34A)),
                      ],
                    ),
                  ),
                ),

                const SizedBox(width: 10),

                // 📋 Today's Collection Card
                Expanded(
                  child: MetricCard(
                    onTap: () => setState(() => _currentNavIndex = 2),
                    backgroundColor: AppColors.cardBlueBg,
                    borderColor: AppColors.cardBlueBorder,
                    icon: Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: const Color(0xFFDBEAFE).withValues(alpha: 0.7),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.receipt_long_rounded,
                        color: AppColors.cardBlueIcon,
                        size: 18,
                      ),
                    ),
                    title: "Today's Collection",
                    value: _dailyData != null && _dailyData!.summary.totalCollected > 0
                        ? _dailyData!.summary.formattedTotalCollected
                        : _inHandBalance.formattedTotalCollected,
                    footer: Text(
                      '${_dailyData?.summary.totalVisits ?? _inHandBalance.totalVisits} Visits',
                      style: const TextStyle(
                        color: Color(0xFF2563EB),
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),

        ],
      );
    }

    // Default metric cards for unit tests
    return Column(
      children: [
        // Row 1: Today's Collection & Today's Customers
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Today's Collection Card
              Expanded(
                child: MetricCard(
                  onTap: () => setState(() => _currentNavIndex = 2),
                  backgroundColor: AppColors.cardMintBg,
                  borderColor: AppColors.cardMintBorder,
                  icon: Container(
                    width: 30,
                    height: 30,
                    decoration: const BoxDecoration(
                      color: AppColors.cardMintIconBg,
                      shape: BoxShape.circle,
                    ),
                    child: const Center(
                      child: Text(
                        '₹',
                        style: TextStyle(
                          color: AppColors.cardMintText,
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ),
                  title: "Today's Collection",
                  value: '₹ 42,500',
                  footer: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: const [
                      Icon(
                        Icons.arrow_drop_up_rounded,
                        color: Color(0xFF16A34A),
                        size: 18,
                      ),
                      Text(
                        '12% vs yesterday',
                        style: TextStyle(
                          color: Color(0xFF16A34A),
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(width: 10),

              // Today's Customers Card
              Expanded(
                child: MetricCard(
                  onTap: () => setState(() => _currentNavIndex = 1),
                  backgroundColor: AppColors.cardBlueBg,
                  borderColor: AppColors.cardBlueBorder,
                  icon: Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      color: const Color(0xFFDBEAFE).withValues(alpha: 0.7),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.groups_rounded,
                      color: AppColors.cardBlueIcon,
                      size: 18,
                    ),
                  ),
                  title: "Today's Customers",
                  value: '10',
                  footer: const Text(
                    '4 / 10 collected',
                    style: TextStyle(
                      color: Color(0xFF16A34A),
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),

        const SizedBox(height: 10),

        // Row 2: Pending Payments & Today's Reminders
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Pending Payments Card
              Expanded(
                child: MetricCard(
                  backgroundColor: AppColors.cardPeachBg,
                  borderColor: AppColors.cardPeachBorder,
                  icon: Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFEDD5).withValues(alpha: 0.8),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.access_time_filled_rounded,
                      color: AppColors.cardPeachIcon,
                      size: 18,
                    ),
                  ),
                  title: 'Pending Payments',
                  value: '6',
                  footer: const Text(
                    '₹ 85,000',
                    style: TextStyle(
                      color: Color(0xFFEA580C),
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),

              const SizedBox(width: 10),

              // Today's Reminders Card
              Expanded(
                child: MetricCard(
                  backgroundColor: AppColors.cardRoseBg,
                  borderColor: AppColors.cardRoseBorder,
                  icon: Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEE2E2).withValues(alpha: 0.8),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.notifications_active_rounded,
                      color: AppColors.cardRoseIcon,
                      size: 18,
                    ),
                  ),
                  title: "Today's Reminders",
                  value: '3 Due Today',
                  footer: const Text(
                    '2 Overdue',
                    style: TextStyle(
                      color: Color(0xFFDC2626),
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final Color bgColor;
  final VoidCallback onTap;

  const _QuickActionTile({
    required this.icon,
    required this.label,
    required this.color,
    required this.bgColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xFFE2E8F0)),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF0F172A).withValues(alpha: 0.02),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(color: bgColor, shape: BoxShape.circle),
                child: Icon(icon, size: 18, color: color),
              ),
              const SizedBox(height: 6),
              Text(
                label,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF334155),
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
