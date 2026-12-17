import 'package:flutter/material.dart';
import '../../models/daily_entry_model.dart';
import '../../services/daily_route_service.dart';
import '../../services/auth_service.dart';
import '../../services/dashboard_service.dart';
import '../dashboard/widgets/cash_handover_sheet.dart';

/// Collection Summary Screen — shows the real per-date collection data
/// fetched from GET /sales-reps/:id/daily-entries?date=YYYY-MM-DD.
class CollectionSummaryPage extends StatefulWidget {
  final VoidCallback? onBack;
  final DateTime? initialDate;
  final DailyEntriesData? initialDailyData;

  const CollectionSummaryPage({
    super.key,
    this.onBack,
    this.initialDate,
    this.initialDailyData,
  });

  @override
  State<CollectionSummaryPage> createState() => _CollectionSummaryPageState();
}

class _CollectionSummaryPageState extends State<CollectionSummaryPage> {
  final DailyRouteService _dailyRouteService = DailyRouteService();
  DailyEntriesData? _dailyData;
  bool _isLoading = false;
  String? _errorMessage;
  bool get isLoading => _isLoading;

  late DateTime _selectedDate;

  @override
  void initState() {
    super.initState();
    _selectedDate = widget.initialDate ?? DateTime.now();
    if (widget.initialDailyData != null) {
      _dailyData = widget.initialDailyData;
    }
    // Always trigger background fetch for the selected date to ensure live freshness
    _fetchDailySummary();
  }

