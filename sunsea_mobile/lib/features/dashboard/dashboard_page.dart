import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
import '../../../services/daily_route_service.dart';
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
    this.allocatedDistrict = '',
    this.allocatedLocations = const [],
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
  InHandBalanceModel _inHandBalance = InHandBalanceModel.empty();
  DailyEntriesData? _dailyData;
  DateTime? _lastBackPressedAt;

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
    DailyRouteService.dataVersion.addListener(_onRemoteDataChanged);
    _loadDashboardData();
  }

  void _onRemoteDataChanged() {
    if (mounted) {
      _loadDashboardData();
    }
  }

  @override
  void dispose() {
    DailyRouteService.dataVersion.removeListener(_onRemoteDataChanged);
    super.dispose();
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
      final results = await Future.wait<dynamic>([
        _customerService.fetchAssignedCustomers(user: user).then<List<CustomerModel>?>((v) => v).catchError((e) {
          debugPrint('⚠️ [DashboardPage] Failed to fetch assigned customers: $e');
          return null;
        }),
        _dashboardService.fetchInHandBalance(user: user).then<InHandBalanceModel?>((v) => v).catchError((e) {
          debugPrint('⚠️ [DashboardPage] Failed to fetch in-hand balance: $e');
          return null;
        }),
        _dashboardService.fetchDailyEntries(user: user).then<DailyEntriesData?>((v) => v).catchError((e) {
          debugPrint('⚠️ [DashboardPage] Failed to fetch daily entries: $e');
          return null;
        }),
      ]);

      final customers = results[0] as List<CustomerModel>?;
      final balance = results[1] as InHandBalanceModel?;
      final dailyData = results[2] as DailyEntriesData?;

      if (mounted) {
        setState(() {
          if (balance != null) {
            _inHandBalance = balance;
          }
          _dailyData = dailyData;
          if (customers != null) {
            if (customers.isNotEmpty) {
              final distinctLocs = customers.map((c) => c.location).where((l) => l.trim().isNotEmpty).toSet().toList();
              _assignedCustomers = customers;
              _allocatedLocations = distinctLocs;
              if (distinctLocs.isNotEmpty &&
                  !distinctLocs.any((l) => l.toLowerCase() == _selectedLocation.toLowerCase())) {
                _selectedLocation = distinctLocs.first;
              }
            } else if (widget.initialAssignedCustomers == null) {
              _assignedCustomers = [];
              _allocatedLocations = const [];
              _selectedLocation = '';
            }
          }
        });
      }
    }
  }

  void _goHomeAndRefresh() {
    setState(() => _currentNavIndex = 0);
    _loadDashboardData();
  }

  void _onNavTap(int index) {
    if (index == 4) {
      final user = ModalRoute.of(context)?.settings.arguments as UserModel? ??
          AuthService.currentLoggedInUser;
      Navigator.pushNamed(context, AppRoutes.profile, arguments: user);
    } else if (index == 0) {
      _goHomeAndRefresh();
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
                user?.name.isNotEmpty == true ? user!.name : 'Sales Representative',
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
              Text(
                user?.email.isNotEmpty == true ? user!.email : '—',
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
                  '${user?.role ?? "Sales Representative"}${user?.employeeId != null && user!.employeeId!.isNotEmpty ? " • ID: ${user.employeeId}" : ""}',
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

  String _formatDateYmd(DateTime dt) {
    return '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';
  }

  String _formatDayDisplay(DateTime dt) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final target = DateTime(dt.year, dt.month, dt.day);
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    final dateLabel = '${dt.day.toString().padLeft(2, '0')} ${months[dt.month - 1]} ${dt.year}';
    if (target == today) return 'Today • $dateLabel';
    if (target == today.subtract(const Duration(days: 1))) {
      return 'Yesterday • $dateLabel';
    }
    return dateLabel;
  }

  void _showUpiDayByDaySheet() {
    final user = ModalRoute.of(context)?.settings.arguments as UserModel? ??
        AuthService.currentLoggedInUser;
    final now = DateTime.now();
    final days = List.generate(
      7,
      (i) => DateTime(now.year, now.month, now.day).subtract(Duration(days: i)),
    );

    final Map<String, DailyEntriesData?> dayData = {
      for (final d in days) _formatDateYmd(d): null,
    };
    final todayKey = _formatDateYmd(days.first);
    if (_dailyData != null) {
      dayData[todayKey] = _dailyData;
    }

    bool isLoadingDays = true;
    bool startedFetch = false;
    String? expandedDateKey = todayKey;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          if (!startedFetch) {
            startedFetch = true;
            Future.wait(
              days.map((d) async {
                final key = _formatDateYmd(d);
                try {
                  final res = await _dashboardService.fetchDailyEntries(
                    date: key,
                    user: user,
                  );
                  return MapEntry<String, DailyEntriesData?>(key, res);
                } catch (_) {
                  return MapEntry<String, DailyEntriesData?>(key, dayData[key]);
                }
              }),
            ).then((entries) {
              if (!ctx.mounted) return;
              setSheetState(() {
                for (final e in entries) {
                  dayData[e.key] = e.value;
                }
                isLoadingDays = false;
              });
            });
          }

          double totalUpiAmount = 0.0;
          int totalUpiCount = 0;
          for (final d in days) {
            final item = dayData[_formatDateYmd(d)];
            if (item != null) {
              totalUpiAmount += item.upiAmount;
              totalUpiCount += item.upiCount;
            }
          }

          final screenHeight = MediaQuery.sizeOf(ctx).height;
          final bottomPadding = MediaQuery.viewPaddingOf(ctx).bottom;

          return SafeArea(
            top: false,
            child: Container(
              constraints: BoxConstraints(maxHeight: screenHeight * 0.85),
              padding: EdgeInsets.fromLTRB(18, 14, 18, 18 + bottomPadding),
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
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF5F3FF),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(
                          Icons.qr_code_2_rounded,
                          color: Color(0xFF7C3AED),
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 10),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'UPI Collections (Day by Day)',
                              style: TextStyle(
                                fontSize: 16.5,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F172A),
                              ),
                            ),
                            Text(
                              'Last 7 days UPI amount & transaction count',
                              style: TextStyle(
                                fontSize: 12,
                                color: Color(0xFF64748B),
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.calendar_month_rounded, color: Color(0xFF7C3AED), size: 20),
                        tooltip: 'Check specific date',
                        onPressed: () async {
                          final picked = await showDatePicker(
                            context: ctx,
                            initialDate: now,
                            firstDate: DateTime(2025, 1, 1),
                            lastDate: DateTime(2030, 12, 31),
                          );
                          if (picked == null || !ctx.mounted) return;
                          final pickedKey = _formatDateYmd(picked);
                          setSheetState(() => isLoadingDays = true);
                          try {
                            final res = await _dashboardService.fetchDailyEntries(
                              date: pickedKey,
                              user: user,
                            );
                            if (!ctx.mounted) return;
                            setSheetState(() {
                              if (!days.any((d) => _formatDateYmd(d) == pickedKey)) {
                                days.insert(0, picked);
                              }
                              dayData[pickedKey] = res;
                              expandedDateKey = pickedKey;
                              isLoadingDays = false;
                            });
                          } catch (_) {
                            if (ctx.mounted) {
                              setSheetState(() => isLoadingDays = false);
                            }
                          }
                        },
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded, color: Color(0xFF64748B), size: 20),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),

                  // Summary Banner
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFFF5F3FF), Color(0xFFEDE9FE)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFDDD6FE)),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                '7-Day Total UPI',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFF6D28D9),
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                DailyEntriesSummary.formatCurrency(totalUpiAmount),
                                style: const TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w900,
                                  color: Color(0xFF4C1D95),
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFDDD6FE)),
                          ),
                          child: Column(
                            children: [
                              Text(
                                '$totalUpiCount',
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w900,
                                  color: Color(0xFF7C3AED),
                                ),
                              ),
                              const Text(
                                'Total Count',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),

                  if (isLoadingDays) ...[
                    const SizedBox(height: 8),
                    const LinearProgressIndicator(
                      minHeight: 2,
                      color: Color(0xFF7C3AED),
                      backgroundColor: Color(0xFFEDE9FE),
                    ),
                  ],

                  const SizedBox(height: 12),

                  Flexible(
                    child: ListView.separated(
                      shrinkWrap: true,
                      itemCount: days.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, idx) {
                        final dt = days[idx];
                        final key = _formatDateYmd(dt);
                        final data = dayData[key];
                        final count = data?.upiCount ?? 0;
                        final amountLabel = data?.formattedUpiAmount ?? '₹0';
                        final upiItems = data?.upiEntries ?? const <DailyEntryItem>[];
                        final isExpanded = expandedDateKey == key && upiItems.isNotEmpty;

                        return Container(
                          decoration: BoxDecoration(
                            color: count > 0 ? Colors.white : const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: count > 0
                                  ? const Color(0xFFDDD6FE)
                                  : const Color(0xFFE2E8F0),
                            ),
                          ),
                          child: Column(
                            children: [
                              InkWell(
                                borderRadius: BorderRadius.circular(12),
                                onTap: upiItems.isEmpty
                                    ? null
                                    : () {
                                        setSheetState(() {
                                          expandedDateKey = isExpanded ? null : key;
                                        });
                                      },
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 11,
                                  ),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          _formatDayDisplay(dt),
                                          style: TextStyle(
                                            fontSize: 13,
                                            fontWeight: count > 0 ? FontWeight.bold : FontWeight.w500,
                                            color: count > 0
                                                ? const Color(0xFF0F172A)
                                                : const Color(0xFF64748B),
                                          ),
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 9,
                                          vertical: 4,
                                        ),
                                        decoration: BoxDecoration(
                                          color: count > 0
                                              ? const Color(0xFFF5F3FF)
                                              : const Color(0xFFF1F5F9),
                                          borderRadius: BorderRadius.circular(20),
                                        ),
                                        child: Text(
                                          '$count ${count == 1 ? 'UPI' : 'UPIs'}',
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.bold,
                                            color: count > 0
                                                ? const Color(0xFF7C3AED)
                                                : const Color(0xFF94A3B8),
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 10),
                                      Text(
                                        amountLabel,
                                        style: TextStyle(
                                          fontSize: 14,
                                          fontWeight: FontWeight.w800,
                                          color: count > 0
                                              ? const Color(0xFF4C1D95)
                                              : const Color(0xFF94A3B8),
                                        ),
                                      ),
                                      if (upiItems.isNotEmpty) ...[
                                        const SizedBox(width: 4),
                                        Icon(
                                          isExpanded
                                              ? Icons.keyboard_arrow_up_rounded
                                              : Icons.keyboard_arrow_down_rounded,
                                          size: 18,
                                          color: const Color(0xFF7C3AED),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ),
                              if (isExpanded)
                                Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.fromLTRB(14, 0, 14, 10),
                                  decoration: const BoxDecoration(
                                    border: Border(
                                      top: BorderSide(color: Color(0xFFF1F5F9)),
                                    ),
                                  ),
                                  child: Column(
                                    children: upiItems.map((entry) {
                                      final custName = entry.customer?.displayName.isNotEmpty == true
                                          ? entry.customer!.displayName
                                          : (entry.customer?.firmName.isNotEmpty == true
                                              ? entry.customer!.firmName
                                              : 'Customer');
                                      return Padding(
                                        padding: const EdgeInsets.only(top: 8),
                                        child: Row(
                                          children: [
                                            const Icon(
                                              Icons.qr_code_rounded,
                                              size: 14,
                                              color: Color(0xFF7C3AED),
                                            ),
                                            const SizedBox(width: 6),
                                            Expanded(
                                              child: Text(
                                                entry.referenceNo.isNotEmpty
                                                    ? '$custName • Ref: ${entry.referenceNo}'
                                                    : custName,
                                                style: const TextStyle(
                                                  fontSize: 12,
                                                  color: Color(0xFF334155),
                                                ),
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Text(
                                              entry.formattedCollectedAmount,
                                              style: const TextStyle(
                                                fontSize: 12.5,
                                                fontWeight: FontWeight.bold,
                                                color: Color(0xFF16A34A),
                                              ),
                                            ),
                                          ],
                                        ),
                                      );
                                    }).toList(),
                                  ),
                                ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ],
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

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_currentNavIndex != 0) {
          _goHomeAndRefresh();
          return;
        }
        final now = DateTime.now();
        if (_lastBackPressedAt == null ||
            now.difference(_lastBackPressedAt!) > const Duration(seconds: 2)) {
          _lastBackPressedAt = now;
          ScaffoldMessenger.of(context)
            ..hideCurrentSnackBar()
            ..showSnackBar(
              const SnackBar(
                content: Text('Press back again to exit Sunsea ERP'),
                duration: Duration(seconds: 2),
                behavior: SnackBarBehavior.floating,
              ),
            );
          return;
        }
        SystemNavigator.pop();
      },
      child: Scaffold(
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
              onBack: _goHomeAndRefresh,
            )
          : _currentNavIndex == 2
              ? DailyCollectionSheetPage(
                  onBack: _goHomeAndRefresh,
                )
              : _currentNavIndex == 3
                  ? RemindersPage(
                      onBack: _goHomeAndRefresh,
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
                          onNotificationTap: () async {
                            await Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => const RemindersPage()),
                            );
                            if (mounted) _loadDashboardData();
                          },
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
                                onTap: () async {
                                  await Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => CollectionSummaryPage(
                                        initialDate: DateTime.now(),
                                        initialDailyData: _dailyData,
                                      ),
                                    ),
                                  );
                                  if (mounted) _loadDashboardData();
                                },
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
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
            onTap: () async {
              await Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => CollectionSummaryPage(
                    initialDate: DateTime.now(),
                    initialDailyData: _dailyData,
                  ),
                ),
              );
              if (mounted) _loadDashboardData();
            },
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

        const SizedBox(height: 10),

        // Row 2: UPI Collection Amount & Day-by-Day UPI Count
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // UPI Amount Card
              Expanded(
                child: MetricCard(
                  onTap: _showUpiDayByDaySheet,
                  backgroundColor: const Color(0xFFF5F3FF),
                  borderColor: const Color(0xFFDDD6FE),
                  icon: Container(
                    width: 30,
                    height: 30,
                    decoration: const BoxDecoration(
                      color: Color(0xFFEDE9FE),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.qr_code_2_rounded,
                      color: Color(0xFF7C3AED),
                      size: 17,
                    ),
                  ),
                  title: 'UPI',
                  value: _dailyData?.formattedUpiAmount ?? '₹0',
                  footer: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        '${_dailyData?.upiCount ?? 0} Today',
                        style: const TextStyle(
                          color: Color(0xFF7C3AED),
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(width: 4),
                      const Icon(Icons.touch_app, size: 11, color: Color(0xFF7C3AED)),
                    ],
                  ),
                ),
              ),

              const SizedBox(width: 10),

              // Day-by-Day UPI Count Card
              Expanded(
                child: MetricCard(
                  onTap: _showUpiDayByDaySheet,
                  backgroundColor: const Color(0xFFECFEFF),
                  borderColor: const Color(0xFFCFFAFE),
                  icon: Container(
                    width: 30,
                    height: 30,
                    decoration: const BoxDecoration(
                      color: Color(0xFFCFFAFE),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.calendar_today_rounded,
                      color: Color(0xFF0891B2),
                      size: 15,
                    ),
                  ),
                  title: 'UPI Count',
                  value: '${_dailyData?.upiCount ?? 0} Today',
                  footer: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'Day-by-day view',
                        style: TextStyle(
                          color: Color(0xFF0891B2),
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      SizedBox(width: 4),
                      Icon(Icons.arrow_forward_ios_rounded, size: 10, color: Color(0xFF0891B2)),
                    ],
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