  @override
  void didUpdateWidget(CollectionSummaryPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialDailyData != null && widget.initialDailyData != oldWidget.initialDailyData) {
      setState(() {
        _dailyData = widget.initialDailyData;
      });
    }
    if (widget.initialDate != null && widget.initialDate != oldWidget.initialDate) {
      setState(() {
        _selectedDate = widget.initialDate!;
      });
      _fetchDailySummary(widget.initialDate);
    }
  }

  Future<void> _fetchDailySummary([DateTime? dt]) async {
    final target = dt ?? _selectedDate;
    final dateStr =
        '${target.year}-${target.month.toString().padLeft(2, '0')}-${target.day.toString().padLeft(2, '0')}';
    if (!_isLoading) {
      setState(() {
        _isLoading = true;
        _errorMessage = null;
      });
    } else {
      _errorMessage = null;
    }
    try {
      final data = await _dailyRouteService.fetchDailyEntries(date: dateStr);
      if (mounted) {
        setState(() {
          _dailyData = data;
          _errorMessage = null;
        });
      }
    } catch (e) {
      debugPrint('⚠️ [CollectionSummaryPage] Failed to fetch daily summary: $e');
      if (mounted) {
        setState(() {
          _errorMessage = e
              .toString()
              .replaceFirst('ApiException: ', '')
              .replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _openTransferCash() async {
    final repId = _dailyData?.salesRep?.id ??
        AuthService.currentLoggedInUser?.salesRepId;
    try {
      final inHand = await DashboardService().fetchInHandBalance(repId: repId);
      if (!mounted) return;
      CashHandoverSheet.show(
        context,
        inHandBalance: inHand,
        onSuccess: (updated) {
          _fetchDailySummary();
        },
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFFDC2626),
          content: Text(
            e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', ''),
          ),
        ),
      );
    }
  }

  String _formatDateDisplay(DateTime dt) {
    final now = DateTime.now();
    final isToday = dt.year == now.year && dt.month == now.month && dt.day == now.day;
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    final dayStr = dt.day.toString().padLeft(2, '0');
    final monthStr = months[dt.month - 1];
    if (isToday) {
      return 'Today, $dayStr $monthStr ${dt.year}';
    }
    return '$dayStr $monthStr ${dt.year}';
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2025, 1, 1),
      lastDate: DateTime(2030, 12, 31),
      builder: (context, child) {
        return Theme(
          data: Theme.of(context).copyWith(
            colorScheme: const ColorScheme.light(
              primary: Color(0xFF1D4ED8),
              onPrimary: Colors.white,
              onSurface: Color(0xFF0F172A),
            ),
          ),
          child: child!,
        );
      },
    );

    if (picked != null) {
      setState(() {
        _selectedDate = picked;
        _isLoading = true;
      });
      await _fetchDailySummary(picked);
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.paddingOf(context).top;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: Column(
        children: [
          // 1. Top Curved Blue Header with Back Arrow & Title
          _buildHeader(topPadding),
          if (_isLoading)
            const LinearProgressIndicator(
              minHeight: 2.5,
              backgroundColor: Colors.transparent,
              valueColor: AlwaysStoppedAnimation<Color>(Color(0xFF3B82F6)),
            ),

          // 2. Main Scrollable Content Area with Pull-to-Refresh
          Expanded(
            child: RefreshIndicator(
              color: const Color(0xFF1D4ED8),
              onRefresh: () => _fetchDailySummary(_selectedDate),
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(
                  parent: BouncingScrollPhysics(),
                ),
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Date Selector Row with Calendar Icon, Chevron & Refresh Action
                    _buildDateSelectorRow(),

                    if (_errorMessage != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFFFCA5A5)),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 18),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _errorMessage!,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF991B1B),
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],

                    const SizedBox(height: 14),

                    // Total Collection Card with Cash & Online breakdown
                    _buildTotalCollectionCard(),

                    const SizedBox(height: 18),

                    // Customer Progress Section (Progress bar + stats)
                    _buildCustomerProgressSection(),

                    const SizedBox(height: 18),

                    // Collection Sheet List
                    _buildCollectionSheetList(),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Top Blue Header matching Reference Image
  Widget _buildHeader(double topPadding) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(12, topPadding + 6, 16, 16),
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
        children: [
          IconButton(
            icon: const Icon(
              Icons.arrow_back_rounded,
              color: Colors.white,
              size: 24,
            ),
            onPressed: () {
              if (widget.onBack != null) {
                widget.onBack!();
              } else if (Navigator.canPop(context)) {
                Navigator.pop(context);
              }
            },
          ),
          const SizedBox(width: 4),
          const Expanded(
            child: Text(
              'Collection Summary',
              style: TextStyle(
                color: Colors.white,
                fontSize: 19,
                fontWeight: FontWeight.bold,
                letterSpacing: -0.3,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          InkWell(
            onTap: _openTransferCash,
            borderRadius: BorderRadius.circular(16),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.18),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.white.withValues(alpha: 0.3)),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: const [
                  Icon(Icons.currency_exchange_rounded, color: Colors.white, size: 14),
                  SizedBox(width: 4),
                  Text(
                    'Transfer',
                    style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Date Selector Row: [ 📅 Today, 09 Oct 2026               > ] [ 🔄 ]
  Widget _buildDateSelectorRow() {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.02),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        child: Row(
          children: [
            Expanded(
              child: InkWell(
                onTap: _pickDate,
                borderRadius: BorderRadius.circular(8),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(7),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEFF6FF),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Icon(
                        Icons.calendar_today_rounded,
                        size: 16,
                        color: Color(0xFF1D4ED8),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        _formatDateDisplay(_selectedDate),
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF1E293B),
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 4),
                    const Icon(
                      Icons.chevron_right_rounded,
                      color: Color(0xFF94A3B8),
                      size: 20,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 6),
            InkWell(
              onTap: () => _fetchDailySummary(_selectedDate),
              borderRadius: BorderRadius.circular(8),
              child: Container(
                padding: const EdgeInsets.all(7),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: _isLoading
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Color(0xFF1D4ED8),
                        ),
                      )
                    : const Icon(
                        Icons.refresh_rounded,
                        size: 16,
                        color: Color(0xFF475569),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Big Total Collection Card with Cash & Online breakdown
  Widget _buildTotalCollectionCard() {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFF0F7FF),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: const Color(0xFFDBEAFE),
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF1D4ED8).withValues(alpha: 0.04),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Top section: Total Collection, Amount
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Total Collection',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w500,
                    color: Color(0xFF475569),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _dailyData != null
                      ? _dailyData!.summary.formattedTotalCollected
                      : '₹ 0',
                  style: const TextStyle(
                    fontSize: 27,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF0F172A),
                    letterSpacing: -0.5,
                  ),
                ),
              ],
            ),
          ),

          // Horizontal Divider
          const Divider(height: 1, color: Color(0xFFDBEAFE)),

          // Bottom two-column split: Cash and Online
          IntrinsicHeight(
            child: Row(
              children: [
                // Cash Column
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                    child: Row(
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            color: const Color(0xFFDCFCE7),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.account_balance_wallet_rounded,
                            size: 19,
                            color: Color(0xFF16A34A),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Text(
                                'Cash',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w500,
                                  color: Color(0xFF64748B),
                                ),
                                maxLines: 2,
                                softWrap: true,
                                overflow: TextOverflow.visible,
                              ),
                              const SizedBox(height: 2),
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerLeft,
                                child: Text(
                                  _dailyData != null
                                      ? _dailyData!.summary.formattedCashAndUpi
                                      : '₹ 0',
                                  style: const TextStyle(
                                    fontSize: 15.5,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF0F172A),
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

                // Vertical Divider
                const VerticalDivider(
                  width: 1,
                  thickness: 1,
                  color: Color(0xFFDBEAFE),
                ),

                // Online Column
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                    child: Row(
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            color: const Color(0xFFDBEAFE),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.credit_card_rounded,
                            size: 19,
                            color: Color(0xFF2563EB),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Text(
                                'Online',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w500,
                                  color: Color(0xFF64748B),
                                ),
                                maxLines: 2,
                                softWrap: true,
                                overflow: TextOverflow.visible,
                              ),
                              const SizedBox(height: 2),
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerLeft,
                                child: Text(
                                  _dailyData != null
                                      ? _dailyData!.summary.formattedBankTransfer
                                      : '₹ 0',
                                  style: const TextStyle(
                                    fontSize: 15.5,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF0F172A),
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
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// Customer Progress Section matching Reference Image:
  /// Customer Progress
  /// [======================     ]
  /// 18 / 24 customers collected     75%
  Widget _buildCustomerProgressSection() {
    final entries = _dailyData?.entries ?? const <DailyEntryItem>[];
    final totalCount = entries.length;
    final collectedCount = entries.where((e) => e.collectedAmount > 0).length;

    if (totalCount == 0) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Customer Progress',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.bold,
              color: Color(0xFF0F172A),
              letterSpacing: -0.2,
            ),
          ),
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 14),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAFC),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFE2E8F0)),
            ),
            child: const Text(
              'No visits recorded for this date',
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w500,
                color: Color(0xFF94A3B8),
              ),
            ),
          ),
        ],
      );
    }

    final progress = collectedCount / totalCount;
    final percentLabel = '${(progress * 100).round()}%';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Customer Progress',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.bold,
            color: Color(0xFF0F172A),
            letterSpacing: -0.2,
          ),
        ),
        const SizedBox(height: 10),
        ClipRRect(
          borderRadius: BorderRadius.circular(6),
          child: Container(
            height: 9,
            width: double.infinity,
            color: const Color(0xFFE2E8F0),
            child: FractionallySizedBox(
              alignment: Alignment.centerLeft,
              widthFactor: progress.clamp(0.0, 1.0),
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF10B981),
                  borderRadius: BorderRadius.circular(6),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                '$collectedCount / $totalCount customers collected',
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w500,
                  color: Color(0xFF64748B),
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            const SizedBox(width: 8),
            Text(
              percentLabel,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.bold,
                color: Color(0xFF475569),
              ),
            ),
          ],
        ),
      ],
    );
  }


  Widget _buildCollectionSheetList() {
    if (_dailyData == null) return const SizedBox.shrink();

    final entries = _dailyData!.entries;

    if (entries.isEmpty) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: const Color(0xFFE2E8F0)),
          boxShadow: [BoxShadow(color: const Color(0xFF0F172A).withValues(alpha: 0.03), blurRadius: 8, offset: const Offset(0, 2))],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: const [
            Text('Collection Sheet', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
            SizedBox(height: 16),
            Center(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: Text('No collections recorded for this date', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, color: Color(0xFF94A3B8))),
              ),
            ),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(5),
                decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(8)),
                child: const Icon(Icons.receipt_long_rounded, color: Color(0xFF1D4ED8), size: 18),
              ),
              const SizedBox(width: 8),
              const Text('Collection Sheet', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
            ],
          ),
        ),
        ListView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: entries.length,
          itemBuilder: (ctx, idx) => _buildEntryCard(idx + 1, entries[idx]),
        ),
      ],
    );
  }

  Widget _buildEntryCard(int sequence, DailyEntryItem entry) {
    final collectedAmount = entry.collectedAmount;
    final promisedDate = entry.promisedDate;
    final remarks = entry.remarks;
    final paymentMode = entry.paymentMode;
    final referenceNo = entry.referenceNo;
    final customerName = entry.customer?.displayName.isNotEmpty == true
        ? entry.customer!.displayName
        : (entry.customer?.firmName ?? 'Customer');
    final customerCode = entry.customer?.customerCode ?? '';
    final city = entry.customer?.city ?? '';
    final outstandingFormatted = entry.customer?.formattedOutstanding ?? '₹0';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.04), blurRadius: 6, offset: const Offset(0, 2))],
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: const BoxDecoration(color: Color(0xFFEFF6FF), shape: BoxShape.circle),
                  child: Center(
                    child: Text('#$sequence', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8))),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(customerName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)), overflow: TextOverflow.ellipsis),
                          ),
                          if (customerCode.isNotEmpty) ...[
                            const SizedBox(width: 4),
                            Text('($customerCode)', style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                          ],
                        ],
                      ),
                      if (city.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            const Icon(Icons.location_on_outlined, size: 13, color: Color(0xFF64748B)),
                            const SizedBox(width: 3),
                            Text(city, style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            const Divider(height: 1, color: Color(0xFFE2E8F0)),
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Outstanding', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                    Text(outstandingFormatted, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    const Text('Collected', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                    Text(
                      collectedAmount > 0 ? _formatEntryCurrency(collectedAmount) : '—',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: collectedAmount > 0 ? const Color(0xFF16A34A) : const Color(0xFF94A3B8)),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (paymentMode.isNotEmpty) ...[
              Row(
                children: [
                  _buildModeChip(paymentMode),
                  if (referenceNo.isNotEmpty) ...[
                    const SizedBox(width: 8),
                    Text('Ref: $referenceNo', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                  ],
                ],
              ),
            ],
            if (promisedDate != null && promisedDate.isNotEmpty) ...[
              const SizedBox(height: 6),
              Row(
                children: [
                  const Icon(Icons.calendar_today_rounded, size: 14, color: Color(0xFFD97706)),
                  const SizedBox(width: 4),
                  Text('Promised: ${_formatPromisedDate(promisedDate)}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFFD97706))),
                ],
              ),
            ],
            if (remarks.isNotEmpty) ...[
              const SizedBox(height: 6),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF7ED),
                  border: Border.all(color: const Color(0xFFE97706), width: 0.5),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(remarks, style: const TextStyle(fontSize: 11.5, color: Color(0xFF92400E)), maxLines: 2, overflow: TextOverflow.ellipsis),
              ),
            ],
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: _buildStatusChip(collectedAmount, promisedDate),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildModeChip(String mode) {
    Color bg;
    Color fg;
    String label;
    IconData icon;
    switch (mode.toUpperCase()) {
      case 'CASH':
        bg = const Color(0xFFDCFCE7); fg = const Color(0xFF16A34A); label = 'Cash'; icon = Icons.account_balance_wallet_rounded;
        break;
      case 'UPI':
        bg = const Color(0xFFEDE9FE); fg = const Color(0xFF7C3AED); label = 'UPI'; icon = Icons.qr_code_rounded;
        break;
      case 'CHEQUE':
        bg = const Color(0xFFFEF3C7); fg = const Color(0xFFD97706); label = 'Cheque'; icon = Icons.description_rounded;
        break;
      case 'BANK_TRANSFER':
        bg = const Color(0xFFDBEAFE); fg = const Color(0xFF2563EB); label = 'Bank'; icon = Icons.account_balance_rounded;
        break;
      default:
        bg = const Color(0xFFF1F5F9); fg = const Color(0xFF475569); label = mode; icon = Icons.payment_rounded;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(6)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: fg),
          const SizedBox(width: 4),
          Text(label, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: fg)),
        ],
      ),
    );
  }

  Widget _buildStatusChip(double collectedAmount, String? promisedDate) {
    if (collectedAmount > 0) {
      if (promisedDate != null && promisedDate.isNotEmpty) {
        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(6)),
          child: const Text('Partial', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFFD97706))),
        );
      }
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: const Color(0xFFDCFCE7), borderRadius: BorderRadius.circular(6)),
        child: const Text('Collected', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF16A34A))),
      );
    }
    if (promisedDate != null && promisedDate.isNotEmpty) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(6)),
        child: const Text('Follow-up', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFFD97706))),
      );
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(6)),
      child: const Text('Pending', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF64748B))),
    );
  }

  String _formatEntryCurrency(double val) {
    if (val <= 0) return '₹0';
    if (val == val.truncateToDouble()) {
      final whole = val.toInt().toString().replaceAllMapped(
        RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (m) => '${m[1]},');
      return '₹$whole';
    }
    return '₹${val.toStringAsFixed(2)}';
  }

  String _formatPromisedDate(String dateStr) {
    try {
      final dt = DateTime.parse(dateStr);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return '${months[dt.month - 1]} ${dt.day}, ${dt.year}';
    } catch (_) {
      return dateStr;
    }
  }
}
